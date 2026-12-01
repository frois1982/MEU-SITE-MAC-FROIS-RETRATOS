// Tela de obrigado, depois da seleção enviada: a melhor foto do cliente (a "capa" escolhida no painel)
// desfocada ao fundo e nítida ao lado, com o agradecimento e o prazo de entrega na frente.
import React, { useMemo } from 'react';
import { Check, MessageCircle, Star } from 'lucide-react';
import { LINK_AVALIACAO_GOOGLE } from '../../components/AvalieGoogle';
import { prazoDoItem } from '../../lib/producao';

/** Depois de pagar quadros/álbum na entrega: prazos de produção e lembrete do download. */
export const ObrigadoImpressos: React.FC<{
  cliente: string; foto: { grande: string; alt: string }; itens: { nome: string; detalhe: string }[];
  ate: string; aprovado?: boolean; aoVoltar: () => void;
}> = ({ cliente, foto, itens, ate, aprovado, aoVoltar }) => {
  const prazo = new Date(ate).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' });
  const surge = (s: number) => ({ animationDelay: `${s}s` });
  return (
    <section className="despedida obrigado relative min-h-[100svh] overflow-hidden">
      <div className="despedida-fundo obrigado-fundo" style={{ backgroundImage: `url("${foto.grande}")` }} aria-hidden="true" />
      <div className="relative min-h-[100svh] max-w-3xl mx-auto px-6 py-16 md:py-24 flex flex-col justify-center text-center">
        <div className="selo mx-auto"><Check size={36} className="text-[#f0cf86]" /></div>
        <p className="gal-caps text-[#d4a54a] mt-6 ab-surge" style={surge(0.3)}>{aprovado ? 'Pagamento aprovado' : 'Pedido recebido'}</p>
        <h2 className="gal-serif italic text-5xl md:text-6xl leading-[1.05] text-white mt-4 ab-surge" style={surge(0.5)}>Muito obrigado, {cliente}.</h2>
        <p className="mt-5 text-zinc-200 font-light ab-surge" style={surge(0.7)}>Enviei para o seu e-mail a confirmação, com os prazos de produção. Os prazos contam a partir de hoje.</p>
        <ul className="mt-8 border-y border-white/10 divide-y divide-white/10 text-left ab-surge" style={surge(0.9)}>
          {itens.map((i) => {
            const dias = prazoDoItem(i.nome);
            return (
              <li key={i.nome} className="py-4 flex justify-between gap-4">
                <span><span className="block text-white text-sm">{i.nome}</span><span className="block text-zinc-400 text-xs mt-1">{i.detalhe}</span></span>
                {dias && <span className="text-[#f0cf86] text-sm whitespace-nowrap">em até {dias} dias</span>}
              </li>
            );
          })}
        </ul>
        <div className="mt-8 border border-[#d4a54a]/50 bg-black/40 px-5 py-4 text-sm text-zinc-200 leading-relaxed ab-surge" style={surge(1.1)}>
          Atenção: o seu download das fotos continua aberto até <strong className="text-[#f0cf86]">{prazo}</strong>. Volte às suas fotos e baixe antes do prazo, depois o link deixa de funcionar.
        </div>
        <div className="mt-8 flex flex-wrap justify-center gap-3 ab-surge" style={surge(1.3)}>
          <button onClick={aoVoltar} className="inline-flex items-center gap-2 whitespace-nowrap bg-white text-black px-7 py-4 text-[11px] font-semibold uppercase tracking-[0.25em] hover:bg-[#f0cf86] transition-colors">Voltar às minhas fotos</button>
          <a href="https://wa.me/5548996231894" target="_blank" rel="noopener noreferrer"
            className="inline-flex items-center gap-2 whitespace-nowrap border border-zinc-600 bg-black/30 px-6 py-4 text-[11px] font-semibold uppercase tracking-[0.25em] text-zinc-200 hover:border-white hover:text-white transition-colors">
            <MessageCircle size={14} /> Falar com o Mac
          </a>
        </div>
      </div>
    </section>
  );
};

