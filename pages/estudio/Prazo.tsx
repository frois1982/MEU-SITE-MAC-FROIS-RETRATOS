// Prazo para o cliente escolher: data livre ou atalhos em dias a partir de hoje.
import React, { useState } from 'react';
import { CalendarDays } from 'lucide-react';
import { botao, botaoLinha, campo } from './comum';

const DIAS = [2, 5, 10, 15, 30];

/** Data de hoje + n dias, no formato do campo de data (horário do computador do Mac). */
const daquiA = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d.toLocaleDateString('en-CA');
};

export const AtalhosPrazo: React.FC<{ valor: string; onEscolher: (v: string) => void }> = ({ valor, onEscolher }) => (
  <div className="flex flex-wrap gap-1.5 mt-2">
    {DIAS.map((n) => (
      <button type="button" key={n} onClick={() => onEscolher(daquiA(n))}
        className={`border px-2.5 py-1 text-[11px] ${valor === daquiA(n) ? 'border-[#d4a54a] text-[#f0cf86]' : 'border-zinc-800 text-zinc-400 hover:text-white hover:border-zinc-600'}`}>
        {n} dias
      </button>
    ))}
  </div>
);

export const EditarPrazo: React.FC<{ valor: string | null; emailEnviado: boolean; onSalvar: (v: string) => Promise<unknown> }> = ({ valor, emailEnviado, onSalvar }) => {
  const [novo, setNovo] = useState<string | null>(null); // null = fechado
  const [msg, setMsg] = useState('');
  const [salvando, setSalvando] = useState(false);
  const texto = valor ? new Date(`${valor}T12:00:00`).toLocaleDateString('pt-BR') : 'sem prazo';
  if (novo === null) {
    return (
      <p className="mt-3 flex flex-wrap items-center gap-3">
        <button onClick={() => { setNovo(valor ?? ''); setMsg(''); }} className="inline-flex items-center gap-2 border border-zinc-700 bg-black/40 px-3 py-2 text-xs text-zinc-200 hover:border-[#d4a54a]">
          <CalendarDays size={13} className="text-[#d4a54a]" /> Prazo para escolher: <b className="text-white">{texto}</b> <span className="text-[#f0cf86] underline underline-offset-4">mudar</span>
        </button>
        {msg && <span className="text-xs text-[#f0cf86]">{msg}</span>}
      </p>
    );
  }
  return (
    <form className="mt-3 border border-zinc-800 bg-black/70 p-4 max-w-md" onSubmit={async (e) => {
      e.preventDefault(); setSalvando(true);
      try {
        await onSalvar(novo);
        setNovo(null);
        setMsg(emailEnviado ? 'Prazo salvo. O e-mail já enviado tem a data antiga: use “Reenviar e-mail” se quiser avisar.' : 'Prazo salvo.');
      } catch (err: any) { alert(err.message); }
      setSalvando(false);
    }}>
      <label className="block text-xs text-zinc-400">Novo prazo (deixe em branco para não ter prazo)
        <input type="date" className={`${campo} mt-1`} value={novo} onChange={(e) => setNovo(e.target.value)} />
      </label>
      <AtalhosPrazo valor={novo} onEscolher={setNovo} />
      <p className="text-[11px] text-zinc-600 mt-2">Os atalhos contam a partir de hoje.</p>
      <div className="flex gap-2 mt-3">
        <button className={botao} disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar prazo'}</button>
        <button type="button" className={botaoLinha} onClick={() => setNovo(null)}>Cancelar</button>
      </div>
    </form>
  );
};

/** Em quantos dias o Mac entrega as fotos tratadas (aparece na tela de obrigado do cliente). */
export const PrazoEntrega: React.FC<{ valor: number; onEscolher: (v: number) => void }> = ({ valor, onEscolher }) => (
  <div className="flex gap-1.5 mt-2" role="group" aria-label="Prazo de entrega">
    {[5, 10, 15].map((n) => (
      <button type="button" key={n} aria-pressed={valor === n} onClick={() => onEscolher(n)}
        className={`border bg-black/40 px-3 py-1.5 text-[11px] ${valor === n ? 'border-[#d4a54a] text-[#f0cf86]' : 'border-zinc-800 text-zinc-400 hover:text-white hover:border-zinc-600'}`}>
        {n} dias
      </button>
    ))}
  </div>
);
