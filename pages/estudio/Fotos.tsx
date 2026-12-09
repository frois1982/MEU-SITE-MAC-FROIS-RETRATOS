// As duas "pastas" da galeria no painel: as escolhidas pelo cliente (borda verde, sempre à vista)
// e todas as fotos (borda dourada), que ficam recolhidas quando a lista é longa.
import React, { useState } from 'react';
import { Check, ChevronDown, ChevronUp, Copy, FolderOpen, FolderClosed, Heart, Trash2 } from 'lucide-react';
import { botaoLinha } from './comum';
import { Acao } from './Acao';
import { numero } from '../../lib/codigos';

type Foto = { id: string; arquivo: string; mini: string };
const grade = 'grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2';
const MUITAS = 24; // acima disso, a galeria completa começa recolhida

const Miniatura: React.FC<{ f: Foto; borda: string; children?: React.ReactNode }> = ({ f, borda, children }) => (
  <figure className={`relative group outline outline-offset-[-1px] ${borda}`}>
    <img src={f.mini} alt={f.arquivo} loading="lazy" decoding="async" className="w-full aspect-[2/3] object-cover bg-zinc-900" />
    <figcaption className="absolute inset-x-0 bottom-0 bg-black/70 text-xs text-white font-mono px-1.5 py-1 truncate" title={f.arquivo}>{numero(f.arquivo) ?? f.arquivo}</figcaption>
    {children}
  </figure>
);

export const Selecionadas: React.FC<{
  fotos: Foto[]; contratadas: number; fechada: boolean; numeros: string[]; copiado: boolean; onCopiar: () => void; onReabrir: () => void;
}> = ({ fotos, contratadas, fechada, numeros, copiado, onCopiar, onReabrir }) => {
  const extras = Math.max(0, fotos.length - contratadas);
  const copiar = (
    <button className="inline-flex items-center justify-center gap-2 bg-emerald-500 text-black px-5 py-3 text-[11px] font-semibold uppercase tracking-[0.2em] hover:bg-emerald-300" onClick={onCopiar}>
      {copiado ? <Check size={14} /> : <Copy size={14} />} {copiado ? 'Filtro copiado' : 'Copiar filtro do Lightroom'}
    </button>
  );
  return (
    <section className={`mt-10 border bg-black/60 ${fotos.length ? 'border-emerald-600/70' : 'border-zinc-800'}`} aria-label="Fotos selecionadas">
      <header className={`flex flex-wrap items-center gap-x-4 gap-y-3 px-4 md:px-5 py-4 border-b ${fotos.length ? 'border-emerald-900/70 bg-emerald-950/30' : 'border-zinc-900'}`}>
        <Heart size={18} className={fotos.length ? 'text-emerald-400' : 'text-zinc-600'} fill="currentColor" />
        <div className="flex-1 min-w-[180px]">
          <h2 className="text-[12px] uppercase tracking-[0.3em] text-white">{fechada ? 'Fotos selecionadas' : 'Selecionadas até agora'} ({fotos.length})</h2>
          <p className="text-xs text-zinc-500 mt-1">
            {Math.min(fotos.length, contratadas)} de {contratadas} do pacote{extras > 0 && <span className="text-emerald-300"> · +{extras} extra{extras > 1 ? 's' : ''}</span>}
          </p>
        </div>
        {fotos.length > 12 && copiar}
      </header>
      {fotos.length === 0 ? (
        <div className="px-5 py-6">
          <p className="text-xs text-zinc-600">{fechada ? "Escolha fechada sem fotos marcadas." : "O cliente ainda não escolheu. As fotos escolhidas vão aparecer aqui."}</p>
          {fechada && <Acao classe={`${botaoLinha} mt-4`} fazendo="Reabrindo…" onClick={onReabrir}>Reabrir para o cliente alterar</Acao>}
        </div>
      ) : (
        <div className="p-3 md:p-5">
          <div className={grade}>
            {fotos.map((f) => (
              <Miniatura key={f.id} f={f} borda="outline-2 outline-emerald-500">
                <span className="absolute top-1 right-1 grid place-items-center w-5 h-5 rounded-full bg-emerald-500 text-black"><Check size={12} strokeWidth={3} /></span>
              </Miniatura>
            ))}
          </div>
          <div className="mt-5 flex flex-wrap items-center gap-4">
            {copiar}
            {fechada && <Acao classe={botaoLinha} fazendo="Reabrindo…" onClick={onReabrir}>Reabrir para o cliente alterar</Acao>}
          </div>
          <p className="text-xs text-zinc-500 mt-3">No Lightroom: Biblioteca → Filtro de texto → “Nome do arquivo” → “Contém” → cole. Fica: {numeros.slice(0, 6).join(' ')}{numeros.length > 6 ? ' …' : ''}</p>
        </div>
      )}
    </section>
  );
};