export const Obrigado: React.FC<{
  cliente: string; foto: { grande: string; alt: string }; dias: number;
  aprovado?: boolean; temImpressos?: boolean; entregue?: boolean;
}> = ({ cliente, foto, dias, aprovado, temImpressos, entregue }) => {
  const brilhos = useMemo(() => Array.from({ length: 28 }, (_, i) => ({ left: `${(i * 37) % 100}%`, top: `${60 + ((i * 53) % 40)}%`, animationDelay: `${(i * 0.37) % 4}s` })), []);
  const surge = (s: number) => ({ animationDelay: `${s}s` });
  return (
    <section className="despedida obrigado relative min-h-[100svh] overflow-hidden">
      <div className="despedida-fundo obrigado-fundo" style={{ backgroundImage: `url("${foto.grande}")` }} aria-hidden="true" />
      <div className="brilhos absolute inset-0 pointer-events-none" aria-hidden="true">{brilhos.map((b, i) => <i key={i} style={b} />)}</div>

      <div className="relative min-h-[100svh] max-w-6xl mx-auto grid md:grid-cols-2 md:items-center md:gap-14 md:px-8">
        <figure className="despedida-quadro">
          <img src={foto.grande} alt={foto.alt} />
        </figure>
        <div className="relative px-6 pb-14 -mt-16 md:mt-0 md:py-12 text-center md:text-left">
          <div className="selo mx-auto md:mx-0"><Check size={36} className="text-[#f0cf86]" /></div>
          <p className="gal-caps text-[#d4a54a] mt-4 md:mt-6 ab-surge" style={surge(0.3)}>{aprovado ? 'Pagamento aprovado' : 'Seleção recebida'}</p>
          <h2 className="gal-serif italic text-5xl lg:text-7xl leading-[1.05] text-white mt-4 ab-surge" style={surge(0.55)}>Muito obrigado, {cliente}.</h2>
          <p className="mt-4 md:mt-6 text-lg text-zinc-100 font-light ab-surge" style={surge(0.8)}>Obrigado por sua seleção, agora é conosco.</p>
          <p className="mt-3 text-zinc-300 font-light leading-relaxed ab-surge" style={surge(0.95)}>
            {entregue
              ? 'As suas fotos tratadas já foram entregues. Se precisar do link outra vez, é só falar comigo.'
              : <>Aguarde até <strong className="font-semibold text-[#f0cf86]">{dias} dias</strong>, que nós entregaremos por um link as suas fotos para download, tratadas em alta resolução e otimizadas para a web.</>}
          </p>
          {temImpressos && !entregue && (
            <p className="mt-4 text-sm text-zinc-400 font-light ab-surge" style={surge(1.05)}>Sobre os impressos, eu te aviso quando estiverem prontos para retirar ou entregar.</p>
          )}

          <div className="mt-10 flex flex-wrap justify-center md:justify-start gap-3 ab-surge" style={surge(1.2)}>
            <a href={LINK_AVALIACAO_GOOGLE} target="_blank" rel="noopener noreferrer"
              className="inline-flex items-center gap-3 whitespace-nowrap border border-[#d4a54a] px-6 py-4 text-[11px] font-semibold uppercase tracking-[0.25em] text-[#f0cf86] hover:bg-[#d4a54a] hover:text-black transition-colors">
              <span className="flex gap-0.5" aria-hidden="true">{[0, 1, 2, 3, 4].map((i) => <Star key={i} size={12} fill="currentColor" strokeWidth={0} />)}</span> Avaliar no Google
            </a>
            <a href="https://wa.me/5548996231894" target="_blank" rel="noopener noreferrer"
              className="inline-flex items-center gap-2 whitespace-nowrap border border-zinc-600 bg-black/30 px-6 py-4 text-[11px] font-semibold uppercase tracking-[0.25em] text-zinc-200 hover:border-white hover:text-white transition-colors">
              <MessageCircle size={14} /> Falar com o Mac
            </a>
          </div>
          <p className="gal-caps text-zinc-400 mt-12">Mac Frois · Estúdio de Retratos</p>
        </div>
      </div>
    </section>
  );
};
