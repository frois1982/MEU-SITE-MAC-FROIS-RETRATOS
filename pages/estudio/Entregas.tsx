// Aba Entregas: o que falta entregar, o que está no ar e o que foi encerrado. Abrindo uma, faz-se a entrega inteira.
import React, { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Search } from 'lucide-react';
import { EntregaPainel } from './EntregaPainel';
import { MenuGaleria } from './MenuGaleria';
import { api, botaoLinha, campo, linkEstavel } from './comum';
import { Cabecalho, Cartoes, Mini, simples } from './Painel';

type Situacao = 'falta' | 'aberta' | 'encerrada' | 'fim';
/** "baixou" não é uma fase: junta, entre as entregas no ar ou encerradas, as que o cliente já baixou. */
type Grupo = Situacao | 'baixou';
type Linha = {
  id: string; cliente_nome: string; titulo: string; status: string; capa: string | null; capa_foto_id: string | null;
  situacao: Situacao; pasta: string | null; fotos: number | null;
  liberada_em: string | null; expira_em: string | null; apagar_em: string | null;
  baixou_em: string | null; baixou_ultimo: string | null; baixadas: number;
};

const GRUPOS: { id: Grupo; titulo: string; rotulo: string; cor: string; soFiltro?: boolean }[] = [
  { id: 'falta', titulo: 'Falta entregar', rotulo: 'Falta entregar', cor: 'text-amber-300' },
  { id: 'aberta', titulo: 'Fotos entregues · download aberto para o cliente', rotulo: 'Fotos entregues', cor: 'text-emerald-300' },
  { id: 'baixou', titulo: 'Downloads realizados · o cliente já baixou', rotulo: 'Downloads realizados', cor: 'text-sky-300', soFiltro: true },
  { id: 'encerrada', titulo: 'Prazo de download encerrado', rotulo: 'Prazo de download encerrado', cor: 'text-white' },
  { id: 'fim', titulo: 'Fim do prazo de segurança (90 dias)', rotulo: 'Fim do prazo de segurança (90 dias)', cor: 'text-zinc-400' },
];
const pertence = (l: Linha, g: Grupo) => (g === 'baixou' ? !!l.baixou_em && (l.situacao === 'aberta' || l.situacao === 'encerrada') : l.situacao === g);

