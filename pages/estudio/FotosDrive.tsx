// Atalhos com as pastas do cliente no Drive: montar a galeria a partir da "Escolha" e separar as escolhidas no "Tratamento".
import React, { useRef, useState } from 'react';
import { CloudDownload, FolderInput, RefreshCw, FolderOpen, Loader2 } from 'lucide-react';
import { api, botao, botaoLinha, campo } from './comum';
import { Acao } from './Acao';

type Pasta = { id: string; nome: string };

const lista = (nomes: string[]) => nomes.slice(0, 8).join(', ') + (nomes.length > 8 ? ` e mais ${nomes.length - 8}` : '');
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/** Estado comum aos dois botões: andamento, avisos e, quando o nome não bate, a escolha da pasta. */
const usarDrive = (id: string) => {
  const [andamento, setAndamento] = useState('');
  const [msg, setMsg] = useState<{ texto: string; avisos: string[]; erro?: boolean } | null>(null);
  const [pastas, setPastas] = useState<Pasta[] | null>(null);
  const ocupado = useRef(false); // dois toques seguidos não rodam duas vezes
  const rodar = async (fn: () => Promise<void>) => {
    if (ocupado.current) return;
    ocupado.current = true;
    setMsg(null); setPastas(null);
    try { await fn(); }
    catch (e: any) { setMsg({ texto: e.message, avisos: [], erro: true }); }
    finally { ocupado.current = false; setAndamento(''); }
  };
  const criarPasta = async () => {
    setAndamento('Criando a pasta no Drive…');
    const r = await api('entrega_criar_pasta', { id });
    setMsg({ texto: `Pasta pronta no seu Drive: ${r.pastas.find((p: Pasta) => p.id === r.escolhida)?.nome ?? ''}. Coloque as fotos do ensaio na subpasta “Escolha”.`, avisos: [] });
  };
  return { andamento, setAndamento, msg, setMsg, pastas, setPastas, rodar, criarPasta };
};

