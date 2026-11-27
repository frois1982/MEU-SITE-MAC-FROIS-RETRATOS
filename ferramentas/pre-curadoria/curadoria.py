"""
Pré-curadoria Mac Frois
=======================

Analisa as fotos de uma sessão ANTES de subir para a galeria do cliente:

  * olho fechado / piscando / semicerrado (modelo de rosto MediaPipe, roda no seu computador)
  * foto tremida ou fora de foco (comparada com o restante da própria sessão)
  * muito escura ou estourada sem recuperação (medido no rosto, não no fundo)

Depois gera as PRÉVIAS da galeria (2048 px, sRGB) com um ajuste leve de luz, cor e contraste.
Os arquivos originais NUNCA são alterados: o tratamento fino continua no Lightroom.

Uso:
    py curadoria.py "G:\\...\\RETRATOS FULANO\\ESCOLHA"
    py curadoria.py "pasta" --saida "outra pasta"      (padrão: PRE-CURADORIA ao lado da pasta)
    py curadoria.py --aplicar "PRE-CURADORIA\\decisoes.json"   (aplica as decisões feitas no relatório)

Resultado (pasta PRE-CURADORIA):
    aprovadas/      prévias prontas para a galeria
    descartadas/    prévias que o sistema sugere tirar (você confirma no relatório)
    relatorio.html  relatório visual com filtros e botões para mudar cada decisão
    relatorio.csv   os mesmos dados em planilha
"""
from __future__ import annotations

import os
os.environ.setdefault("GLOG_minloglevel", "3")      # silencia as mensagens técnicas do MediaPipe
os.environ.setdefault("TF_CPP_MIN_LOG_LEVEL", "3")

import argparse
import csv
import html
import io
import json
import shutil
import statistics
import sys
import time
from concurrent.futures import ProcessPoolExecutor
from dataclasses import dataclass, field, asdict
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageCms, ImageOps

AQUI = Path(__file__).resolve().parent
MODELO = AQUI / "modelos" / "face_landmarker.task"
EXTENSOES = {".jpg", ".jpeg", ".png", ".tif", ".tiff"}

LADO_ANALISE = 1600     # px do lado maior usado para analisar
LADO_PREVIA = 2048      # px do lado maior da prévia da galeria
LADO_MINI = 420         # miniatura do relatório

# ——— Limiares (ajustáveis) ———
PISCADA_FECHADO = 0.55      # os dois olhos acima disso = olhos fechados
PISCADA_UM_OLHO = 0.60      # um olho acima e o outro abaixo de 0.30 = piscando
PISCADA_SEMI = 0.40         # acima disso = semicerrado (atenção, pode ser sorriso)
ROSTO_ESCURO = 70           # luz das partes mais claras do rosto (percentil 95, 0–255) abaixo disso: escura demais
ROSTO_ESTOURADO = 0.10      # fração do rosto com luz estourada
GERAL_ESTOURADO = 0.30      # fração da foto inteira estourada (sem rosto)
GERAL_ESCURO = 50           # sem rosto: até as partes mais claras (percentil 99) abaixo disso = quase preta
FOCO_RUIM = 0.30            # nitidez nos olhos abaixo de 30% das fotos vizinhas da mesma pose = tremida (descarte)
FOCO_SUAVE = 0.55           # abaixo de 55% = foco mais suave (só pede conferência)
LOW_KEY = 22                # brilho médio da foto abaixo disso = low-key proposital (medido: low-key ~16, normais 33+)
VIZINHANCA = 4             # quantas fotos antes e depois contam como "mesma sequência"


@dataclass
class Resultado:
    arquivo: str
    decisao: str = "aprovada"           # aprovada | atencao | descartada
    motivos: list[str] = field(default_factory=list)
    alertas: list[str] = field(default_factory=list)
    rostos: int = 0
    piscada: float = 0.0
    nitidez: float = 0.0
    nitidez_rel: float = 1.0
    largura_rosto: float = 0.0
    brilho_rosto: float | None = None
    luz_rosto: float | None = None
    brilho_geral: float = 0.0
    estourado_rosto: float | None = None
    estourado_geral: float = 0.0
    ajuste: str = ""
    erro: str = ""


