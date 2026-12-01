// Três pontinhos de uma galeria nas listas (Galerias e Entregas): arquivar (lixeira) e apagar de vez.
// Apagar de vez usa a mesma rota do botão dentro da galeria, que fecha a pasta no Drive e cancela cobranças em aberto.
import React, { useEffect, useRef, useState } from 'react';
import { Archive, MoreVertical, Trash2, Undo2 } from 'lucide-react';
import { api, botaoLinha, campo } from './comum';

export const MenuGaleria: React.FC<{ id: string; nome: string; status: string; aoMudar: () => void }> = ({ id, nome, status, aoMudar }) => {
  const [aberto, setAberto] = useState(false);
  const [apagando, setApagando] = useState(false);
  const [texto, setTexto] = useState('');
  const [msg, setMsg] = useState('');
  const [indo, setIndo] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!aberto) return;
    const fora = (e: MouseEvent) => { if (!caixa.current?.contains(e.target as Node)) setAberto(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setAberto(false); };
    document.addEventListener('mousedown', fora); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', fora); document.removeEventListener('keydown', esc); };
  }, [aberto]);

  // A linha inteira é um link: o menu não pode abrir a galeria.
  // Dentro da janela de confirmação o clique segue normal (senão o botão de enviar não funcionaria).
  const parar = (e: React.SyntheticEvent) => {
    e.stopPropagation();
    if (!(e.target as HTMLElement).closest('[data-dialogo]')) e.preventDefault();
  };
  // Uma galeria já entregue perderia o estado se fosse arquivada e desarquivada: nela, só "apagar de vez".
  const podeArquivar = status !== 'entregue';

  const arquivar = async () => {
    setAberto(false);
    try { await api('atualizar', { id, status: status === 'arquivada' ? 'enviada' : 'arquivada' }); aoMudar(); } catch (e: any) { alert(e.message); }
  };
  const apagar = async (e: React.FormEvent) => {
    e.preventDefault(); setIndo(true); setMsg('');
    try { await api('apagar_galeria', { id, confirmacao: texto.trim().toUpperCase() }); setApagando(false); aoMudar(); }
    catch (err: any) { setMsg(err.message); setIndo(false); }
  };

  return (
    <div ref={caixa} className="relative ml-auto" onClick={parar} onMouseDown={(e) => e.stopPropagation()}>
      <button type="button" aria-label={`Mais opções de ${nome}`} aria-haspopup="menu" aria-expanded={aberto}
        onClick={(e) => { parar(e); setAberto((v) => !v); }}
        className="w-9 h-9 grid place-items-center text-zinc-500 hover:text-white border border-transparent hover:border-zinc-700">
        <MoreVertical size={16} />
      </button>
      {aberto && (
        <div role="menu" className="absolute right-0 top-10 z-30 w-60 border border-zinc-700 bg-black shadow-2xl">
          {podeArquivar && (
            <button role="menuitem" onClick={arquivar} className="w-full flex items-center gap-3 px-4 py-3 text-left text-xs text-zinc-200 hover:bg-zinc-900">
              {status === 'arquivada' ? <Undo2 size={14} /> : <Archive size={14} />}
              {status === 'arquivada' ? 'Tirar da lixeira (desarquivar)' : 'Mandar para a lixeira (arquivar)'}
            </button>
          )}
          <button role="menuitem" onClick={() => { setAberto(false); setApagando(true); setTexto(''); setMsg(''); setIndo(false); }}
            className="w-full flex items-center gap-3 px-4 py-3 text-left text-xs text-red-400 hover:bg-zinc-900">
            <Trash2 size={14} /> Apagar de vez…
          </button>
        </div>
      )}
      {apagando && (
        <div data-dialogo className="fixed inset-0 z-50 grid place-items-center bg-black/80 px-4" role="dialog" aria-modal="true" aria-label="Apagar galeria">
          <form onSubmit={apagar} className="w-full max-w-md border border-red-900 bg-black p-6 text-left">
            <p className="text-white text-sm">Apagar a galeria de {nome} de vez?</p>
            <p className="text-xs text-zinc-400 mt-2 leading-relaxed">Somem as fotos enviadas, a escolha do cliente, os pedidos e o acesso do cliente. Não dá para desfazer. O cadastro do cliente continua. Para só tirar da lista, use “Mandar para a lixeira”.</p>
            <label className="block text-xs text-zinc-400 mt-4">Digite APAGAR para confirmar
              <input autoFocus className={`${campo} mt-1 block`} value={texto} onChange={(e) => setTexto(e.target.value)} />
            </label>
            <div className="flex flex-wrap items-center gap-3 mt-4">
              <button className={`${botaoLinha} !border-red-700 !text-red-300`} disabled={indo || texto.trim().toUpperCase() !== 'APAGAR'}>{indo ? 'Apagando…' : 'Apagar de vez'}</button>
              <button type="button" className={botaoLinha} onClick={() => setApagando(false)}>Cancelar</button>
            </div>
            {msg && <p className="text-sm text-red-400 mt-3" role="alert">{msg}</p>}
          </form>
        </div>
      )}
    </div>
  );
};
