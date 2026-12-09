// Cadastro de clientes do estúdio: com ou sem galeria.
import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Images, Mail, MessageCircle, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { api, botao, botaoLinha, campo, linkEstavel, linkWhats } from './comum';
import { Cabecalho, Cartoes, Mini, simples } from './Painel';
import { Acao } from './Acao';

const VAZIO = { id: '', nome: '', whatsapp: '', email: '', empresa: '', cidade: '', observacoes: '' };

export const Clientes: React.FC = () => {
  const [dados, setDados] = useState<{ clientes: any[]; semCadastro: number } | null>(null);
  const [form, setForm] = useState<typeof VAZIO | null>(null);
  const [busca, setBusca] = useState('');
  const [msg, setMsg] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [filtro, setFiltro] = useState('');
  const [ordem, setOrdem] = useState<'nome' | 'recentes'>('nome');
  const carregar = useCallback(() => api('clientes').then((j) => setDados({
    ...j,
    clientes: j.clientes.map((c: any) => ({ ...c, galerias: c.galerias.map((g: any) => ({ ...g, capa: linkEstavel(`${g.id}:${g.capa_foto_id}`, g.capa) })) })),
  })).catch((e) => setMsg(e.message)), []);
  useEffect(() => { carregar(); }, [carregar]);

  const abrir = (c?: any) => {
    setMsg('');
    setForm(c ? Object.fromEntries(Object.keys(VAZIO).map((k) => [k, c[k] ?? ''])) as typeof VAZIO : { ...VAZIO });
    window.scrollTo({ top: 0 });
  };
  const salvar = async (e: React.FormEvent) => {
    e.preventDefault(); setMsg(''); setSalvando(true);
    try { await api('cliente_salvar', { ...form }); setForm(null); await carregar(); }
    catch (err: any) { setMsg(err.message); }
    setSalvando(false);
  };
  const apagar = async (c: any) => {
    if (!confirm(`Apagar o cadastro de ${c.nome}? Não dá para desfazer. As galerias dele continuam existindo.`)) return;
    try { await api('cliente_apagar', { id: c.id }); await carregar(); } catch (e: any) { alert(e.message); }
  };
  const entrada = (nome: keyof typeof VAZIO, rotulo: string, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="text-xs text-zinc-400">{rotulo}
      <input {...extra} className={`${campo} mt-1`} value={form![nome]} onChange={(e) => setForm({ ...form!, [nome]: e.target.value })} />
    </label>
  );

  const termo = simples(busca.trim());
  const numeros = busca.replace(/\D/g, '');
  const mesAtras = new Date(Date.now() - 30 * 86400_000).toISOString();
  const grupos: Record<string, (c: any) => boolean> = {
    todos: () => true,
    com: (c) => c.galerias.length > 0,
    sem: (c) => c.galerias.length === 0,
    novos: (c) => String(c.criado_em) >= mesAtras,
  };
  const contar = (g: string) => (dados ? dados.clientes.filter(grupos[g]).length : null);
  const lista = (dados?.clientes ?? []).filter((c) => (!filtro || grupos[filtro](c)) && (!termo
    || simples([c.nome, c.email, c.empresa, c.cidade].filter(Boolean).join(' ')).includes(termo)
    || (numeros.length >= 4 && String(c.whatsapp || '').replace(/\D/g, '').includes(numeros))))
    .sort((a, b) => (ordem === 'nome' ? a.nome.localeCompare(b.nome, 'pt-BR') : String(b.criado_em).localeCompare(String(a.criado_em))));

  return (
    <div className="max-w-6xl mx-auto px-4 md:px-8 py-10">
      <Cabecalho titulo="Clientes" texto="Guarde os contatos, mesmo antes de existir uma galeria."
        acao={<button className={botao} onClick={() => (form ? setForm(null) : abrir())}>{form ? <X size={14} /> : <Plus size={14} />} {form ? 'Fechar' : 'Cadastrar cliente'}</button>} />
      <Cartoes ativo={filtro} onEscolher={setFiltro} itens={[
        { id: 'todos', rotulo: 'No cadastro', valor: contar('todos'), cor: 'text-[#f0cf86]' },
        { id: 'com', rotulo: 'Com galeria', valor: contar('com'), cor: 'text-sky-300' },
        { id: 'sem', rotulo: 'Sem galeria', valor: contar('sem'), cor: 'text-amber-300' },
        { id: 'novos', rotulo: 'Novos em 30 dias', valor: contar('novos'), cor: 'text-white' },
      ]} />

      {form && (
        <form onSubmit={salvar} className="mt-8 border border-zinc-800 bg-black/80 p-6 grid md:grid-cols-2 gap-4">
          <p className="md:col-span-2 text-white">{form.id ? 'Editar cliente' : 'Novo cliente'}</p>
          {entrada('nome', 'Nome completo *', { required: true, autoFocus: true })}
          {entrada('whatsapp', 'WhatsApp', { placeholder: '48 99999-9999', inputMode: 'tel' })}
          {entrada('email', 'E-mail', { type: 'email' })}
          {entrada('empresa', 'Empresa ou profissão')}
          {entrada('cidade', 'Cidade')}
          {form.id && <p className="md:col-span-2 text-[11px] text-zinc-500">Ao salvar, o nome, o e-mail e o WhatsApp também mudam nas galerias deste cliente. O link já enviado continua o mesmo.</p>}
          <label className="text-xs text-zinc-400 md:col-span-2">Anotações
            <textarea rows={4} className={`${campo} mt-1`} placeholder="O que combinaram, preferências, datas importantes…" value={form.observacoes} onChange={(e) => setForm({ ...form, observacoes: e.target.value })} />
          </label>
          <div className="md:col-span-2 flex flex-wrap items-center gap-4"><button className={botao} disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar cliente'}</button>{msg && <span className="text-sm text-red-400">{msg}</span>}</div>
        </form>
      )}

      {!!dados?.semCadastro && (
        <div className="mt-8 border border-[#d4a54a]/40 bg-black/75 p-4 flex flex-wrap items-center gap-4">
          <p className="text-sm text-zinc-300 flex-1 min-w-[220px]">{dados.semCadastro === 1 ? '1 galeria ainda não está ligada' : `${dados.semCadastro} galerias ainda não estão ligadas`} a um cliente do cadastro.</p>
          <Acao classe={botaoLinha} fazendo="Cadastrando…" onClick={async () => { try { await api('cliente_importar', {}); await carregar(); } catch (e: any) { alert(e.message); } }}>Cadastrar a partir das galerias</Acao>
        </div>
      )}

      <div className="mt-8 flex flex-wrap gap-3">
        <label className="relative flex-1 min-w-[220px]">
          <Search size={14} className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-500" />
          <input className={`${campo} !bg-black/70 pl-11`} placeholder="Buscar por nome, telefone, e-mail, empresa ou cidade" aria-label="Buscar cliente" value={busca} onChange={(e) => setBusca(e.target.value)} />
        </label>
        <select className={`${campo} !bg-black/70 !w-auto`} aria-label="Ordenar clientes" value={ordem} onChange={(e) => setOrdem(e.target.value as typeof ordem)}>
          <option value="nome">Nome (A–Z)</option>
          <option value="recentes">Mais recentes primeiro</option>
        </select>
      </div>

      <div className="mt-4 border border-zinc-800/80 divide-y divide-zinc-900 bg-black/75 backdrop-blur-md">
        {dados === null && <p className="p-6 text-zinc-500 text-sm">{msg || 'Carregando…'}</p>}
        {dados && !lista.length && <p className="p-6 text-zinc-500 text-sm">{busca || filtro ? 'Nenhum cliente encontrado.' : 'Nenhum cliente ainda. Clique em “Cadastrar cliente”.'}</p>}
        {lista.map((c) => (
          <div key={c.id} className="linha-viva p-4 md:p-5 flex flex-wrap items-start gap-x-4 gap-y-3">
            <Mini redonda nome={c.nome} src={c.galerias.find((g: any) => g.capa)?.capa} />
            <div className="flex-1 min-w-[200px]">
              <p className="text-white">{c.nome}</p>
              <p className="text-xs text-zinc-500 mt-1">{[c.whatsapp, c.email, c.empresa, c.cidade].filter(Boolean).join(' · ') || 'Sem contato cadastrado'}</p>
              {c.observacoes && <p className="text-xs text-zinc-400 mt-2 whitespace-pre-line">{c.observacoes}</p>}
              {c.galerias.length > 0 && (
                <p className="mt-2 flex flex-wrap gap-2">
                  {c.galerias.map((g: any) => <Link key={g.id} to={`/estudio/${g.id}`} className="inline-flex items-center gap-1 border border-zinc-800 px-2 py-1 text-[11px] text-zinc-300 hover:border-[#d4a54a]"><Images size={11} /> {g.titulo}</Link>)}
                </p>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <Link className={botaoLinha} to={`/estudio?cliente=${c.id}`}><Plus size={13} /> Galeria</Link>
              {c.whatsapp && <a className={botaoLinha} href={linkWhats(c.whatsapp)} target="_blank" rel="noopener noreferrer" aria-label={`WhatsApp de ${c.nome}`}><MessageCircle size={13} /></a>}
              {c.email && <a className={botaoLinha} href={`mailto:${c.email}`} aria-label={`E-mail para ${c.nome}`}><Mail size={13} /></a>}
              <button className={botaoLinha} onClick={() => abrir(c)} aria-label={`Editar ${c.nome}`}><Pencil size={13} /></button>
              <button className={botaoLinha} onClick={() => apagar(c)} aria-label={`Apagar ${c.nome}`}><Trash2 size={13} /></button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
