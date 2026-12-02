import React, { useEffect, useRef, useState } from 'react';
import { Check, Plus } from 'lucide-react';
import {
  FotoGaleria, Carrinho, brl, QUADRO_TAMANHOS, QUADRO_ACABAMENTOS, MINI_QUADROS, ALBUM,
} from '../../data/galeria-demo';
import { prazoDoItem } from '../../lib/producao';
import { criarPalco, LAMINAS, type Palco, type Produto, type Cena } from './palco';
import './vitrine.css';

export type { Carrinho };

const PAREDES = [
  ['Cinza', '#83827f'], ['Branco', '#dedbd5'], ['Areia', '#c2b29a'], ['Fendi', '#8f8175'], ['Verde sálvia', '#7f8a76'], ['Azul profundo', '#34465a'],
];
const CENAS: [Cena, string][] = [['sala', 'Sala com sofá'], ['aparador', 'Aparador'], ['folhagem', 'Aparador com folhagem']];
const PRODUTOS: [Produto, string][] = [['quadro', 'Quadro'], ['trio', '3 mini-quadros'], ['seis', '6 mini-quadros'], ['album', 'Álbum']];
const medidas = (nome: string) => nome.match(/\d+/g)!.slice(0, 2).map(Number) as [number, number];

const Op: React.FC<React.ButtonHTMLAttributes<HTMLButtonElement> & { ativo?: boolean }> = ({ ativo, className, ...p }) => (
  <button type="button" aria-pressed={ativo} className={`vit-op ${className ?? ''}`} {...p} />
);
const Linha: React.FC<{ rotulo?: string; children: React.ReactNode }> = ({ rotulo, children }) => (
  <div className="flex flex-wrap items-center justify-center gap-2">
    {rotulo && <span className="vit-rotulo">{rotulo}</span>}
    {children}
  </div>
);