# ——————————————————— leitura ———————————————————

_SRGB = ImageCms.createProfile("sRGB")


def abrir_srgb(caminho: Path) -> Image.Image:
    """Abre a foto, corrige a orientação e converte para sRGB (exportações em Adobe RGB/ProPhoto ficam certas na web)."""
    im = Image.open(caminho)
    im = ImageOps.exif_transpose(im)
    icc = im.info.get("icc_profile")
    if icc:
        try:
            origem = ImageCms.ImageCmsProfile(io.BytesIO(icc))
            nome = ImageCms.getProfileDescription(origem) or ""
            if "srgb" not in nome.lower().replace(" ", ""):
                im = ImageCms.profileToProfile(im, origem, _SRGB, outputMode="RGB")
        except Exception:
            pass
    return im.convert("RGB")


def reduzir(im: Image.Image, lado: int) -> Image.Image:
    im = im.copy()
    im.thumbnail((lado, lado), Image.LANCZOS)
    return im


# ——————————————————— análise ———————————————————

_landmarker = None


def _iniciar_processo():
    global _landmarker
    if MODELO.exists():
        from mediapipe.tasks import python as mp_python
        from mediapipe.tasks.python import vision
        opcoes = vision.FaceLandmarkerOptions(
            base_options=mp_python.BaseOptions(model_asset_path=str(MODELO)),
            running_mode=vision.RunningMode.IMAGE,
            num_faces=6,
            output_face_blendshapes=True,
            min_face_detection_confidence=0.5,
        )
        _landmarker = vision.FaceLandmarker.create_from_options(opcoes)


PONTOS_OLHOS = [33, 133, 159, 145, 160, 144, 362, 263, 386, 374, 387, 373, 70, 105, 300, 334]  # olhos e sobrancelhas


@dataclass
class Rosto:
    caixa: tuple[int, int, int, int]
    olhos: tuple[int, int, int, int]
    piscada_esq: float
    piscada_dir: float
    olhar_baixo: float
    area: float


def _detectar(rgb: np.ndarray, ox: int = 0, oy: int = 0, escala: float = 1.0) -> list[Rosto]:
    import mediapipe as mp
    h, w = rgb.shape[:2]
    res = _landmarker.detect(mp.Image(image_format=mp.ImageFormat.SRGB, data=np.ascontiguousarray(rgb)))
    para = lambda x, y: (ox + x * w / escala, oy + y * h / escala)
    saida = []
    for i, pontos in enumerate(res.face_landmarks):
        xs = [min(1, max(0, p.x)) for p in pontos]; ys = [min(1, max(0, p.y)) for p in pontos]
        x0, y0 = para(min(xs), min(ys)); x1, y1 = para(max(xs), max(ys))
        ex = [xs[k] for k in PONTOS_OLHOS]; ey = [ys[k] for k in PONTOS_OLHOS]
        e0x, e0y = para(min(ex), min(ey)); e1x, e1y = para(max(ex), max(ey))
        pad = (e1y - e0y) * 0.25
        formas = {c.category_name: c.score for c in res.face_blendshapes[i]} if res.face_blendshapes else {}
        saida.append(Rosto(
            caixa=(int(x0), int(y0), int(x1), int(y1)),
            olhos=(int(e0x - pad), int(e0y - pad), int(e1x + pad), int(e1y + pad)),
            piscada_esq=formas.get("eyeBlinkLeft", 0.0), piscada_dir=formas.get("eyeBlinkRight", 0.0),
            olhar_baixo=(formas.get("eyeLookDownLeft", 0.0) + formas.get("eyeLookDownRight", 0.0)) / 2,
            area=(x1 - x0) * (y1 - y0),
        ))
    return saida


