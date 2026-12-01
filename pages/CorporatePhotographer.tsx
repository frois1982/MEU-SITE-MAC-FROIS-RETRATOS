import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Check, ChevronDown } from 'lucide-react';
import page from '../data/fotografo-corporativo.json';

const CLOUD = 'https://res.cloudinary.com/dlahvdclb/image/upload/q_auto,f_auto,w_900/';
const GALLERY = [
  { id: 'CORP_Empresario.jpg_15_HOME_m6bzke', alt: 'Retrato de empresário de terno azul, fotografia corporativa em Florianópolis' },
  { id: 'ART_Conceito.jpg_3_HOME_awekl7', alt: 'Retrato de empresária de camisa branca, posicionamento de imagem profissional' },
  { id: '1000380124.jpg_dmperd', alt: 'Retrato de autoridade para profissional liberal, Mac Frois' },
  { id: '12-iluminacao-e-imagem-profissional', alt: 'Retrato de executiva sorrindo com iluminação profissional de estúdio' },
  { id: 'CORP_Executivo_01', alt: 'Retrato executivo de terno cinza, fotografia corporativa em Florianópolis' },
  { id: 'ART_Conceito.jpg_HOME_mnu0wx', alt: 'Retrato autoral de executivo com luz dramática, Mac Frois' },
];

const PUBLICO = [
  ['Advogados e médicos', 'Imagem que transmite confiança e competência antes da primeira consulta.'],
  ['Empresários e executivos', 'Retratos para site, apresentações, imprensa e perfil institucional.'],
  ['Mentores, consultores e coaches', 'Fotos que sustentam um posicionamento premium e atraem os clientes certos.'],
  ['Profissionais liberais', 'Presença profissional consistente no LinkedIn, no Google e nas redes sociais.'],
];

const PASSOS = [
  ['Conversa inicial', 'Entendo sua atuação, seu público e o que a imagem precisa comunicar.'],
  ['Direção e figurino', 'Você recebe orientações de figurino e de estratégia antes da sessão.'],
  ['Sessão dirigida', 'De 1 a 3 horas, com direção de pose, no estúdio ou no seu local de trabalho.'],
  ['Entrega tratada', 'Fotos em alta resolução e em versão para web, em galeria digital.'],
];

const DEPOIMENTOS = [
  { nome: 'Maria Graziella de Oliveira', link: 'https://maps.app.goo.gl/jthfi8d9xDnmPBxD6', texto: 'Eu sou arquiteta e tenho o olhar apurado para a arte. Quando conheci o trabalho do Mac, no mesmo instante já me impressionei com seus retratos, no aspecto da luz e da emoção transmitida em cada registro. Foi então que fizemos o nosso ensaio, e ficou lindo e profundamente emocional para mim.' },
  { nome: 'Kadu Molina', link: 'https://maps.app.goo.gl/7e5X3amFFK62t5sH8', texto: 'Sensacional! O Mac tem um trabalho diferenciado! O resultado foi além das minhas expectativas. Baita profissional, sabe conduzir com tranquilidade o ensaio, tornando o trabalho e o resultado muito positivo. Recomendo!' },
  { nome: 'Marseau Franco', link: 'https://maps.app.goo.gl/x7Pubp5BUN1BGY5t9', texto: 'O Mac é um profissional diferenciado. Desde as primeiras conversas até a finalização do trabalho, fica nítido o quanto ele se dedica ao processo e ao cliente. Recomendo fortemente!' },
  { nome: 'Vanessa Goulart', link: 'https://maps.app.goo.gl/pVn5cCj8wqriMmAb6', texto: 'Profissional incrível, com um olhar diferenciado, sensível e certeiro.' },
];
const WHATSAPP = 'https://wa.me/5548996231894?text=' +
  encodeURIComponent('Olá Mac, vi a página de fotógrafo corporativo em Florianópolis e gostaria de saber mais sobre a sessão.');
const waPacote = (nome: string) => 'https://wa.me/5548996231894?text=' +
  encodeURIComponent(`Olá Mac, vi a página de fotógrafo corporativo em Florianópolis e gostaria de saber mais sobre o pacote ${nome}.`);