export const Produtos: React.FC<{
  destaque: FotoGaleria;
  escolhidas: FotoGaleria[];
  todas: FotoGaleria[];
  cliente: string;
  carrinho: Carrinho;
  setCarrinho: (c: Carrinho) => void;
  onContinuar: () => void;
  /** Loja depois da entrega: só quadros e álbum, sem "seguir só com as fotos"; vale qualquer foto entregue. */
  modoLoja?: boolean;
}> = ({ destaque, escolhidas, todas, cliente, carrinho, setCarrinho, onContinuar, modoLoja }) => {
  // Fotos que podem ir para as peças: as escolhidas (na loja, todas as entregues, começando pelas marcadas).
  const base = escolhidas.length ? escolhidas : [destaque];
  const fotos = modoLoja ? [...base, ...todas.filter((f) => !base.includes(f))] : base;
  // O álbum precisa de várias: começa pelas escolhidas e completa com as demais da sessão.
  const fotosAlbum = [...base, ...todas.filter((f) => !base.includes(f))];
  const porId = (id: string) => todas.find((f) => f.id === id) ?? destaque;

  const [ambiente, setAmbiente] = useState<1 | 2>(1);
  const [cena, setCena] = useState<Cena>('sala');
  const [produto, setProduto] = useState<Produto>('quadro');
  const [tamanho, setTamanho] = useState(carrinho.quadro?.tamanho ?? 'q50');
  const [orientacao, setOrientacao] = useState<'v' | 'h'>(carrinho.quadro?.orientacao ?? 'v');
  const [moldura, setMoldura] = useState(carrinho.quadro?.acabamento ?? carrinho.miniAcabamento ?? 'preto');
  const [parede, setParede] = useState(PAREDES[0][1]);
  const [slot, setSlot] = useState(0);
  const [fotoQuadro, setFotoQuadro] = useState<string | null>(null);
  const [fotosMini, setFotosMini] = useState<string[]>(() => Array.from({ length: 6 }, (_, i) => fotos[i % fotos.length].id));
  const [nome, setNome] = useState(carrinho.albumCapa?.nome ?? cliente.slice(0, 28));
  const [nomeCapa, setNomeCapa] = useState(nome);
  const [comFoto, setComFoto] = useState(carrinho.albumCapa?.comFoto ?? false);
  const [fotoCapa, setFotoCapa] = useState(base[0].id);
  const [lamina, setLamina] = useState(0); // 0 = álbum fechado
  const [espaco, setEspaco] = useState(0);
  const [trocas, setTrocas] = useState<Record<string, string>>({});
  const [deitadas, setDeitadas] = useState<Set<string>>(new Set());

  // Descobre quais fotos são horizontais pela miniatura, para preencher bem os espaços deitados.
  const anotar = (id: string, img: HTMLImageElement) => {
    if (img.naturalWidth > img.naturalHeight) setDeitadas((s) => (s.has(id) ? s : new Set(s).add(id)));
  };

  const t = QUADRO_TAMANHOS.find((x) => x.id === tamanho)!;
  const [menor, maior] = medidas(t.nome);
  const deitado = orientacao === 'h';
  const mini = produto === 'trio' ? 'mini3' : 'mini6';
  const quantos = produto === 'trio' ? 3 : 6;
  const preferida = (lista: FotoGaleria[], horizontal: boolean) => {
    const iguais = lista.filter((f) => deitadas.has(f.id) === horizontal);
    return iguais.length ? iguais : lista;
  };
  const idQuadro = fotoQuadro ?? (deitado ? preferida(fotos, true)[0] : destaque).id;

  // Fotos das lâminas: cada espaço recebe uma foto da mesma orientação, até o cliente trocar.
  const contagem = { v: 0, h: 0 };
  const idsAlbum = LAMINAS.map((l, k) => l.map((s, i) => {
    const lista = preferida(fotosAlbum, s[0] === 'h');
    return trocas[`${k}-${i}`] ?? lista[contagem[s[0]]++ % lista.length].id;
  }));

  const noPalco = useRef<HTMLDivElement>(null);
  const palco = useRef<Palco | null>(null);
  useEffect(() => {
    palco.current = criarPalco(noPalco.current!, {
      aoEscolherSlot: setSlot,
      aoVirar: (n) => { setLamina(n); setEspaco(0); },
    });
    return () => palco.current?.destruir();
  }, []);

  useEffect(() => { const h = setTimeout(() => setNomeCapa(nome), 350); return () => clearTimeout(h); }, [nome]);

  const estado = {
    ambiente, cena, produto,
    largura: deitado ? maior : menor, altura: deitado ? menor : maior, pequeno: tamanho === QUADRO_TAMANHOS[0].id,
    moldura: QUADRO_ACABAMENTOS.find((a) => a.id === moldura)!.cor,
    parede,
    fotos: produto === 'quadro' ? [porId(idQuadro).grande] : fotosMini.slice(0, quantos).map((id) => porId(id).grande),
    slot,
    capa: { nome: nomeCapa.trim() || ' ', comFoto, foto: porId(fotoCapa).grande },
    album: idsAlbum.map((l) => l.map((id) => porId(id).grande)),
  };
  const assinatura = JSON.stringify({ ...estado, slot: 0 }); // escolher o quadrinho não redesenha o palco
  useEffect(() => { palco.current?.desenhar(estado); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [assinatura]);

  const trocarAmbiente = (a: 1 | 2) => {
    setAmbiente(a);
    if (a === 2 && produto === 'album') setProduto('quadro');
  };
  const trocarProduto = (p: Produto) => { setProduto(p); setSlot(0); };

  /* ——— Miniaturas: o que o toque numa foto troca agora ——— */
  let listaFotos = fotos;
  let atual: string | null = idQuadro;
  let usar = (id: string) => setFotoQuadro(id);
  if (produto === 'trio' || produto === 'seis') {
    atual = fotosMini[slot];
    usar = (id) => setFotosMini((l) => l.map((x, i) => (i === slot ? id : x)));
  }
  if (produto === 'album') {
    listaFotos = fotosAlbum;
    if (lamina) {
      atual = idsAlbum[lamina - 1][espaco];
      // Guarda também as outras como estão, para trocar uma não mexer nas demais.
      usar = (id) => setTrocas(Object.fromEntries(idsAlbum.flatMap((l, k) => l.map((x, i) => [`${k}-${i}`, k === lamina - 1 && i === espaco ? id : x]))));
    } else if (comFoto) { atual = fotoCapa; usar = setFotoCapa; } else listaFotos = [];
  }

  /* ——— Pedido ——— */
  const itemQuadro = { tamanho, acabamento: moldura, orientacao, foto: porId(idQuadro).arquivo };
  const itemMini = { mini, miniAcabamento: moldura, miniFotos: fotosMini.slice(0, quantos).map((id) => porId(id).arquivo) };
  const itemCapa = { nome: nome.trim(), comFoto, ...(comFoto ? { foto: porId(fotoCapa).arquivo } : {}) };
  const igual = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  const ativo = produto === 'quadro' ? igual(carrinho.quadro, itemQuadro)
    : produto === 'album' ? !!carrinho.album && igual(carrinho.albumCapa, itemCapa)
      : igual({ mini: carrinho.mini, miniAcabamento: carrinho.miniAcabamento, miniFotos: carrinho.miniFotos }, itemMini);
  const jaTemOutro = !ativo && (produto === 'quadro' ? !!carrinho.quadro : produto === 'album' ? !!carrinho.album : !!carrinho.mini);
  const semEste = (): Carrinho => {
    const c = { ...carrinho };
    if (produto === 'quadro') delete c.quadro;
    else if (produto === 'album') { delete c.album; delete c.albumCapa; }
    else { delete c.mini; delete c.miniAcabamento; delete c.miniFotos; }
    return c;
  };
  const adicionar = () => {
    if (ativo) return setCarrinho(semEste());
    if (produto === 'quadro') return setCarrinho({ ...carrinho, quadro: itemQuadro });
    if (produto === 'album') return setCarrinho({ ...carrinho, album: true, albumCapa: itemCapa });
    return setCarrinho({ ...carrinho, ...itemMini });
  };
  const preco = produto === 'quadro' ? t.preco : produto === 'album' ? ALBUM.preco : MINI_QUADROS.find((m) => m.id === mini)!.preco;
  const titulo = produto === 'quadro' ? `Quadro ${deitado ? `${maior} × ${menor}` : `${menor} × ${maior}`} cm`
    : produto === 'album' ? ALBUM.nome : MINI_QUADROS.find((m) => m.id === mini)!.nome;
  const detalhe = produto === 'quadro' ? t.detalhe : produto === 'album' ? ALBUM.detalhe : MINI_QUADROS.find((m) => m.id === mini)!.detalhe;

  // Resumo do que foi adicionado (para a barra de baixo deixar claro que produtos são opcionais).
  const adicionados = [
    carrinho.quadro && (QUADRO_TAMANHOS.find((x) => x.id === carrinho.quadro!.tamanho)?.preco ?? 0),
    carrinho.mini && (MINI_QUADROS.find((m) => m.id === carrinho.mini)?.preco ?? 0),
    carrinho.album && ALBUM.preco,
  ].filter((v): v is number => typeof v === 'number');
  const totalProdutos = adicionados.reduce((s, v) => s + v, 0);
  const seguirSemProdutos = () => { setCarrinho({}); onContinuar(); };

  // No Ambiente 2 ficam as quatro molduras clássicas (mais a que já estiver escolhida).
  const molduras = QUADRO_ACABAMENTOS.filter((a, i) => ambiente === 1 || i < 4 || a.id === moldura);

  return (
    <section className={`max-w-6xl mx-auto px-4 md:px-8 pb-40 ${modoLoja ? 'pt-32' : 'pt-24'}`}>
      {!modoLoja && (
        <p className="text-center text-xs text-zinc-500 mb-3">
          Leve para casa. É opcional: as fotos do seu pacote já estão garantidas.{' '}
          <button onClick={seguirSemProdutos} className="text-zinc-300 hover:text-white underline underline-offset-4 decoration-zinc-600">
            Seguir só com as minhas fotos
          </button>
        </p>
      )}

      <div className="space-y-2 mb-3">
        <Linha>
          <Op ativo={ambiente === 1} onClick={() => trocarAmbiente(1)}>Ambiente 1</Op>
          <Op ativo={ambiente === 2} onClick={() => trocarAmbiente(2)}>Ambiente 2</Op>
          {ambiente === 2 && CENAS.map(([id, n]) => <Op key={id} ativo={cena === id} onClick={() => setCena(id)}>{n}</Op>)}
        </Linha>
        <Linha>
          {PRODUTOS.filter(([id]) => ambiente === 1 || id !== 'album').map(([id, n]) => <Op key={id} ativo={produto === id} onClick={() => trocarProduto(id)}>{n}</Op>)}
        </Linha>
      </div>

      {/* Compra logo acima do palco: o que está na tela, preço, prazo e o botão */}
      <div className="vit-compra">
        <div className="min-w-0">
          <p className="gal-serif text-xl md:text-2xl text-white leading-tight">{titulo} <span className="text-[#f0cf86] whitespace-nowrap">· {brl(preco)}</span></p>
          <p className="text-[11px] text-zinc-500 mt-1">{detalhe}</p>
          <p className="text-[11px] text-zinc-300 mt-0.5">Fica pronto em até {prazoDoItem(titulo)} dias após o pagamento</p>
        </div>
        <div className="flex flex-col items-center gap-1 shrink-0">
          <button onClick={adicionar}
            className={`inline-flex items-center justify-center gap-2 px-7 py-3.5 text-[11px] font-semibold uppercase tracking-[0.2em] border border-[#d4a54a] ${ativo ? 'bg-[#d4a54a] text-black' : 'vit-pulsa'}`}>
            {ativo ? <Check size={16} /> : <Plus size={16} />}
            {ativo ? 'No seu pedido' : jaTemOutro ? 'Trocar por este no pedido' : 'Levar também'}
          </button>
          {(ativo || jaTemOutro) && (
            <button onClick={() => setCarrinho(semEste())} className="text-[11px] text-zinc-500 hover:text-zinc-200 underline underline-offset-4 decoration-zinc-700">
              Remover do pedido
            </button>
          )}
        </div>
      </div>

      <div ref={noPalco} className="vit-palco" />

      <div className="mt-3 space-y-3">
        {ambiente === 1 && (
          <Linha>
            {produto === 'album' ? (
              <>
                <Op onClick={() => palco.current?.virar(lamina ? -99 : 1)}>{lamina ? 'Fechar álbum' : 'Abrir álbum'}</Op>
                <Op onClick={() => palco.current?.virar(-1)} disabled={lamina < 2}>Página anterior</Op>
                <Op onClick={() => palco.current?.virar(1)} disabled={!lamina || lamina >= LAMINAS.length}>Próxima página</Op>
              </>
            ) : (
              <>
                <Op onClick={() => palco.current?.verLateral()}>Ver a lateral</Op>
                <Op onClick={() => palco.current?.deFrente()}>De frente</Op>
              </>
            )}
          </Linha>
        )}

        {produto === 'quadro' && (['v', 'h'] as const).map((o) => (
          <Linha key={o} rotulo={o === 'v' ? 'Vertical' : 'Horizontal'}>
            {QUADRO_TAMANHOS.map((x) => {
              const [a, b] = medidas(x.nome);
              return (
                <Op key={x.id} ativo={tamanho === x.id && orientacao === o} onClick={() => { setTamanho(x.id); setOrientacao(o); if (o !== orientacao) setFotoQuadro(null); }}>
                  {o === 'v' ? `${a} × ${b}` : `${b} × ${a}`} cm
                </Op>
              );
            })}
          </Linha>
        ))}

        {produto !== 'album' && (
          <Linha rotulo="Moldura">
            {molduras.map((a) => (
              <button key={a.id} type="button" title={a.nome} aria-label={`Moldura ${a.nome}`} aria-pressed={moldura === a.id}
                onClick={() => setMoldura(a.id)} className="vit-bola" style={{ background: a.cor }} />
            ))}
          </Linha>
        )}
        {ambiente === 1 && (
          <Linha rotulo="Fundo">
            {PAREDES.map(([n, cor]) => (
              <button key={cor} type="button" title={n} aria-label={`Fundo ${n}`} aria-pressed={parede === cor}
                onClick={() => setParede(cor)} className="vit-bola" style={{ background: cor }} />
            ))}
          </Linha>
        )}

        {produto === 'album' && !lamina && (
          <>
            <Linha>
              <label className="text-xs text-zinc-500">
                Nome gravado na capa{' '}
                <input value={nome} maxLength={28} onChange={(e) => setNome(e.target.value)}
                  className="ml-1 w-52 bg-transparent border border-zinc-700 px-3 py-2 text-sm text-white focus:outline-none focus:border-[#d4a54a]" />
              </label>
            </Linha>
            <Linha>
              <Op ativo={!comFoto} onClick={() => setComFoto(false)}>Capa só com o nome</Op>
              <Op ativo={comFoto} onClick={() => setComFoto(true)}>Capa com nome e foto</Op>
            </Linha>
          </>
        )}
        {produto === 'album' && lamina > 0 && LAMINAS[lamina - 1].length > 1 && (
          <Linha rotulo="Trocar foto">
            {LAMINAS[lamina - 1].map((_, i) => <Op key={i} ativo={espaco === i} onClick={() => setEspaco(i)}>{i + 1}</Op>)}
          </Linha>
        )}

        {listaFotos.length > 0 && (
          <div className="flex gap-2 overflow-x-auto py-1">
            {listaFotos.map((f, i) => (
              <button key={f.id} type="button" onClick={() => usar(f.id)} aria-pressed={atual === f.id} aria-label={`Usar a foto ${i + 1}`}
                className={`shrink-0 h-[72px] border-2 ${i === 0 ? 'ml-auto' : ''} ${i === listaFotos.length - 1 ? 'mr-auto' : ''} ${atual === f.id ? 'border-[#d4a54a]' : 'border-transparent opacity-70 hover:opacity-100'}`}>
                <img src={f.mini} alt="" loading="lazy" draggable={false} onLoad={(e) => anotar(f.id, e.currentTarget)} className="h-full w-auto min-w-[48px] object-cover" />
              </button>
            ))}
          </div>
        )}

        <p className="text-center text-[11px] text-zinc-500" aria-live="polite">
          {[
            ambiente === 1 && 'Arraste para girar',
            (produto === 'trio' || produto === 'seis') && `quadro ${slot + 1} selecionado: toque em um quadro e depois na foto`,
            produto === 'album' && (lamina ? `lâmina ${lamina} de ${LAMINAS.length}` : 'toque na capa para abrir'),
          ].filter(Boolean).join(' · ')}
        </p>
      </div>

      {produto === 'album' && (
        <p className="mt-6 max-w-md mx-auto text-center text-sm text-zinc-400 font-light leading-relaxed">Capa em couro legítimo com o nome marcado a fogo. Diagramado por mim com as suas fotos: o que você vê aqui é um exemplo, e você aprova o layout antes da impressão.</p>
      )}

      <div className="mt-8 max-w-md mx-auto text-center border-t border-zinc-800 pt-6">
        <p className="text-sm text-zinc-300 font-light leading-relaxed">Sua parede pede um tamanho maior, mais quadros ou outro projeto? Os valores acima valem para as opções desta página. Encomendas personalizadas eu orço com você.</p>
        <a href={`https://wa.me/5548996231894?text=${encodeURIComponent('Olá Mac, quero um orçamento de quadros personalizados, fora das opções da galeria.')}`} target="_blank" rel="noopener noreferrer" className="inline-block mt-3 text-xs uppercase tracking-[0.18em] text-[#f0cf86] underline underline-offset-4 py-2">Falar com o Mac</a>
      </div>

      <div className="fixed bottom-0 inset-x-0 z-40 barra">
        <div className="max-w-6xl mx-auto px-4 md:px-8 py-4 flex items-center justify-between gap-4">
          <div className="min-w-0">
            {adicionados.length === 0 ? (
              <>
                <p className="text-sm text-white">Nenhum produto adicionado</p>
                <p className="text-[11px] text-zinc-500 mt-0.5">{modoLoja ? 'Escolha o quadro, os mini-quadros ou o álbum.' : 'Produtos são opcionais. Escolha só o que fizer sentido para você.'}</p>
              </>
            ) : (
              <>
                <p className="text-sm text-white">{adicionados.length} produto{adicionados.length > 1 ? 's' : ''} no pedido · <span className="text-[#f0cf86]">{brl(totalProdutos)}</span></p>
                <button onClick={modoLoja ? () => setCarrinho({}) : seguirSemProdutos} className="text-[11px] text-zinc-500 hover:text-zinc-200 underline underline-offset-4 decoration-zinc-700 mt-0.5">
                  {modoLoja ? 'Tirar todos' : 'Tirar todos e seguir só com as fotos'}
                </button>
              </>
            )}
          </div>
          <button onClick={onContinuar} disabled={!!modoLoja && adicionados.length === 0}
            className="shrink-0 ml-auto bg-white text-black px-5 md:px-8 py-4 text-[10px] md:text-[11px] font-semibold uppercase tracking-[0.25em] hover:bg-[#f0cf86] transition-colors disabled:opacity-40 disabled:hover:bg-white">
            {adicionados.length === 0 ? (modoLoja ? 'Revisar meu pedido' : 'Continuar só com as fotos') : 'Revisar meu pedido'}
          </button>
        </div>
      </div>
    </section>
  );
};