def _rostos(rgb: np.ndarray):
    """Devolve [(caixa x0,y0,x1,y1 em px da imagem de análise, piscada_esq, piscada_dir, area)].

    O modelo funciona melhor com rostos grandes. Em foto de corpo inteiro o rosto é pequeno,
    então, se nada for encontrado, procura de novo em recortes ampliados da metade de cima."""
    if _landmarker is None:
        return None
    achados = _detectar(rgb)
    if achados:
        return achados
    h, w = rgb.shape[:2]
    lado = int(min(w, h) * 0.42)
    passo = lado // 2
    vistos = []
    for y in range(0, max(1, int(h * 0.7) - lado + passo), passo):
        for x in range(0, max(1, w - lado + passo), passo):
            x = min(x, w - lado); y = min(y, h - lado)
            recorte = rgb[y:y + lado, x:x + lado]
            escala = 900 / lado
            ampliado = cv2.resize(recorte, (900, 900), interpolation=cv2.INTER_CUBIC)
            for f in _detectar(ampliado, x, y, escala):
                (a0, b0, a1, b1) = f.caixa
                cx, cy = (a0 + a1) / 2, (b0 + b1) / 2
                # o mesmo rosto aparece em recortes vizinhos: guarda só uma vez
                if all(abs(cx - vx) > (a1 - a0) * 0.5 or abs(cy - vy) > (b1 - b0) * 0.5 for vx, vy in vistos):
                    vistos.append((cx, cy)); achados.append(f)
    return achados


def _nitidez(cinza: np.ndarray) -> float:
    # Variância do Laplaciano. Rostos grandes são reduzidos para 400 px; rostos pequenos NÃO são ampliados
    # (ampliar borra e daria falso "fora de foco"). A comparação é feita só entre rostos de tamanho parecido.
    if cinza.shape[1] > 400:
        e = 400 / cinza.shape[1]
        cinza = cv2.resize(cinza, (400, max(1, int(cinza.shape[0] * e))), interpolation=cv2.INTER_AREA)
    return float(cv2.Laplacian(cinza, cv2.CV_64F).var())


