// Botões do painel com sinal claro de que o clique "pegou": enquanto a ação roda, o botão mostra um
// girinho, troca o texto ("Liberando…") e ganha um brilho que corre por ele. Assim nunca parece parado.
import React, { useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';

type Props = {
  classe: string;
  /** Texto enquanto roda (se faltar, o botão mantém o texto e só mostra o girinho). */
  fazendo?: string;
  /** Ícone do botão parado; some quando ele está ocupado. */
  icone?: React.ReactNode;
  /** Quando o andamento é controlado por fora (ex.: uma etapa longa que a tela já acompanha). */
  ocupado?: boolean;
  disabled?: boolean;
  type?: 'button' | 'submit';
  title?: string;
  ariaLabel?: string;
  /** Pode devolver uma promessa: o botão fica ocupado até ela terminar. */
  onClick?: (e: React.MouseEvent<HTMLButtonElement>) => unknown;
  children?: React.ReactNode;
};

export const Acao: React.FC<Props> = ({ classe, fazendo, icone, ocupado, disabled, type = 'button', title, ariaLabel, onClick, children }) => {
  const [interno, setInterno] = useState(false);
  const vivo = useRef(true);
  useEffect(() => () => { vivo.current = false; }, []);
  const ocupadoAgora = !!ocupado || interno;
  const clicar = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (ocupadoAgora || !onClick) return;
    const r = onClick(e);
    if (r && typeof (r as Promise<unknown>).then === 'function') {
      setInterno(true);
      const fim = () => { if (vivo.current) setInterno(false); };
      (r as Promise<unknown>).then(fim, fim);
    }
  };
  return (
    <button type={type} className={`${classe}${ocupadoAgora ? ' botao-ocupado' : ''}`} disabled={disabled || ocupadoAgora} aria-busy={ocupadoAgora || undefined}
      title={title} aria-label={ariaLabel} onClick={clicar}>
      {ocupadoAgora ? <Loader2 size={14} className="animate-spin shrink-0" /> : icone}
      {ocupadoAgora && fazendo ? fazendo : children}
    </button>
  );
};

/** Link que abre outra aba (WhatsApp): ao tocar, mostra "Abrindo…" por alguns segundos, porque a aba nova às vezes demora. */
export const LinkAcao: React.FC<{ classe: string; href: string; fazendo: string; children: React.ReactNode }> = ({ classe, href, fazendo, children }) => {
  const [abrindo, setAbrindo] = useState(false);
  const relogio = useRef(0);
  useEffect(() => () => window.clearTimeout(relogio.current), []);
  return (
    <a className={`${classe}${abrindo ? ' botao-ocupado' : ''}`} href={href} target="_blank" rel="noopener noreferrer" aria-busy={abrindo || undefined}
      onClick={() => { setAbrindo(true); window.clearTimeout(relogio.current); relogio.current = window.setTimeout(() => setAbrindo(false), 3500); }}>
      {abrindo ? <><Loader2 size={14} className="animate-spin shrink-0" /> {fazendo}</> : children}
    </a>
  );
};