const Avisos: React.FC<{ drive: ReturnType<typeof usarDrive>; onPasta: (pastaId: string) => void }> = ({ drive, onPasta }) => {
  const [pasta, setPasta] = useState('');
  return (
    <>
      {drive.andamento && <p className="mt-3 text-sm text-white flex items-center gap-2" role="status"><Loader2 size={14} className="animate-spin text-[#d4a54a] shrink-0" /> {drive.andamento}</p>}
      {drive.msg && (
        <div className="mt-3 text-sm" role="status">
          <p className={drive.msg.erro ? 'text-red-400' : 'text-[#f0cf86]'}>{drive.msg.texto}</p>
          {drive.msg.avisos.map((a) => <p key={a} className="mt-1 text-xs text-amber-300 break-words">{a}</p>)}
        </div>
      )}
      {drive.pastas && (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <p className="w-full text-xs text-amber-300">Não deu para saber qual é a pasta deste cliente no Drive. Escolha abaixo.</p>
          <select className={`${campo} !max-w-sm`} value={pasta} onChange={(e) => setPasta(e.target.value)} aria-label="Pasta do cliente no Drive">
            <option value="">Escolha a pasta…</option>
            {drive.pastas.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
          </select>
          <Acao classe={botao} disabled={!pasta} ocupado={!!drive.andamento} fazendo="Trabalhando…" onClick={() => onPasta(pasta)}>Usar esta pasta</Acao>
          <Acao classe={botaoLinha} icone={<FolderOpen size={13} />} ocupado={!!drive.andamento} fazendo="Criando a pasta…" onClick={() => drive.rodar(drive.criarPasta)}>Criar a pasta deste cliente</Acao>
          <button className={botaoLinha} onClick={() => drive.setPastas(null)}>Cancelar</button>
        </div>
      )}
    </>
  );
};

/** Monta a galeria de seleção a partir da "Escolha", sem enviar nada do computador. */
export const PuxarDaEscolha: React.FC<{ id: string; onFim: () => void }> = ({ id, onFim }) => {
  const drive = usarDrive(id);
  const puxar = (pastaId?: string) => drive.rodar(async () => {
    drive.setAndamento('Lendo a pasta “Escolha” no Drive…');
    let pasta = pastaId ?? '', total = 0, antes = Infinity;
    try {
      for (;;) {
        const r = await api('drive_importar', { id, pasta_id: pasta });
        if (r.escolher) return drive.setPastas(r.escolher);
        pasta = r.pasta_id;
        total += r.importadas;
        if (!r.faltam) {
          const avisos: string[] = [];
          if (r.repetidas.length) avisos.push(`Há arquivos com o mesmo nome na “Escolha”; só um de cada entrou: ${lista(r.repetidas)}.`);
          if (r.recusadas.length) avisos.push(`Ficaram de fora pelo nome do arquivo: ${lista(r.recusadas)}.`);
          const texto = total ? `${plural(total, 'foto entrou', 'fotos entraram')} na galeria, da pasta ${r.pasta_nome}.`
            : r.naEscolha ? `Nenhuma foto nova: as ${r.naEscolha} da “Escolha” de ${r.pasta_nome} já estão na galeria.`
              : `Não achei fotos .jpg na “Escolha” de ${r.pasta_nome}. Espere o Drive terminar de enviar e toque de novo.`;
          return drive.setMsg({ texto, avisos });
        }
        if (r.faltam >= antes) throw new Error('A importação não avançou. Toque de novo em instantes.');
        antes = r.faltam;
        drive.setAndamento(`Trazendo as fotos: ${total} de ${total + r.faltam}. Deixe esta página aberta.`);
      }
    } finally { if (total) onFim(); }
  });
  return (
    <div className="mb-3 border border-[#d4a54a]/40 p-5">
      <p className="text-xs text-zinc-400 leading-relaxed">
        Já colocou o ensaio na subpasta “Escolha” do cliente no Drive? Um toque monta a galeria com cópias leves. Os originais ficam no Drive e não são alterados. Para trazer fotos novas, é só tocar de novo.
      </p>
      <Acao classe={`${botao} mt-3`} icone={<CloudDownload size={14} />} ocupado={!!drive.andamento} fazendo="Puxando as fotos…" onClick={() => puxar()}>Puxar fotos da Escolha</Acao>
      <Avisos drive={drive} onPasta={puxar} />
    </div>
  );
};

/** Refaz as prévias das fotos que já estão na galeria, a partir dos originais da "Escolha" (as escolhas e o link do cliente não mudam). */
export const RefazerPrevias: React.FC<{ id: string; onFim: () => void }> = ({ id, onFim }) => {
  const drive = usarDrive(id);
  const refazer = (pastaId?: string) => drive.rodar(async () => {
    drive.setAndamento('Lendo a pasta “Escolha” no Drive…');
    let pasta = pastaId ?? '', desde = 0, feitas = 0, antes = -1;
    const sem: string[] = [], repetidas: string[] = [];
    try {
      for (;;) {
        const r = await api('drive_refazer', { id, pasta_id: pasta, desde });
        if (r.escolher) return drive.setPastas(r.escolher);
        pasta = r.pasta_id; feitas += r.refeitas; sem.push(...r.naoAchadas); repetidas.push(...r.repetidas);
        if (r.proximo === null) {
          const avisos: string[] = [];
          if (sem.length) avisos.push(`Não achei na “Escolha” (${sem.length}); ficaram como estavam: ${lista(sem)}.`);
          if (repetidas.length) avisos.push(`Há mais de um arquivo com este nome na “Escolha”; ficaram como estavam: ${lista(repetidas)}.`);
          return drive.setMsg({ texto: `${plural(feitas, 'prévia refeita', 'prévias refeitas')} de ${r.total}, da pasta ${r.pasta_nome}. O link do cliente é o mesmo.`, avisos });
        }
        if (r.proximo <= antes) throw new Error('A atualização não avançou. Toque de novo em instantes.');
        antes = desde; desde = r.proximo;
        drive.setAndamento(`Refazendo as prévias: ${desde} de ${r.total}. Deixe esta página aberta.`);
      }
    } finally { if (feitas) onFim(); }
  });
  return (
    <div className="mb-3 border border-zinc-700 p-5">
      <p className="text-xs text-zinc-400 leading-relaxed">
        Já puxou as fotos e quer trocá-las pelas versões mais novas, como as sem marca d’água? Um toque refaz as prévias a partir da “Escolha” do Drive. As escolhas do cliente, a capa e o link continuam iguais.
      </p>
      <Acao classe={`${botaoLinha} mt-3`} icone={<RefreshCw size={14} />} ocupado={!!drive.andamento} fazendo="Refazendo as prévias…" onClick={() => refazer()}>Refazer prévias sem marca</Acao>
      <Avisos drive={drive} onPasta={refazer} />
    </div>
  );
};

/** Copia os originais das fotos escolhidas da "Escolha" para o "Tratamento". */
export const SepararEscolhidas: React.FC<{ id: string; quantas: number }> = ({ id, quantas }) => {
  const drive = usarDrive(id);
  const separar = (pastaId?: string) => drive.rodar(async () => {
    drive.setAndamento('Separando as escolhidas no Drive…');
    let pasta = pastaId ?? '', copiadas = 0, primeiraJaEstavam = -1, naEntrega = -1;
    for (;;) {
      const r = await api('drive_separar', { id, pasta_id: pasta });
      if (r.escolher) return drive.setPastas(r.escolher);
      pasta = r.pasta_id;
      const s = r.separacao;
      if (primeiraJaEstavam < 0) primeiraJaEstavam = s.jaEstavam;
      if (naEntrega < 0) naEntrega = s.jaNaEntrega ?? 0;
      copiadas += s.copiadas;
      if (!s.restam) {
        const avisos: string[] = [];
        if (s.naoAchadas.length) avisos.push(`Não achei na “Escolha” (${s.naoAchadas.length}): ${lista(s.naoAchadas)}.`);
        if (s.repetidas.length) avisos.push(`Há mais de um arquivo com este nome na “Escolha”, então não copiei (${s.repetidas.length}): ${lista(s.repetidas)}.`);
        const noTratamento = r.escolhidas - s.naoAchadas.length - s.repetidas.length - naEntrega;
        if (naEntrega) avisos.unshift(`${plural(naEntrega, 'já está', 'já estão')} na “Entrega” e não ${naEntrega === 1 ? 'voltou' : 'voltaram'} para o “Tratamento”.`);
        const texto = `${noTratamento} de ${plural(r.escolhidas, 'escolhida', 'escolhidas')} no “Tratamento”: ${plural(copiadas, 'copiada agora', 'copiadas agora')}`
          + `${primeiraJaEstavam ? `, ${primeiraJaEstavam} já ${primeiraJaEstavam === 1 ? 'estava' : 'estavam'} lá` : ''}.`;
        return drive.setMsg({ texto, avisos });
      }
      if (!s.copiadas) throw new Error('A separação não avançou. Toque de novo em instantes.');
      drive.setAndamento(`Separando: ${copiadas} copiadas, faltam ${s.restam}. Deixe esta página aberta.`);
    }
  });
  return (
    <section className="mt-3 border border-emerald-700/60 bg-black/60 p-5" aria-label="Separar as escolhidas no Drive">
      <p className="text-xs text-zinc-400 leading-relaxed max-w-xl">
        Copia os originais das fotos escolhidas da “Escolha” para o “Tratamento”, na pasta do cliente. A “Escolha” continua completa e o que já estiver no “Tratamento” não é sobrescrito.
      </p>
      <Acao classe={`${botao} mt-3`} icone={<FolderInput size={14} />} ocupado={!!drive.andamento} fazendo="Separando as escolhidas…" onClick={() => separar()}>Separar as escolhidas no Drive ({quantas})</Acao>
      <Avisos drive={drive} onPasta={separar} />
    </section>
  );
};