def analisar(caminho_str: str) -> Resultado:
    caminho = Path(caminho_str)
    r = Resultado(arquivo=caminho.name)
    try:
        im = reduzir(abrir_srgb(caminho), LADO_ANALISE)
        rgb = np.asarray(im)
        cinza = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY)
        estourado_px = (rgb.min(axis=2) >= 250)

        r.brilho_geral = float(cinza.mean())
        r.estourado_geral = float(estourado_px.mean())

        rostos = _rostos(rgb)
        regiao = None
        if rostos:
            r.rostos = len(rostos)
            # Rosto principal = o maior. Piscada considera todos os rostos relevantes (>= 25% da área do maior).
            rostos.sort(key=lambda f: -f.area)
            relevantes = [f for f in rostos if f.area >= 0.25 * rostos[0].area]
            H, W = cinza.shape
            x0, y0, x1, y1 = rostos[0].caixa
            regiao = (slice(max(0, y0), min(H, y1)), slice(max(0, x0), min(W, x1)))
            r.largura_rosto = float(x1 - x0)
            r.brilho_rosto = float(cinza[regiao].mean())
            r.luz_rosto = float(np.percentile(cinza[regiao], 95))
            r.estourado_rosto = float(estourado_px[regiao].mean())
            # Foco medido nos olhos (onde o retratista foca), não no rosto inteiro.
            e0, f0, e1, f1 = rostos[0].olhos
            olhos = cinza[max(0, f0):min(H, f1), max(0, e0):min(W, e1)]
            r.nitidez = _nitidez(olhos if olhos.size > 400 else cinza[regiao])

            for f in relevantes:
                esq, dir_ = f.piscada_esq, f.piscada_dir
                pior = max(esq, dir_)
                r.piscada = max(r.piscada, pior)
                quem = "" if len(relevantes) == 1 else " (uma das pessoas)"
                fechado = esq >= PISCADA_FECHADO and dir_ >= PISCADA_FECHADO
                um_olho = pior >= PISCADA_UM_OLHO and min(esq, dir_) < 0.30
                if (fechado or um_olho) and f.olhar_baixo >= 0.40:
                    # Olhar para baixo fecha as pálpebras: pose válida, só pede conferência.
                    r.alertas.append("olhando para baixo (confira os olhos)" + quem)
                elif fechado:
                    r.motivos.append("olhos fechados" + quem)
                elif um_olho:
                    r.motivos.append("piscando um olho" + quem)
                elif pior >= PISCADA_SEMI:
                    r.alertas.append("olhos semicerrados" + quem)
        else:
            h, w = cinza.shape
            r.nitidez = _nitidez(cinza[h // 4: 3 * h // 4, w // 4: 3 * w // 4])
            if _landmarker is not None:
                r.alertas.append("nenhum rosto encontrado")

        # Exposição: medida no rosto (fundo escuro de estúdio é proposital).
        if r.brilho_rosto is not None:
            if r.estourado_rosto >= ROSTO_ESTOURADO:
                r.motivos.append("rosto estourado")
            # Low-key bem feito tem o rosto escuro na média, mas com luz nas maçãs e na testa.
            # Só é "escura demais" quando nem as partes mais claras do rosto aparecem.
            if r.luz_rosto < ROSTO_ESCURO:
                r.motivos.append("rosto muito escuro")
        else:
            if r.estourado_geral >= GERAL_ESTOURADO:
                r.motivos.append("foto estourada")
            if float(np.percentile(cinza, 99)) < GERAL_ESCURO:
                r.motivos.append("foto muito escura")
    except Exception as e:  # arquivo corrompido etc.
        r.erro = f"{type(e).__name__}: {e}"
        r.motivos.append("não foi possível abrir")
    return r


# ——————————————————— ajuste leve da prévia ———————————————————

def ajustar(im: Image.Image, brilho_rosto: float | None, brilho_geral: float = 128) -> tuple[Image.Image, str]:
    """Correção suave: exposição (no rosto), balanço de branco e contraste local. Só atua quando precisa."""
    rgb = np.asarray(im).astype(np.float32) / 255.0
    feitos = []

    # 1) Exposição: leva o rosto para perto de 0,55 (ou a foto para 0,45), no máximo ±0,5 EV.
    #    Foto low-key (fundo escuro, luz dramática) é estilo: clareia no máximo +0,15 EV.
    base = (brilho_rosto / 255.0) if brilho_rosto is not None else float(np.median(rgb.mean(axis=2)))
    alvo = 0.55 if brilho_rosto is not None else 0.45
    teto = 2 ** 0.15 if brilho_geral < LOW_KEY else 2 ** 0.5
    if base > 0.02 and abs(base - alvo) > 0.06:
        ganho = float(np.clip(alvo / base, 2 ** -0.5, teto))
        ganho = 1 + (ganho - 1) * 0.7  # 70% da correção: mantém o clima da foto
        # ao clarear, os realces sobem menos (curva suave): o branco continua branco e nada estoura
        rgb = rgb * ganho if ganho < 1 else rgb * ganho / (1 + (ganho - 1) * rgb ** 2)
        feitos.append(f"exposição {'+' if ganho > 1 else ''}{np.log2(ganho):.2f} EV")

    # 2) Balanço de branco: mundo cinza nos meios-tons, no máximo 4% por canal, metade da força.
    lum = rgb.mean(axis=2)
    meios = (lum > 0.25) & (lum < 0.8)
    if meios.mean() > 0.05:
        medias = rgb[meios].mean(axis=0)
        ganhos = np.clip(medias.mean() / np.maximum(medias, 1e-3), 0.96, 1.04)
        ganhos = 1 + (ganhos - 1) * 0.5
        if np.abs(ganhos - 1).max() > 0.008:
            rgb = rgb * ganhos
            feitos.append("cor")

    rgb = np.clip(rgb, 0, 1)

    # 3) Contraste local leve (CLAHE no L), misturado a 30%.
    u8 = (rgb * 255).astype(np.uint8)
    lab = cv2.cvtColor(u8, cv2.COLOR_RGB2LAB)
    l = lab[..., 0]
    l2 = cv2.createCLAHE(clipLimit=1.4, tileGridSize=(8, 8)).apply(l)
    lab[..., 0] = cv2.addWeighted(l, 0.7, l2, 0.3, 0)
    u8 = cv2.cvtColor(lab, cv2.COLOR_LAB2RGB)
    feitos.append("contraste")

    return Image.fromarray(u8), ", ".join(feitos)


def gerar_previa(tarefa) -> tuple[str, str]:
    caminho_str, destino_str, mini_str, brilho_rosto, brilho_geral, sem_ajuste = tarefa
    im = reduzir(abrir_srgb(Path(caminho_str)), LADO_PREVIA)
    ajuste = ""
    if not sem_ajuste:
        im, ajuste = ajustar(im, brilho_rosto, brilho_geral)
    icc = ImageCms.ImageCmsProfile(_SRGB).tobytes()
    im.save(destino_str, "JPEG", quality=86, optimize=True, progressive=True, icc_profile=icc)
    mini = reduzir(im, LADO_MINI)
    mini.save(mini_str, "JPEG", quality=80)
    return Path(caminho_str).name, ajuste


# ——————————————————— relatório ———————————————————

def escrever_relatorio(saida: Path, resultados: list[Resultado], origem: Path, segundos: float):
    with open(saida / "relatorio.csv", "w", newline="", encoding="utf-8-sig") as f:
        w = csv.writer(f, delimiter=";")
        w.writerow(["arquivo", "decisao", "motivos", "alertas", "rostos", "piscada", "nitidez_relativa", "brilho_rosto", "rosto_estourado_%", "ajuste"])
        for r in resultados:
            w.writerow([r.arquivo, r.decisao, " | ".join(r.motivos), " | ".join(r.alertas), r.rostos, f"{r.piscada:.2f}",
                        f"{r.nitidez_rel:.2f}", "" if r.brilho_rosto is None else f"{r.brilho_rosto:.0f}",
                        "" if r.estourado_rosto is None else f"{100 * r.estourado_rosto:.1f}", r.ajuste])

    dados = [asdict(r) for r in resultados]
    cont = {k: sum(1 for r in resultados if r.decisao == k) for k in ("aprovada", "atencao", "descartada")}
    pagina = MODELO_HTML.replace("__DADOS__", json.dumps(dados, ensure_ascii=False)) \
        .replace("__ORIGEM__", html.escape(str(origem))) \
        .replace("__TOTAL__", str(len(resultados))) \
        .replace("__APROVADAS__", str(cont["aprovada"])) \
        .replace("__ATENCAO__", str(cont["atencao"])) \
        .replace("__DESCARTADAS__", str(cont["descartada"])) \
        .replace("__TEMPO__", f"{segundos:.0f}")
    (saida / "relatorio.html").write_text(pagina, encoding="utf-8")


MODELO_HTML = r"""<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Pré-curadoria · Mac Frois</title>
<style>
:root{--ouro:#d4a54a;--fundo:#0a0a0a;--card:#141414;--borda:#262626;--texto:#e8e5e0;--sub:#8a8580;--ok:#5fb37a;--at:#e0a440;--no:#d0574e}
*{box-sizing:border-box}body{margin:0;background:var(--fundo);color:var(--texto);font:14px/1.5 system-ui,Segoe UI,sans-serif}
header{position:sticky;top:0;z-index:5;background:rgba(10,10,10,.95);backdrop-filter:blur(8px);border-bottom:1px solid var(--borda);padding:16px 24px}
h1{margin:0;font:600 18px/1.2 Georgia,serif;letter-spacing:.04em}h1 b{color:var(--ouro);font-weight:600}
.sub{color:var(--sub);font-size:12px;margin-top:4px;word-break:break-all}
.barra{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px;align-items:center}
.filtro{background:none;border:1px solid var(--borda);color:var(--sub);padding:7px 14px;font-size:12px;letter-spacing:.08em;text-transform:uppercase;cursor:pointer}
.filtro.on{border-color:var(--ouro);color:var(--ouro)}
.acao{margin-left:auto;background:var(--ouro);color:#000;border:0;padding:9px 16px;font-weight:600;font-size:12px;letter-spacing:.08em;text-transform:uppercase;cursor:pointer}
.grade{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:14px;padding:20px 24px 60px}
.c{background:var(--card);border:1px solid var(--borda);display:flex;flex-direction:column}
.c.descartada{border-color:rgba(208,87,78,.6)}.c.atencao{border-color:rgba(224,164,64,.5)}
.c img{width:100%;aspect-ratio:2/3;object-fit:cover;display:block;cursor:zoom-in;background:#000}
.c.descartada img{opacity:.55}
.i{padding:10px 12px;display:flex;flex-direction:column;gap:6px;flex:1}
.nome{font-size:11px;color:var(--sub);word-break:break-all}
.tags{display:flex;flex-wrap:wrap;gap:4px}
.t{font-size:11px;padding:2px 7px;border-radius:99px}
.t.m{background:rgba(208,87,78,.18);color:#f0938b}.t.a{background:rgba(224,164,64,.15);color:#f0c070}.t.j{background:#1f1f1f;color:var(--sub)}
.dec{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:auto}
.dec button{border:1px solid var(--borda);background:none;color:var(--sub);padding:6px;font-size:11px;cursor:pointer;text-transform:uppercase;letter-spacing:.06em}
.dec button.s1.on{background:var(--ok);border-color:var(--ok);color:#000}.dec button.s0.on{background:var(--no);border-color:var(--no);color:#000}
.mudou{font-size:10px;color:var(--ouro)}
#zoom{position:fixed;inset:0;background:rgba(0,0,0,.95);display:none;align-items:center;justify-content:center;z-index:10;cursor:zoom-out}
#zoom img{max-width:96vw;max-height:94vh}
.vazio{padding:60px;text-align:center;color:var(--sub)}
</style></head><body>
<header>
  <h1>MAC <b>FROIS</b> · Pré-curadoria</h1>
  <div class="sub">__ORIGEM__ · __TOTAL__ fotos analisadas em __TEMPO__ s</div>
  <div class="barra">
    <button class="filtro on" data-f="todas">Todas (<span id="n-todas">__TOTAL__</span>)</button>
    <button class="filtro" data-f="descartada">Descartadas (<span id="n-descartada">__DESCARTADAS__</span>)</button>
    <button class="filtro" data-f="atencao">Atenção (<span id="n-atencao">__ATENCAO__</span>)</button>
    <button class="filtro" data-f="aprovada">Aprovadas (<span id="n-aprovada">__APROVADAS__</span>)</button>
    <button class="acao" id="salvar">Baixar decisões finais</button>
  </div>
</header>
<div class="grade" id="grade"></div>
<div id="zoom"><img alt=""></div>
<script>
const DADOS = __DADOS__;
const CHAVE = 'precuradoria:' + location.pathname;
let manual = {}; try { manual = JSON.parse(localStorage.getItem(CHAVE) || '{}'); } catch (e) {}
let filtro = 'todas';
const final = (r) => manual[r.arquivo] ?? (r.decisao === 'descartada' ? 'descartada' : 'aprovada');
const pasta = (r) => (r.decisao === 'descartada' ? 'descartadas' : 'aprovadas');
function contar() {
  const n = { descartada: 0, atencao: 0, aprovada: 0 };
  DADOS.forEach((r) => { const f = final(r); if (f === 'descartada') n.descartada++; else if (r.decisao === 'atencao') n.atencao++; else n.aprovada++; });
  for (const k in n) document.getElementById('n-' + k).textContent = n[k];
}
function desenhar() {
  const g = document.getElementById('grade'); g.innerHTML = '';
  const lista = DADOS.filter((r) => filtro === 'todas' || (filtro === 'descartada' ? final(r) === 'descartada' : filtro === 'atencao' ? r.decisao === 'atencao' && final(r) !== 'descartada' : final(r) === 'aprovada' && r.decisao !== 'atencao'));
  if (!lista.length) { g.innerHTML = '<div class="vazio">Nenhuma foto neste filtro.</div>'; return; }
  for (const r of lista) {
    const f = final(r);
    const c = document.createElement('div'); c.className = 'c ' + (f === 'descartada' ? 'descartada' : r.decisao);
    const mini = '_miniaturas/' + encodeURIComponent(r.arquivo);
    const tags = [...r.motivos.map((m) => `<span class="t m">${m}</span>`), ...r.alertas.map((m) => `<span class="t a">${m}</span>`), r.ajuste ? `<span class="t j">ajuste: ${r.ajuste}</span>` : ''].join('');
    c.innerHTML = `<img loading="lazy" src="${mini}" alt=""><div class="i"><div class="nome">${r.arquivo}</div><div class="tags">${tags}</div>
      ${manual[r.arquivo] ? '<div class="mudou">decisão alterada por você</div>' : ''}
      <div class="dec"><button class="s1 ${f !== 'descartada' ? 'on' : ''}">Manter</button><button class="s0 ${f === 'descartada' ? 'on' : ''}">Descartar</button></div></div>`;
    c.querySelector('img').onclick = () => { const z = document.getElementById('zoom'); z.querySelector('img').src = pasta(r) + '/' + encodeURIComponent(r.arquivo); z.style.display = 'flex'; };
    c.querySelector('.s1').onclick = () => decidir(r, 'aprovada');
    c.querySelector('.s0').onclick = () => decidir(r, 'descartada');
    g.appendChild(c);
  }
}
function decidir(r, d) {
  const padrao = r.decisao === 'descartada' ? 'descartada' : 'aprovada';
  if (d === padrao) delete manual[r.arquivo]; else manual[r.arquivo] = d;
  try { localStorage.setItem(CHAVE, JSON.stringify(manual)); } catch (e) {}
  contar(); desenhar();
}
document.querySelectorAll('.filtro').forEach((b) => b.onclick = () => { document.querySelectorAll('.filtro').forEach((x) => x.classList.remove('on')); b.classList.add('on'); filtro = b.dataset.f; desenhar(); });
document.getElementById('zoom').onclick = (e) => e.currentTarget.style.display = 'none';
document.getElementById('salvar').onclick = () => {
  const dec = Object.fromEntries(DADOS.map((r) => [r.arquivo, final(r)]));
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(dec, null, 1)], { type: 'application/json' }));
  a.download = 'decisoes.json'; a.click();
};
contar(); desenhar();
</script></body></html>"""


# ——————————————————— execução ———————————————————

def processar(origem: Path, saida: Path, sem_ajuste: bool, processos: int, abrir: bool = False):
    fotos = sorted(p for p in origem.iterdir() if p.suffix.lower() in EXTENSOES and p.is_file())
    if not fotos:
        sys.exit(f"Nenhuma foto encontrada em {origem}")
    if not MODELO.exists():
        print("AVISO: modelo de rosto não encontrado; a detecção de olhos fechados fica desligada.")
    for sub in ("aprovadas", "descartadas", "_miniaturas"):
        (saida / sub).mkdir(parents=True, exist_ok=True)

    t0 = time.time()
    print(f"Analisando {len(fotos)} fotos com {processos} processos...")
    with ProcessPoolExecutor(max_workers=processos, initializer=_iniciar_processo) as ex:
        resultados = list(ex.map(analisar, [str(p) for p in fotos], chunksize=2))

    # Foco: a nitidez depende muito do conteúdo (cabelo e cílios sobre o olho "parecem" nítidos).
    # Por isso cada foto é comparada só com as VIZINHAS da mesma sequência (mesma pose, rajada),
    # com rosto de tamanho parecido. Sem vizinhas comparáveis, não há julgamento de foco.
    for i, r in enumerate(resultados):
        if r.erro or r.nitidez <= 0:
            continue
        vizinhas = []
        for j in range(max(0, i - VIZINHANCA), min(len(resultados), i + VIZINHANCA + 1)):
            o = resultados[j]
            if j == i or o.erro or o.nitidez <= 0:
                continue
            if (r.largura_rosto > 0) != (o.largura_rosto > 0):
                continue
            if r.largura_rosto > 0 and not (1 / 1.35 <= o.largura_rosto / r.largura_rosto <= 1.35):
                continue
            vizinhas.append(o.nitidez)
        if len(vizinhas) < 2:
            continue
        r.nitidez_rel = r.nitidez / statistics.median(vizinhas)
        if r.nitidez_rel < FOCO_RUIM:
            r.motivos.append("tremida / fora de foco (comparada às vizinhas)")
        elif r.nitidez_rel < FOCO_SUAVE:
            r.alertas.append("foco mais suave que as vizinhas")
        r.decisao = "descartada" if r.motivos else ("atencao" if r.alertas else "aprovada")

    print("Gerando prévias com ajuste leve...")
    tarefas = []
    for p, r in zip(fotos, resultados):
        if r.erro:
            continue
        pasta = "descartadas" if r.decisao == "descartada" else "aprovadas"
        tarefas.append((str(p), str(saida / pasta / p.name), str(saida / "_miniaturas" / p.name), r.brilho_rosto, r.brilho_geral, sem_ajuste))
    with ProcessPoolExecutor(max_workers=processos) as ex:
        ajustes = dict(ex.map(gerar_previa, tarefas, chunksize=2))
    for r in resultados:
        r.ajuste = ajustes.get(r.arquivo, "")

    segundos = time.time() - t0
    escrever_relatorio(saida, resultados, origem, segundos)
    cont = {k: sum(1 for r in resultados if r.decisao == k) for k in ("aprovada", "atencao", "descartada")}
    print(f"\nPronto em {segundos:.0f} s: {cont['aprovada']} aprovadas, {cont['atencao']} com atenção, {cont['descartada']} descartadas.")
    motivos = {}
    for r in resultados:
        for m in r.motivos:
            motivos[m] = motivos.get(m, 0) + 1
    for m, n in sorted(motivos.items(), key=lambda x: -x[1]):
        print(f"   {n:3d}  {m}")
    print(f"\nRelatório: {saida / 'relatorio.html'}")
    if abrir and hasattr(os, "startfile"):
        os.startfile(saida / "relatorio.html")


def aplicar(decisoes_json: Path):
    """Move as prévias entre aprovadas/descartadas conforme as decisões feitas no relatório."""
    saida = decisoes_json.parent
    dec = json.loads(decisoes_json.read_text(encoding="utf-8"))
    movidas = 0
    for arquivo, d in dec.items():
        alvo = "descartadas" if d == "descartada" else "aprovadas"
        outro = "aprovadas" if alvo == "descartadas" else "descartadas"
        de = saida / outro / arquivo
        if de.exists():
            shutil.move(str(de), str(saida / alvo / arquivo))
            movidas += 1
    print(f"{movidas} prévia(s) movida(s). Aprovadas: {len(list((saida / 'aprovadas').glob('*')))}")


def main():
    try:
        sys.stdout.reconfigure(encoding="utf-8")  # acentos certos no terminal do Windows
    except Exception:
        pass
    ap = argparse.ArgumentParser(description="Pré-curadoria Mac Frois")
    ap.add_argument("--abrir", action="store_true", help="abre o relatório no navegador ao terminar")
    ap.add_argument("origem", nargs="?", help="pasta com as fotos exportadas do Lightroom")
    ap.add_argument("--saida", help="pasta de resultado (padrão: PRE-CURADORIA ao lado da origem)")
    ap.add_argument("--sem-ajuste", action="store_true", help="gera as prévias sem o ajuste automático")
    ap.add_argument("--processos", type=int, default=max(1, (os.cpu_count() or 2) - 1))
    ap.add_argument("--aplicar", help="caminho do decisoes.json baixado no relatório")
    a = ap.parse_args()
    if a.aplicar:
        return aplicar(Path(a.aplicar))
    if not a.origem:
        ap.error("informe a pasta das fotos")
    origem = Path(a.origem)
    saida = Path(a.saida) if a.saida else origem.parent / "PRE-CURADORIA"
    processar(origem, saida, a.sem_ajuste, a.processos, a.abrir)


if __name__ == "__main__":
    main()
