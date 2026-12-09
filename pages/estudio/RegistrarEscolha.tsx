// Para quando o cliente já escolheu por fora (WhatsApp, outra plataforma): marcar aqui e seguir para a entrega.
import React, { useMemo, useState } from 'react';
import { Check, ChevronDown, ChevronUp } from 'lucide-react';
import { acharPorCodigos, numero } from '../../lib/codigos';
import { api, botao, botaoLinha, campo } from './comum';
import { Acao } from './Acao';

type Foto = { id: string; arquivo: string; mini: string };

export const RegistrarEscolha: React.FC<{
  id: string; fotos: Foto[]; selecionadas: string[]; contratadas: number; onFim: () => unknown;
}> = ({ id, fotos, selecionadas, contratadas, onFim }) => {
  const [aberto, setAberto] = useState(false);
  const [marcadas, setMarcadas] = useState<Set<string>>(new Set());
  const [texto, setTexto] = useState('');
  const [resultado, setResultado] = useState<ReturnType<typeof acharPorCodigos> | null>(null);
  const [verFotos, setVerFotos] = useState(false);
  const [soMarcadas, setSoMarcadas] = useState(false);
  const [msg, setMsg] = useState('');
  const [indo, setIndo] = useState(false);
  const extras = Math.max(0, marcadas.size - contratadas);
  const visiveis = useMemo(() => (soMarcadas ? fotos.filter((f) => marcadas.has(f.id)) : fotos), [fotos, marcadas, soMarcadas]);

  const abrir = () => {
    // Começa com o que o cliente já tinha marcado na galeria, se houver.
    if (!aberto) setMarcadas(new Set(selecionadas));
    setAberto(!aberto); setMsg('');
  };
  const procurar = () => {
    const r = acharPorCodigos(texto, fotos);
    setResultado(r);
    setMarcadas((m) => new Set([...m, ...r.ids]));
    if (r.duvidas.length) setVerFotos(true);
  };
  const alternar = (fotoId: string) => setMarcadas((m) => { const n = new Set(m); if (!n.delete(fotoId)) n.add(fotoId); return n; });

  const confirmar = async (semMarcar: boolean) => {
    const pergunta = semMarcar
      ? 'Ir para a entrega sem marcar fotos? O cliente não poderá mais escolher nesta galeria e nenhum e-mail será enviado.'
      : `Fechar a escolha com ${marcadas.size} foto${marcadas.size === 1 ? '' : 's'}? O cliente não poderá mais alterar e nenhum e-mail será enviado.${extras ? ` São ${extras} acima do pacote: o painel não gera cobrança.` : ''}`;
    if (!confirm(pergunta)) return;
    setIndo(true); setMsg('');
    try {
      await api('registrar_escolha', { id, fotos: semMarcar ? [] : [...marcadas], sem_marcar: semMarcar });
      await onFim();
    } catch (e: any) { setMsg(e.message); setIndo(false); }
  };

  return (
    <section className="mt-4 border border-emerald-900/70 bg-black/60" aria-label="O cliente já escolheu">
      <button type="button" className="w-full flex items-center gap-4 px-4 md:px-5 py-4 text-left hover:bg-emerald-950/30" onClick={abrir} aria-expanded={aberto}>
        <Check size={18} className="text-emerald-400 shrink-0" />
        <span className="flex-1">
          <span className="block text-sm text-white">O cliente já escolheu?</span>
          <span className="block text-xs text-zinc-500 mt-1">Registre a escolha aqui e vá direto para a entrega, sem e-mail para o cliente.</span>
        </span>
        {aberto ? <ChevronUp size={16} className="text-emerald-300" /> : <ChevronDown size={16} className="text-emerald-300" />}
      </button>
      {aberto && (
        <div className="px-4 md:px-5 pb-5">
          <label className="block text-xs text-zinc-400">Cole os códigos que o cliente mandou (números ou nomes dos arquivos)
            <textarea rows={4} className={`${campo} mt-1 font-mono`} placeholder="1023, 1027, 1031 1044" value={texto} onChange={(e) => { setTexto(e.target.value); setResultado(null); }} />
          </label>
          <div className="mt-3 flex flex-wrap gap-3">
            <button type="button" className={botaoLinha} disabled={!texto.trim()} onClick={procurar}>Marcar pelos códigos</button>
            <button type="button" className={botaoLinha} onClick={() => setVerFotos((v) => !v)}>{verFotos ? 'Esconder as fotos' : 'Marcar clicando nas fotos'}</button>
          </div>
          {resultado && (
            <div className="mt-3 text-xs space-y-1" role="status">
              <p className="text-emerald-300">{resultado.ids.length} foto{resultado.ids.length === 1 ? ' encontrada' : 's encontradas'} pelos códigos.</p>
              {resultado.naoAchados.length > 0 && <p className="text-amber-300">Não encontrei: {resultado.naoAchados.join(', ')}</p>}
              {resultado.duvidas.map((d) => <p key={d.codigo} className="text-amber-300">“{d.codigo}” serve para mais de uma foto ({d.arquivos.join(', ')}): marque a certa clicando nela.</p>)}
            </div>
          )}
          {verFotos && (
            <div className="mt-4">
              <label className="inline-flex items-center gap-2 text-xs text-zinc-400"><input type="checkbox" checked={soMarcadas} onChange={(e) => setSoMarcadas(e.target.checked)} /> Mostrar só as marcadas</label>
              <div className="mt-2 grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2 max-h-[60vh] overflow-y-auto pr-1">
                {visiveis.map((f) => {
                  const sel = marcadas.has(f.id);
                  return (
                    <button key={f.id} type="button" aria-pressed={sel} aria-label={f.arquivo} title={f.arquivo} onClick={() => alternar(f.id)}
                      className={`relative block outline outline-offset-[-2px] ${sel ? 'outline-2 outline-emerald-500' : 'outline-1 outline-zinc-800'}`}>
                      <img src={f.mini} alt="" loading="lazy" decoding="async" className="w-full aspect-[2/3] object-cover bg-zinc-900" />
                      <span className="absolute inset-x-0 bottom-0 bg-black/70 text-xs text-white font-mono px-1.5 py-1 truncate">{numero(f.arquivo) ?? f.arquivo}</span>
                      {sel && <span className="absolute top-1 right-1 grid place-items-center w-5 h-5 rounded-full bg-emerald-500 text-black"><Check size={12} strokeWidth={3} /></span>}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-zinc-900 pt-4">
            <p className="w-full text-sm text-white" role="status">{marcadas.size} marcada{marcadas.size === 1 ? '' : 's'} · pacote de {contratadas}{extras > 0 && <span className="text-amber-300"> · {extras} extra{extras > 1 ? 's' : ''} (combine o pagamento por fora)</span>}</p>
            <Acao classe={botao} disabled={!marcadas.size} ocupado={indo} fazendo="Registrando a escolha…" onClick={() => confirmar(false)}>Confirmar escolha e ir para a entrega</Acao>
            {marcadas.size > 0 && <button type="button" className={botaoLinha} onClick={() => { setMarcadas(new Set()); setResultado(null); }}>Desmarcar tudo</button>}
            {!marcadas.size && <Acao classe={botaoLinha} ocupado={indo} fazendo="Indo para a entrega…" onClick={() => confirmar(true)}>Ir para a entrega sem marcar fotos</Acao>}
            {msg && <p className="w-full text-sm text-red-400" role="alert">{msg}</p>}
          </div>
        </div>
      )}
    </section>
  );
};