export const TodasAsFotos: React.FC<{
  fotos: Foto[]; selecionadas: string[]; capaId: string | null; podeRemover: boolean; envio?: React.ReactNode;
  onCapa: (id: string) => void; onRemover: (f: Foto) => void;
}> = ({ fotos, selecionadas, capaId, podeRemover, envio, onCapa, onRemover }) => {
  const [escolha, setEscolha] = useState<boolean | null>(null); // null = o painel decide
  const aberta = escolha ?? (fotos.length <= MUITAS && !selecionadas.length);
  const Pasta = aberta ? FolderOpen : FolderClosed;
  const recolher = () => {
    setEscolha(false);
    document.getElementById('todas-as-fotos')?.scrollIntoView({ block: 'nearest' });
  };
  return (
    <section id="todas-as-fotos" className="mt-6 border border-[#d4a54a]/40 bg-black/60 scroll-mt-4" aria-label="Fotos da galeria">
      <button className="w-full flex items-center gap-4 px-4 md:px-5 py-4 text-left hover:bg-[#d4a54a]/5 disabled:hover:bg-transparent"
        onClick={() => setEscolha(!aberta)} aria-expanded={aberta} disabled={!fotos.length}>
        <Pasta size={18} className="text-[#d4a54a]" />
        <span className="flex-1 text-[12px] uppercase tracking-[0.3em] text-white">Fotos da galeria ({fotos.length})</span>
        {fotos.length > 0 && (
          <span className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.2em] text-[#f0cf86]">
            {aberta ? <>Recolher <ChevronUp size={14} /></> : <>Mostrar <ChevronDown size={14} /></>}
          </span>
        )}
      </button>
      {envio && <div className="px-3 md:px-5 pb-4">{envio}</div>}
      {aberta && fotos.length > 0 && (
        <div className="px-3 md:px-5 pb-5">
          <div className={grade}>
            {fotos.map((f) => {
              const sel = selecionadas.includes(f.id);
              return (
                <Miniatura key={f.id} f={f} borda={sel ? 'outline-2 outline-emerald-500' : 'outline-1 outline-[#d4a54a]/35'}>
                  {capaId === f.id && <span className="absolute top-1 left-1 bg-[#d4a54a] text-black text-[9px] px-1.5 uppercase tracking-wider">capa</span>}
                  {sel && <span className="absolute top-1 right-1 grid place-items-center w-5 h-5 rounded-full bg-emerald-500 text-black group-hover:hidden"><Check size={12} strokeWidth={3} /></span>}
                  <div className="absolute top-1 right-1 hidden group-hover:flex gap-1">
                    {capaId !== f.id && <button title="Usar como capa (abre a galeria e aparece na tela de obrigado)" className="bg-black/80 text-[9px] text-white px-1.5 py-1 uppercase" onClick={() => onCapa(f.id)}>capa</button>}
                    {podeRemover && <button title="Remover foto" className="bg-black/80 text-white p-1" onClick={() => onRemover(f)}><Trash2 size={12} /></button>}
                  </div>
                </Miniatura>
              );
            })}
          </div>
          {fotos.length > MUITAS && <button className={`${botaoLinha} mt-5`} onClick={recolher}><ChevronUp size={14} /> Recolher a galeria</button>}
        </div>
      )}
    </section>
  );
};
