// Fim da experiência quando o pagamento ainda vai ser combinado: agradece e deixa um retrato do cliente em destaque.
import React from 'react';
import { MessageCircle } from 'lucide-react';

export const Despedida: React.FC<{
  cliente: string; foto: { grande: string; alt: string }; codigo: string; total: string; onVoltar: () => void;
}> = ({ cliente, foto, codigo, total, onVoltar }) => (
  <section className="despedida relative min-h-[100svh] overflow-hidden">
    <div className="despedida-fundo" style={{ backgroundImage: `url("${foto.grande}")` }} aria-hidden="true" />
    <div className="relative min-h-[100svh] max-w-6xl mx-auto grid md:grid-cols-2 md:items-center md:gap-12 md:px-8">
      <figure className="despedida-quadro">
        <img src={foto.grande} alt={foto.alt} />
      </figure>
      <div className="relative px-6 pb-14 -mt-16 md:mt-0 md:pb-0 text-center md:text-left">
        <p className="gal-caps text-[#d4a54a] ab-surge" style={{ animationDelay: '.3s' }}>Seleção recebida</p>
        <h2 className="gal-serif italic text-5xl lg:text-7xl leading-[1.05] text-white mt-4 ab-surge" style={{ animationDelay: '.55s' }}>Muito obrigado, {cliente}.</h2>
        <p className="mt-6 text-zinc-300 font-light leading-relaxed ab-surge" style={{ animationDelay: '.8s' }}>
          Recebi a sua escolha e ela está guardada. Falta só combinar o pagamento: eu entro em contato com você.
        </p>
        <p className="mt-4 text-xs text-zinc-500 ab-surge" style={{ animationDelay: '.95s' }}>Pedido {codigo} · {total}</p>
        <div className="mt-10 ab-surge" style={{ animationDelay: '1.1s' }}>
          <p className="text-sm text-zinc-400">Pronto, você já pode fechar esta página.</p>
          <div className="mt-6 flex flex-col md:flex-row items-center gap-5">
            <a href={`https://wa.me/5548996231894?text=${encodeURIComponent(`Olá, Mac! Quero pagar o pedido ${codigo}.`)}`} target="_blank" rel="noopener noreferrer"
              className="inline-flex items-center gap-2 border border-[#d4a54a] px-7 py-4 text-[11px] font-semibold uppercase tracking-[0.3em] text-[#f0cf86] hover:bg-[#d4a54a] hover:text-black transition-colors">
              <MessageCircle size={14} /> Falar com o Mac
            </a>
            <button onClick={onVoltar} className="text-[10px] uppercase tracking-[0.3em] text-zinc-500 hover:text-white">← Voltar ao pedido</button>
          </div>
        </div>
        <p className="gal-caps text-zinc-600 mt-12">Mac Frois · Estúdio de Retratos</p>
      </div>
    </div>
  </section>
);