const dia = (d: string) => new Date(d).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
/** Dias corridos até a data, no calendário do computador: 0 é hoje. */
const faltam = (d: string) => Math.round((new Date(d).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 86_400_000);
const contagem = (d: string) => { const n = faltam(d); return n <= 0 ? 'termina hoje' : n === 1 ? 'termina amanhã' : `faltam ${n} dias`; };

const baixou = (l: Linha) => (l.baixou_em ? ` · cliente baixou ${l.baixadas > 0 ? `${l.baixadas} item${l.baixadas === 1 ? '' : 'ns'}` : ''} (último em ${dia(l.baixou_ultimo || l.baixou_em)})` : '');
const detalhe = (l: Linha): string => {
  if (l.situacao === 'falta') return l.pasta ? 'Pasta do Drive ligada · falta liberar o download' : 'Cliente já escolheu · falta ligar a pasta das fotos tratadas';
  if (l.situacao === 'aberta') return `Download até ${dia(l.expira_em!)} · ${contagem(l.expira_em!)}${baixou(l)}`;
  if (l.situacao === 'fim') return `Guarda terminou em ${dia(l.apagar_em!)}`;
  if (!l.liberada_em) return l.pasta ? 'Download encerrado' : 'Marcada como entregue (sem download pelo site)';
  return `Entregue em ${dia(l.liberada_em)}${l.apagar_em ? ` · arquivos guardados até ${dia(l.apagar_em)}` : ''}${baixou(l)}`;
};

/** Uma entrega aberta: do "Tratamento" até o envio ao cliente. */
const EntregaAberta: React.FC<{ id: string }> = ({ id }) => {
  const [d, setD] = useState<any>(null);
  const [msg, setMsg] = useState('');
  const carregar = useCallback(() => api('detalhe', undefined, `&id=${id}`).then((j) => { setD(j); setMsg(''); }).catch((e) => setMsg(e.message)), [id]);
  useEffect(() => { window.scrollTo(0, 0); carregar(); }, [carregar]);
  const g = d?.galeria;
  return (
    <div className="max-w-6xl mx-auto px-4 md:px-8 py-10">
      <Link to="/estudio/entregas" className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-zinc-500 hover:text-white"><ArrowLeft size={14} /> Entregas</Link>
      {!g && <p className="mt-6 text-sm text-zinc-500" role={msg ? 'alert' : undefined}>{msg || 'Carregando…'}</p>}
      {g && (
        <>
          <div className="flex flex-wrap items-end justify-between gap-4 mt-4">
            <div><h1 className="font-serif text-3xl text-white">{g.cliente_nome}</h1><p className="text-sm text-zinc-500 mt-1">{g.titulo}{d.selecionadas.length ? ` · ${d.selecionadas.length} foto${d.selecionadas.length === 1 ? ' escolhida' : 's escolhidas'}` : ''}</p></div>
            <Link to={`/estudio/${id}`} className={botaoLinha}>Ver a galeria (seleção)</Link>
          </div>
          <EntregaPainel id={id} cliente={g.cliente_nome} status={g.status} whatsappCliente={g.cliente_whatsapp} emailCliente={g.cliente_email}
            emailEstudio={d.email_estudio} linkCliente={`${location.origin}/galeria/${g.slug}${g.codigo_acesso ? `?acesso=${g.codigo_acesso}` : ''}`} onMudou={carregar} />
        </>
      )}
    </div>
  );
};

export const Entregas: React.FC = () => {
  const [parametros] = useSearchParams();
  const abrir = parametros.get('abrir');
  return abrir ? <EntregaAberta key={abrir} id={abrir} /> : <ListaDeEntregas />;
};

const ListaDeEntregas: React.FC = () => {
  const [lista, setLista] = useState<Linha[] | null>(null);
  const [msg, setMsg] = useState('');
  const [filtro, setFiltro] = useState('');
  const [busca, setBusca] = useState('');

  const carregar = useCallback(() => api('entregas')
    .then((j) => { setLista(j.entregas.map((l: Linha) => ({ ...l, capa: linkEstavel(`${l.id}:${l.capa_foto_id}`, l.capa) }))); setMsg(''); })
    .catch((e) => setMsg(e.message)), []);
  useEffect(() => {
    carregar();
    const talvez = () => { if (document.visibilityState === 'visible') carregar(); };
    const relogio = window.setInterval(talvez, 30_000);
    document.addEventListener('visibilitychange', talvez);
    return () => { window.clearInterval(relogio); document.removeEventListener('visibilitychange', talvez); };
  }, [carregar]);

  const termo = simples(busca.trim());
  const achadas = (lista ?? []).filter((l) => !termo || simples(`${l.cliente_nome} ${l.titulo}`).includes(termo));
  const grupos = GRUPOS.filter((g) => (filtro ? g.id === filtro : !g.soFiltro))
    .map((g) => ({
      ...g,
      // No ar: quem termina primeiro vem em cima. Nos outros grupos, a ordem é a das galerias mais recentes.
      linhas: achadas.filter((l) => pertence(l, g.id)).sort((a, b) => (g.id === 'aberta' ? String(a.expira_em).localeCompare(String(b.expira_em)) : 0)),
    }))
    .filter((g) => g.linhas.length);

  return (
    <div className="max-w-6xl mx-auto px-4 md:px-8 py-10">
      <Cabecalho titulo="Entregas" texto="O que falta entregar, as fotos já entregues, o que o cliente já baixou e o que já foi encerrado."
        acao={<Link to="/estudio" className={botaoLinha}>Ver galerias</Link>} />
      <Cartoes ativo={filtro} onEscolher={setFiltro} itens={GRUPOS.map((g) => ({
        id: g.id, rotulo: g.rotulo, cor: g.cor, destaque: g.id === 'falta',
        valor: lista ? lista.filter((l) => pertence(l, g.id)).length : null,
      }))} />

      <label className="relative block mt-8">
        <Search size={14} className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-500" />
        <input className={`${campo} !bg-black/70 pl-11`} placeholder="Buscar entrega por nome ou título" aria-label="Buscar entrega" value={busca} onChange={(e) => setBusca(e.target.value)} />
      </label>

      {msg && <p className="mt-4 text-sm text-red-400" role="alert">{msg}</p>}
      {lista === null && !msg && <p className="mt-4 p-6 border border-zinc-800/80 bg-black/75 text-zinc-500 text-sm">Carregando…</p>}
      {lista && !grupos.length && (
        <p className="mt-4 p-6 border border-zinc-800/80 bg-black/75 text-zinc-500 text-sm">
          {termo ? 'Nenhuma entrega com esse nome.' : filtro ? 'Nenhuma entrega nessa situação.' : 'Nada por aqui ainda. Quando um cliente terminar a escolha, ou você ligar uma pasta do Drive, a galeria aparece nesta aba.'}
        </p>
      )}

      {grupos.map((g) => (
        <section key={g.id} className="mt-8" aria-label={g.titulo}>
          <h2 className={`text-[11px] uppercase tracking-[0.3em] mb-3 ${g.cor}`}>{g.titulo} ({g.linhas.length})</h2>
          <div className="border border-zinc-800/80 divide-y divide-zinc-900 bg-black/75 backdrop-blur-md">
            {g.linhas.map((l) => (
              <Link key={l.id} to={`/estudio/entregas?abrir=${l.id}`} className="linha-viva flex flex-wrap items-center gap-x-6 gap-y-2 p-3 md:p-4">
                <div className="min-w-[220px] flex-1 flex items-center gap-4">
                  <Mini src={l.capa} nome={l.cliente_nome} />
                  <div className="min-w-0">
                    <p className="text-white truncate">{l.cliente_nome}</p>
                    <p className="text-xs text-zinc-500 truncate">{l.titulo}{l.status === 'arquivada' ? ' · arquivada' : ''}</p>
                    {l.pasta && <p className="text-[10px] text-zinc-600 mt-1 truncate">pasta: {l.pasta}{l.fotos !== null && ` · ${l.fotos} foto${l.fotos === 1 ? '' : 's'}`}</p>}
                  </div>
                </div>
                <span className={`text-xs ${l.situacao === 'aberta' && faltam(l.expira_em!) <= 2 ? 'text-amber-300' : 'text-zinc-400'}`}>{detalhe(l)}</span>
                <MenuGaleria id={l.id} nome={l.cliente_nome} status={l.status} aoMudar={carregar} />
              </Link>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
};
