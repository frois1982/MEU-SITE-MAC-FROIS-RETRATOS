// Foto ampliada (com zoom) e modo Cinema (apresentação em tela cheia).
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { X, ChevronLeft, ChevronRight, Download, Check, ZoomIn, ZoomOut, Pause, Play } from 'lucide-react';
import type { Foto } from './tipos';

const useTravarRolagem = () => useEffect(() => { document.body.style.overflow = 'hidden'; return () => { document.body.style.overflow = ''; }; }, []);

export const Ampliada: React.FC<{
  fotos: Foto[]; indice: number; setIndice: (i: number) => void; fechar: () => void;
  marcada: boolean; baixada: boolean; onMarcar: () => void; onBaixar: () => void;
}> = ({ fotos, indice, setIndice, fechar, marcada, baixada, onMarcar, onBaixar }) => {
  const f = fotos[indice];
  const [zoom, setZoom] = useState(false);
  const [foco, setFoco] = useState({ x: 50, y: 40 });
  const toque = useRef<number | null>(null);
  const ir = useCallback((d: number) => { setZoom(false); setIndice((indice + d + fotos.length) % fotos.length); }, [indice, fotos.length, setIndice]);
  useTravarRolagem();
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'ArrowLeft') ir(-1); else if (e.key === 'ArrowRight') ir(1); else if (e.key === 'Escape') fechar(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [ir, fechar]);
  const apontar = (e: { currentTarget: Element; clientX: number; clientY: number }) => {
    const r = e.currentTarget.parentElement!.getBoundingClientRect();
    setFoco({ x: Math.max(0, Math.min(100, ((e.clientX - r.left) / r.width) * 100)), y: Math.max(0, Math.min(100, ((e.clientY - r.top) / r.height) * 100)) });
  };
  return (
    <div className="ent-visor" role="dialog" aria-modal="true" aria-label="Foto ampliada">
      <div className="flex items-center justify-between gap-3 px-3 md:px-6 h-16 shrink-0">
        <p className="gal-caps text-zinc-500">{indice + 1} / {fotos.length}</p>
        <div className="flex items-center gap-2">
          <button className="ent-icone" onClick={() => setZoom(!zoom)} aria-label={zoom ? 'Reduzir' : 'Ampliar'}>{zoom ? <ZoomOut size={18} /> : <ZoomIn size={18} />}</button>
          <button className="ent-icone" onClick={fechar} aria-label="Fechar"><X size={22} /></button>
        </div>
      </div>
      <div className="flex-1 min-h-0 relative flex items-center justify-center overflow-hidden"
        onTouchStart={(e) => { toque.current = e.touches[0].clientX; }}
        onTouchEnd={(e) => { if (toque.current == null || zoom) return; const d = e.changedTouches[0].clientX - toque.current; if (Math.abs(d) > 50) ir(d > 0 ? -1 : 1); toque.current = null; }}>
        <img key={f.id} src={f.grande} alt={f.nome} draggable={false}
          className={`ent-grande ${zoom ? 'zoom' : ''}`} style={{ transformOrigin: `${foco.x}% ${foco.y}%` }}
          onClick={(e) => { apontar(e); setZoom(!zoom); }} onPointerMove={(e) => { if (zoom) apontar(e); }} />
        {!zoom && <button className="ent-seta left-2 md:left-6" onClick={() => ir(-1)} aria-label="Foto anterior"><ChevronLeft /></button>}
        {!zoom && <button className="ent-seta right-2 md:right-6" onClick={() => ir(1)} aria-label="Próxima foto"><ChevronRight /></button>}
      </div>
      <div className="flex flex-wrap justify-center gap-3 px-4 py-4 shrink-0">
        <button className={`ent-botao-linha ${marcada ? 'ativo' : ''}`} onClick={onMarcar}><Check size={14} /> {marcada ? 'Selecionada' : 'Selecionar'}</button>
        <button className="ent-botao" onClick={onBaixar}><Download size={14} /> {baixada ? 'Baixar de novo' : 'Baixar em alta'}</button>
      </div>
    </div>
  );
};

const TEMPO = 5200;
export const Cinema: React.FC<{ fotos: Foto[]; fechar: () => void }> = ({ fotos, fechar }) => {
  const [i, setI] = useState(0);
  const [pausa, setPausa] = useState(false);
  useTravarRolagem();
  useEffect(() => {
    document.documentElement.requestFullscreen?.().catch(() => {});
    return () => { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); };
  }, []);
  useEffect(() => {
    if (pausa) return;
    const t = setTimeout(() => setI((v) => (v + 1) % fotos.length), TEMPO);
    return () => clearTimeout(t);
  }, [i, pausa, fotos.length]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') fechar(); if (e.key === ' ') { e.preventDefault(); setPausa((p) => !p); } };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [fechar]);
  const camadas = [(i + fotos.length - 1) % fotos.length, i, (i + 1) % fotos.length];
  return (
    <div className={`ent-cinema ${pausa ? 'pausado' : ''}`} role="dialog" aria-modal="true" aria-label="Modo cinema">
      {camadas.map((n) => (
        <div key={fotos[n].id} className={`ent-quadro ${n === i ? 'ativo' : ''}`}>
          <div className="ent-quadro-fundo" style={{ backgroundImage: `url(${fotos[n].mini})` }} />
          <img src={fotos[n].grande} alt="" className={n % 2 ? 'ida' : 'volta'} />
        </div>
      ))}
      <div className="absolute inset-x-0 bottom-0 p-5 flex items-center justify-center gap-4 bg-gradient-to-t from-black/80 to-transparent">
        <button className="ent-icone" onClick={() => setPausa(!pausa)} aria-label={pausa ? 'Continuar' : 'Pausar'}>{pausa ? <Play size={18} /> : <Pause size={18} />}</button>
        <p className="gal-caps text-zinc-400">{i + 1} / {fotos.length}</p>
        <button className="ent-icone" onClick={fechar} aria-label="Sair do cinema"><X size={20} /></button>
      </div>
    </div>
  );
};