export const CorporatePhotographer: React.FC = () => {
  useEffect(() => {
    document.title = page.title;
    const meta = document.querySelector('meta[name="description"]');
    if (meta) meta.setAttribute('content', page.description);
    const canonical = document.querySelector('link[rel="canonical"]');
    if (canonical) canonical.setAttribute('href', 'https://www.macfrois.com.br/fotografo-corporativo-florianopolis');
  }, []);

  return (
    <div className="min-h-screen bg-zinc-950 text-white">
      {/* Hero */}
      <header className="pt-32 pb-16 px-6 text-center max-w-3xl mx-auto">
        <p className="text-gold-500 text-xs tracking-[0.4em] uppercase mb-4">Mac Frois · Estreito, Florianópolis — SC</p>
        <h1 className="text-4xl md:text-5xl font-serif mb-6 leading-tight">{page.h1}</h1>
        <div className="w-12 h-px bg-gold-600 mx-auto mb-6" />
        <p className="text-zinc-400 text-sm md:text-base leading-relaxed tracking-wide mb-10">{page.intro}</p>
        <div className="flex flex-col sm:flex-row gap-4 justify-center">
          <a href={WHATSAPP} target="_blank" rel="noopener noreferrer"
             className="px-8 py-4 bg-gold-600 text-black text-xs tracking-[0.3em] uppercase font-semibold hover:bg-gold-500 transition-all">
            Falar no WhatsApp
          </a>
          <Link to="/portfolio"
                className="px-8 py-4 border border-zinc-600 text-zinc-300 text-xs tracking-[0.3em] uppercase hover:border-gold-600 hover:text-gold-500 transition-all">
            Ver portfólio
          </Link>
        </div>
      </header>

      {/* Galeria */}
      <section className="max-w-6xl mx-auto px-6 pb-20">
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
          {GALLERY.map((g) => (
            <img key={g.id} src={CLOUD + g.id} alt={g.alt} loading="lazy"
                 className="w-full aspect-[4/5] object-cover bg-zinc-900" />
          ))}
        </div>
      </section>

      {/* Para quem */}
      <section className="max-w-5xl mx-auto px-6 pb-20">
        <p className="text-gold-500 text-xs tracking-[0.4em] uppercase mb-3 text-center">Para quem é</p>
        <h2 className="text-2xl md:text-3xl font-serif text-center mb-10">Fotografia corporativa para quem vive de confiança</h2>
        <div className="grid md:grid-cols-2 gap-4">
          {PUBLICO.map(([t, d]) => (
            <div key={t} className="bg-zinc-900 border border-zinc-800 p-6">
              <h3 className="text-white font-serif text-lg mb-2">{t}</h3>
              <p className="text-zinc-400 text-sm leading-relaxed">{d}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Método */}
      <section className="max-w-3xl mx-auto px-6 pb-20 text-center">
        <p className="text-gold-500 text-xs tracking-[0.4em] uppercase mb-3">Método Frois</p>
        <h2 className="text-2xl md:text-3xl font-serif mb-6">Não é só uma foto bonita. É posicionamento.</h2>
        <p className="text-zinc-400 text-sm md:text-base leading-relaxed">
          O Método Frois une arquétipos de marca, direção comportamental e fotografia estratégica. Antes de
          fotografar, eu entendo quem você é e o que a sua imagem precisa dizer. Foram quase 20 anos como
          enfermeiro em atendimentos de emergência antes de me dedicar à fotografia, há mais de 10 anos. Ali
          aprendi a ler pessoas antes de ouvir palavras, e é isso que levo para cada retrato corporativo em
          Florianópolis: uma imagem profissional que se parece com você, natural, sem pose forçada, e não uma mera cópia.
        </p>
      </section>

      {/* Textos de apoio (mesmos do HTML pré-renderizado) */}
      <section className="max-w-3xl mx-auto px-6 pb-20 space-y-12">
        {page.secoes.map((x: { h2: string; paragrafos: string[]; lista?: string[]; links?: { href: string; label: string }[] }) => (
          <div key={x.h2}>
            <h2 className="text-2xl font-serif mb-4">{x.h2}</h2>
            {x.paragrafos.map((t) => <p key={t} className="text-zinc-400 text-sm md:text-base leading-relaxed mb-3">{t}</p>)}
            {x.lista && (
              <ul className="space-y-2 mt-3">
                {x.lista.map((i) => (
                  <li key={i} className="flex items-start text-zinc-300 text-sm"><Check size={14} className="text-gold-500 mr-3 shrink-0 mt-1" />{i}</li>
                ))}
              </ul>
            )}
            {x.links && (
              <ul className="space-y-2 mt-3 text-sm">
                {x.links.map((l) => (
                  <li key={l.href}><Link to={l.href} className="text-gold-500 hover:underline underline-offset-4">{l.label} →</Link></li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </section>

      {/* Como funciona */}
      <section className="max-w-5xl mx-auto px-6 pb-20">
        <p className="text-gold-500 text-xs tracking-[0.4em] uppercase mb-3 text-center">Como funciona</p>
        <h2 className="text-2xl md:text-3xl font-serif text-center mb-10">Da conversa à entrega, em 4 etapas</h2>
        <ol className="grid md:grid-cols-4 gap-4">
          {PASSOS.map(([t, d], i) => (
            <li key={t} className="bg-zinc-900 border border-zinc-800 p-6">
              <span className="text-gold-500 font-serif text-2xl">0{i + 1}</span>
              <h3 className="text-white font-serif text-base mt-3 mb-2">{t}</h3>
              <p className="text-zinc-400 text-sm leading-relaxed">{d}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Depoimentos (avaliações reais do Google) */}
      <section className="max-w-5xl mx-auto px-6 pb-20">
        <p className="text-gold-500 text-xs tracking-[0.4em] uppercase mb-3 text-center">Clientes satisfeitos</p>
        <h2 className="text-2xl md:text-3xl font-serif text-center mb-10">O que dizem quem já fotografou comigo</h2>
        <div className="grid md:grid-cols-2 gap-4">
          {DEPOIMENTOS.map((d) => (
            <figure key={d.nome} className="bg-zinc-900 border border-zinc-800 p-8 flex flex-col">
              <div className="text-gold-500 tracking-widest mb-4" aria-label="5 de 5 estrelas">★★★★★</div>
              <blockquote className="text-zinc-300 text-sm leading-relaxed flex-1">“{d.texto}”</blockquote>
              <figcaption className="mt-6 pt-4 border-t border-zinc-800 flex items-center gap-4">
                <span aria-hidden="true" className="w-10 h-10 rounded-full border border-gold-600/60 text-gold-500 flex items-center justify-center font-serif text-sm shrink-0">
                  {d.nome.split(' ').filter((_, i, a) => i === 0 || i === a.length - 1).map((w) => w[0]).join('')}
                </span>
                <span className="text-xs">
                  <span className="block text-white tracking-[0.2em] uppercase">{d.nome}</span>
                  <a href={d.link} target="_blank" rel="noopener noreferrer"
                     className="block text-zinc-500 mt-1 hover:text-gold-500 transition-colors">
                    Ver esta avaliação no Google ↗
                  </a>
                </span>
              </figcaption>
            </figure>
          ))}
        </div>
        <p className="text-center mt-8">
          <a href="https://g.page/r/CRUJqKRkYwEEEBM" target="_blank" rel="noopener noreferrer"
             className="text-zinc-400 text-xs tracking-[0.3em] uppercase hover:text-gold-500 transition-colors">
            Ver avaliações no Google →
          </a>
        </p>
      </section>

      {/* Investimento */}
      <section id="pacotes" className="max-w-6xl mx-auto px-6 pb-20 scroll-mt-24">
        <p className="text-gold-500 text-xs tracking-[0.4em] uppercase mb-3 text-center">Pacotes</p>
        <h2 className="text-white text-2xl md:text-3xl font-serif mb-10 text-center">Pacotes de fotografia corporativa</h2>
        <div className="grid md:grid-cols-3 gap-5 items-stretch">
          {page.pacotes.map((p) => (
            <article key={p.nome} className={`relative bg-zinc-900 p-8 flex flex-col border ${p.destaque ? 'border-gold-600' : 'border-zinc-800'}`}>
              {p.destaque && (
                <span className="absolute -top-3 left-1/2 -translate-x-1/2 bg-gold-600 text-black text-[10px] tracking-[0.3em] uppercase px-4 py-1">Recomendado</span>
              )}
              <h3 className="text-white font-serif text-2xl mb-1">{p.nome}</h3>
              <p className="text-zinc-500 text-sm italic mb-5">{p.frase}</p>
              <p className="text-gold-500 text-3xl font-serif mb-6">{p.rotulo.replace('R$ ', 'R$ ')}</p>
              <ul className="space-y-3 mb-8 flex-1">
                {p.itens.map((i) => (
                  <li key={i} className="flex items-start text-zinc-300 text-sm">
                    <Check size={14} className="text-gold-500 mr-3 shrink-0 mt-1" />{i}
                  </li>
                ))}
              </ul>
              <a href={waPacote(p.nome)} target="_blank" rel="noopener noreferrer"
                 className={`text-center px-6 py-3 text-xs tracking-[0.3em] uppercase font-semibold transition-all ${p.destaque ? 'bg-gold-600 text-black hover:bg-gold-500' : 'border border-gold-600 text-gold-500 hover:bg-gold-600 hover:text-black'}`}>
                Quero o {p.nome}
              </a>
            </article>
          ))}
        </div>
        <p className="max-w-3xl mx-auto mt-10 text-zinc-500 text-xs text-center leading-relaxed">
          Em todos os pacotes: sessão no estúdio ou em locação, alta resolução + versão web otimizada e orientações de figurino e estratégia.
        </p>
        <p className="mt-3 text-zinc-500 text-xs text-center">
          Para uma imersão completa, conheça os <Link to="/servicos" className="text-gold-500 hover:underline">Projetos Estratégicos de Imagem</Link> (investimento sob consulta).
        </p>
      </section>

      {/* Leia também */}
      <section className="max-w-3xl mx-auto px-6 pb-20">
        <p className="text-gold-500 text-xs tracking-[0.4em] uppercase mb-3 text-center">Leia também</p>
        <div className="grid md:grid-cols-2 gap-4">
          <Link to="/blog/foto-profissional-para-advogados-em-florianopolis-o-que-a-oab-permite"
                className="bg-zinc-900 border border-zinc-800 p-6 text-sm text-zinc-300 hover:border-gold-600 hover:text-gold-500 transition-colors">
            Foto profissional para advogados: o que a OAB permite →
          </Link>
          <Link to="/blog/foto-profissional-para-medicos-em-florianopolis-o-que-o-cfm-permite"
                className="bg-zinc-900 border border-zinc-800 p-6 text-sm text-zinc-300 hover:border-gold-600 hover:text-gold-500 transition-colors">
            Foto profissional para médicos: o que o CFM permite →
          </Link>
        </div>
      </section>

      {/* FAQ */}
      <section className="max-w-3xl mx-auto px-6 pb-20">
        <p className="text-gold-500 text-xs tracking-[0.4em] uppercase mb-3 text-center">Dúvidas frequentes</p>
        <h2 className="text-2xl md:text-3xl font-serif text-center mb-10">Antes de agendar</h2>
        <div className="space-y-3">
          {page.faq.map((f) => (
            <details key={f.q} className="group bg-zinc-900 border border-zinc-800 p-5">
              <summary className="flex justify-between items-center cursor-pointer list-none text-white text-sm md:text-base">
                {f.q}
                <ChevronDown size={16} className="text-gold-500 shrink-0 ml-4 group-open:rotate-180 transition-transform" />
              </summary>
              <p className="text-zinc-400 text-sm leading-relaxed mt-4">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* Leituras */}
      <section className="max-w-3xl mx-auto px-6 pb-20">
        <p className="text-gold-500 text-xs tracking-[0.4em] uppercase mb-4 text-center">Leia também</p>
        <ul className="space-y-2 text-center text-sm">
          {[
            ['/blog/quanto-custa-um-fotografo-corporativo-em-florianopolis', 'Quanto custa um fotógrafo corporativo em Florianópolis'],
            ['/blog/headshot-para-linkedin-como-uma-foto-transforma-seu-perfil', 'Headshot para LinkedIn: como uma foto transforma seu perfil'],
            ['/blog/por-que-advogados-e-medicos-precisam-de-fotos-profissionais', 'Por que advogados e médicos precisam de fotos profissionais'],
            ['/blog/como-escolher-o-fotografo-certo-para-sua-marca-pessoal', 'Como escolher o fotógrafo certo para sua marca pessoal'],
          ].map(([href, label]) => (
            <li key={href}><Link to={href} className="text-zinc-400 hover:text-gold-500 underline-offset-4 hover:underline">{label}</Link></li>
          ))}
        </ul>
      </section>

      {/* CTA final */}
      <section className="px-6 pb-24 text-center">
        <h2 className="text-2xl md:text-3xl font-serif mb-4">Vamos construir a sua imagem de autoridade?</h2>
        <p className="text-zinc-500 text-sm mb-8">Mac Frois · Estreito, Florianópolis — SC · Atendimento presencial</p>
        <a href={WHATSAPP} target="_blank" rel="noopener noreferrer"
           className="inline-block px-10 py-4 bg-gold-600 text-black text-xs tracking-[0.3em] uppercase font-semibold hover:bg-gold-500 transition-all">
          Chamar no WhatsApp
        </a>
      </section>
    </div>
  );
};
