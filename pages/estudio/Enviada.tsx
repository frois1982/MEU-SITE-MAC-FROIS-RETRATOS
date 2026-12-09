// Comemoração ao liberar a galeria, com o caminho de volta para a lista.
import React, { useEffect, useState } from 'react';
import { Check, Copy, MessageCircle } from 'lucide-react';
import { botao, botaoLinha } from './comum';
import { LinkAcao } from './Acao';

export const Enviada: React.FC<{
  cliente: string; email: string | null; codigo: string; capa?: string; whatsapp: string; onVoltar: () => void; onFicar: () => void;
}> = ({ cliente, email, codigo, capa, whatsapp, onVoltar, onFicar }) => {
  const [copiado, setCopiado] = useState(false);
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') onFicar(); };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [onFicar]);
  return (
    <div className="enviada fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/90 backdrop-blur-md px-4 py-8" role="dialog" aria-modal="true" aria-label="Galeria enviada">
      <div className="enviada-brilhos" aria-hidden="true">
        {Array.from({ length: 24 }, (_, i) => <i key={i} style={{ left: `${(i * 41) % 100}%`, top: `${55 + ((i * 29) % 45)}%`, animationDelay: `${(i * 0.23) % 3}s` }} />)}
      </div>
      <div className="relative w-full max-w-md text-center">
        <div className="enviada-selo mx-auto">
          {capa && <span className="enviada-capa" style={{ backgroundImage: `url("${capa}")` }} />}
          <svg viewBox="0 0 120 120" aria-hidden="true">
            <circle cx="60" cy="60" r="56" />
            <path d="M38 62 L54 78 L84 46" />
          </svg>
        </div>
        <p className="enviada-linha mt-8 text-[11px] uppercase tracking-[0.45em] text-[#d4a54a]" style={{ animationDelay: '.7s' }}>Galeria liberada</p>
        <h2 className="enviada-linha font-serif italic text-4xl md:text-5xl text-white mt-3" style={{ animationDelay: '.85s' }}>{cliente}</h2>
        <p className="enviada-linha text-sm text-zinc-300 mt-4 leading-relaxed" style={{ animationDelay: '1s' }}>
          {email ? <>O e-mail com o link e a senha foi para <b className="text-white">{email}</b>.</> : 'Nenhum e-mail foi para o cliente: mande o link pelo WhatsApp.'}
        </p>
        <div className="enviada-linha" style={{ animationDelay: '1.15s' }}>
          <button onClick={async () => { await navigator.clipboard.writeText(codigo); setCopiado(true); setTimeout(() => setCopiado(false), 2000); }}
            className="mt-5 inline-flex items-center gap-3 border border-zinc-700 px-5 py-2.5 hover:border-[#d4a54a]" title="Copiar a senha">
            <span className="text-[10px] uppercase tracking-[0.25em] text-zinc-500">Senha</span>
            <span className="font-mono tracking-[0.3em] text-white">{codigo}</span>
            {copiado ? <Check size={14} className="text-[#f0cf86]" /> : <Copy size={14} className="text-zinc-500" />}
          </button>
          <div className="mt-8 grid gap-3">
            <button autoFocus className={botao} onClick={onVoltar}>Voltar para as galerias</button>
            <LinkAcao classe={botaoLinha} href={whatsapp} fazendo="Abrindo o WhatsApp…"><MessageCircle size={14} /> {email ? 'Enviar também no WhatsApp' : 'Enviar pelo WhatsApp'}</LinkAcao>
            <button className="text-xs text-zinc-500 hover:text-white underline underline-offset-4 mt-1" onClick={onFicar}>Ficar nesta galeria</button>
          </div>
        </div>
      </div>
    </div>
  );
};
