# Pré-curadoria Mac Frois

Roda **no seu computador**, antes de subir as fotos para a galeria do cliente. Nenhuma foto sai da máquina.

## Como usar

1. No Lightroom, exporte a sessão com a colorização leve (como já faz para o Selpics), numa pasta. Exemplo: `...\RETRATOS FULANO\ESCOLHA`.
2. **Arraste essa pasta para cima do arquivo `PRE-CURADORIA.bat`.**
3. Em cerca de 1 minuto (para ~160 fotos) o relatório abre no navegador.
4. No relatório:
   - **Descartadas:** confira cada uma. Se discordar, clique em **Manter**.
   - **Atenção:** olhos semicerrados, olhando para baixo, foco um pouco mais suave. Decida você.
   - Clique na foto para ver grande.
5. Clique em **Baixar decisões finais** e depois rode no terminal, para mover as prévias conforme as suas decisões:

   ```
   py curadoria.py --aplicar "...\PRE-CURADORIA\decisoes.json"
   ```

O resultado fica numa pasta **PRE-CURADORIA** ao lado da pasta das fotos:

| Pasta | O que tem |
|---|---|
| `aprovadas/` | prévias prontas para a galeria (2048 px, sRGB, ajuste leve) |
| `descartadas/` | o que a ferramenta sugere tirar |
| `relatorio.html` | o relatório visual |
| `relatorio.csv` | os mesmos dados em planilha |

**Os seus arquivos originais nunca são alterados.**

## O que ela detecta

| Problema | Como decide |
|---|---|
| Olhos fechados / piscando | Modelo de rosto do Google MediaPipe. Se a pessoa está **olhando para baixo**, vira "atenção", não descarte. |
| Tremida / fora de foco | Nitidez **nos olhos**, comparada com as fotos **vizinhas da mesma pose**. Só descarta quando está bem mais macia que as irmãs. |
| Escura demais | Olha as **partes mais claras do rosto**. Low-key bem feito passa. |
| Estourada | Quanto do rosto ficou branco puro, sem detalhe. |
| Corpo inteiro | Procura o rosto em recortes ampliados quando ele é pequeno na foto. |

## Ajuste leve da prévia

- Exposição pelo rosto, no máximo ±0,5 EV, com 70% da correção. Em foto low-key, no máximo +0,15 EV, para não matar o clima.
- Balanço de branco suave, até 4% por canal.
- Um toque de contraste local.

Os limites ficam no começo do `curadoria.py` e podem ser ajustados.

## Primeiro teste (Juliana Martins, 161 fotos, 50 s)

- 123 aprovadas, 29 com atenção, 9 descartadas (7 tremidas, 2 piscando).
- Conferido à mão: as tremidas estão de fato mais macias que as vizinhas da mesma pose; a série low-key foi mantida.
