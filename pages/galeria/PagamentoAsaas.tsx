// Pix e cartão pelo Asaas, com confirmação automática.
// No cartão, o cliente escolhe as parcelas aqui e digita o cartão SÓ na página segura do Asaas.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Copy, Lock } from 'lucide-react';
import { brl } from '../../data/galeria-demo';
import { documentoValido, type OpcaoCartao } from '../../lib/cartao';

const reais = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const campo = 'w-full bg-black border border-zinc-700 px-4 py-3 text-sm text-white focus:outline-none focus:border-[#d4a54a]';
const botaoPrincipal = 'w-full inline-flex justify-center items-center gap-2 bg-white text-black px-8 py-4 text-[11px] font-semibold uppercase tracking-[0.3em] hover:bg-[#f0cf86] disabled:opacity-50';

type Cobranca = { forma: 'pix' | 'cartao'; url: string; pix: { imagem: string; copiaECola: string } | null; parcelas: number; parcela: number; total: number };

export const PagamentoAsaas: React.FC<{
  forma: 'pix' | 'cartao'; opcoes: OpcaoCartao[]; total: number; codigo: string;
  api: (acao: string, dados?: Record<string, unknown>) => Promise<any>;
  onPago: (noCartao: boolean) => void;
  onTrocar?: () => void; // troca entre Pix e cartão (só existe quando as duas formas estão disponíveis)
  onTelaAberta?: (aberta: boolean) => void; // QR ou tela do cartão à mostra
}> = ({ forma, opcoes, total, codigo, api, onPago, onTrocar, onTelaAberta }) => {
  const [parcelas, setParcelas] = useState(1);
  const [nome, setNome] = useState('');
  const [documento, setDocumento] = useState('');
  const [cobranca, setCobranca] = useState<Cobranca | null>(null);
  const [msg, setMsg] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const opcao = opcoes.find((o) => o.parcelas === parcelas) ?? opcoes[0];
  const aoPagar = useRef(onPago);
  aoPagar.current = onPago;
  const avisado = useRef(false);
  const noCartao = useRef(false);
  noCartao.current = cobranca?.forma === 'cartao';

  const conferir = useCallback(async (manual: boolean) => {
    try {
      const { pago } = await api('cobranca_status', { codigo });
      if (pago && !avisado.current) { avisado.current = true; aoPagar.current(noCartao.current); }
      else if (!pago && manual) setMsg('O pagamento ainda não foi confirmado. Se você acabou de pagar, aguarde alguns segundos.');
    } catch (e: any) { if (manual) setMsg(e.message); }
  }, [api, codigo]);

  // Com uma cobrança aberta, confere sozinho (a cada 8 s e quando o cliente volta para a galeria).
  // Continua conferindo mesmo se o cliente trocar de aba entre Pix e Cartão.
  useEffect(() => {
    if (!cobranca) return;
    const talvez = () => { if (document.visibilityState === 'visible') conferir(false); };
    const relogio = window.setInterval(talvez, 8000);
    document.addEventListener('visibilitychange', talvez);
    return () => { window.clearInterval(relogio); document.removeEventListener('visibilitychange', talvez); };
  }, [cobranca, conferir]);

  useEffect(() => { setMsg(''); }, [forma]);

  const telaAberta = cobranca?.forma === forma;
  useEffect(() => { onTelaAberta?.(telaAberta); }, [telaAberta, onTelaAberta]);

  // Quem pagou, saiu desta tela e voltou: confere logo ao abrir.
  useEffect(() => { conferir(false); }, [conferir]);

  const preparar = async (e: React.FormEvent) => {
    e.preventDefault(); setMsg('');
    if (!documentoValido(documento)) return setMsg('Confira o CPF ou CNPJ.');
    setOcupado(true);
    try { setCobranca({ ...(await api('cobrar', { codigo, forma, parcelas, nome, documento })), forma }); }
    catch (err: any) { setMsg(err.message); conferir(false); } // se a cobrança anterior já foi paga, avança
    setOcupado(false);
  };

  const copiar = async (texto: string) => {
    try { await navigator.clipboard.writeText(texto); } catch {
      const t = document.createElement('textarea'); t.value = texto; document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove();
    }
    setCopiado(true); setTimeout(() => setCopiado(false), 2500);
  };

  const rodapeEspera = (
    <>
      <p role="status" className="mt-5 flex items-center justify-center gap-2 text-xs text-zinc-400">
        <span className="w-2 h-2 rounded-full bg-[#d4a54a] animate-pulse" />
        Aguardando a confirmação. Esta tela avança sozinha.
      </p>
      <button onClick={() => conferir(true)} className="mt-4 w-full border border-zinc-700 px-5 py-3 text-[10px] uppercase tracking-[0.25em] text-zinc-200 hover:border-[#d4a54a]">Já paguei, verificar agora</button>
      {msg && <p className="mt-3 text-xs text-amber-400">{msg}</p>}
      {onTrocar && (
        <button onClick={onTrocar} className="mt-5 w-full text-xs text-zinc-400 underline underline-offset-4 decoration-zinc-600 hover:text-white">
          Ainda não pagou? {forma === 'pix' ? 'Pagar no cartão' : 'Pagar por Pix'}
        </button>
      )}
    </>
  );

  if (cobranca && telaAberta) {
    if (cobranca.pix) {
      return (
        <div className="flex flex-col items-center text-center">
          <img src={cobranca.pix.imagem} alt={`QR Code Pix de ${brl(cobranca.total)}`} className="w-52 h-52 bg-white p-2" />
          <p className="text-white text-lg mt-4 gal-serif">{reais(cobranca.total)}</p>
          <p className="text-sm text-zinc-300 mt-2">Aponte a câmera do app do seu banco ou use o código abaixo.</p>
          <button onClick={() => copiar(cobranca.pix!.copiaECola)} className="mt-4 inline-flex items-center gap-2 border border-zinc-700 px-5 py-3 text-[10px] uppercase tracking-[0.25em] text-zinc-200 hover:border-[#d4a54a] hover:text-white">
            {copiado ? <Check size={12} /> : <Copy size={12} />} {copiado ? 'Código copiado' : 'Copiar código Pix'}
          </button>
          {rodapeEspera}
          <p className="mt-3 text-[10px] text-zinc-600 tracking-[0.15em] uppercase">Pedido {codigo}</p>
        </div>
      );
    }
    return (
      <div className="text-center py-4">
        <p className="text-white text-lg gal-serif">{cobranca.parcelas}× de {reais(cobranca.parcela)}</p>
        <p className="text-sm text-zinc-400 mt-3 mb-6 leading-relaxed">A página de pagamento abre em outra aba. Depois de pagar, volte para esta aba.</p>
        <a href={cobranca.url} target="_blank" rel="noopener noreferrer" className={botaoPrincipal}><Lock size={13} /> Abrir pagamento seguro</a>
        {rodapeEspera}
        <button onClick={() => { setCobranca(null); setMsg(''); }} className="mt-4 text-[10px] uppercase tracking-[0.25em] text-zinc-500 hover:text-zinc-300">Mudar as parcelas</button>
      </div>
    );
  }

  return (
    <form onSubmit={preparar} className="space-y-3">
      {forma === 'cartao' && opcao ? (
        <>
          <label className="block">
            <span className="block text-xs text-zinc-500 mb-1">Parcelas</span>
            <select value={parcelas} onChange={(e) => setParcelas(Number(e.target.value))} className={campo}>
              {opcoes.map((o) => (
                <option key={o.parcelas} value={o.parcelas}>{o.parcelas}× de {reais(o.parcela)}{o.parcelas > 1 ? ` (total ${reais(o.total)})` : ''}</option>
              ))}
            </select>
          </label>
          <p className="text-xs text-zinc-500 leading-relaxed">
            Total no cartão: <span className="text-white">{reais(opcao.total)}</span>, já com a taxa do cartão. No Pix: {reais(total)}.
          </p>
        </>
      ) : (
        <p className="text-center"><span className="block text-white text-2xl gal-serif">{reais(total)}</span><span className="block text-xs text-zinc-500 mt-1">no Pix, sem acréscimo</span></p>
      )}
      <label className="block">
        <span className="block text-xs text-zinc-500 mb-1">Nome completo de quem vai pagar</span>
        <input required value={nome} onChange={(e) => setNome(e.target.value)} autoComplete="name" className={campo} />
      </label>
      <label className="block">
        <span className="block text-xs text-zinc-500 mb-1">CPF ou CNPJ</span>
        <input required value={documento} onChange={(e) => setDocumento(e.target.value)} inputMode="numeric" maxLength={18} className={campo} />
      </label>
      <button disabled={ocupado} className={`!mt-5 ${botaoPrincipal}`}>
        {ocupado ? 'Preparando…' : forma === 'pix' ? 'Gerar o Pix' : 'Continuar para o pagamento'}
      </button>
      {msg && <p className="text-xs text-red-400 text-center">{msg}</p>}
      <p className="text-[11px] text-zinc-500 text-center leading-relaxed">
        {forma === 'cartao' ? 'Os dados do cartão são digitados na página segura do Asaas. ' : ''}Nome e CPF vão para o Asaas emitir a cobrança.
      </p>
    </form>
  );
};
