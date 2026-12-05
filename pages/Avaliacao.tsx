import React, { useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { Star, PenLine, ImagePlus } from 'lucide-react';
import { LINK_AVALIACAO_GOOGLE } from '../components/AvalieGoogle';

// Convites de avaliação personalizados: cada cliente recebe o link /avaliacao/<slug>.
// Para um novo cliente, acrescente uma linha aqui (slug sem acentos, minúsculo, com hífens).
const CONVITES: Record<string, { nome: string }> = {
  'leonardo-salles': { nome: 'Leonardo' },
};

const Avaliacao: React.FC = () => {
  const { slug = '' } = useParams();
  const convite = CONVITES[slug];
  const nome = convite?.nome;

  useEffect(() => {
    document.title = nome ? `${nome}, sua avaliação · Mac Frois` : 'Sua avaliação · Mac Frois';
    // Página pessoal: fora do Google.
    let robots = document.querySelector('meta[name="robots"]');
    if (!robots) {
      robots = document.createElement('meta');
      robots.setAttribute('name', 'robots');
      document.head.appendChild(robots);
    }
    robots.setAttribute('content', 'noindex, nofollow');
  }, [nome]);

  return (
    <main className="min-h-screen bg-black px-6 py-16 text-zinc-300 md:py-24">
      <div className="mx-auto max-w-xl">
        <p className="text-center text-[10px] uppercase tracking-[0.4em] text-gold-500">Mac Frois · Retratos</p>

        <h1 className="mt-8 text-center font-serif text-3xl leading-snug text-white md:text-4xl">
          {nome ? `${nome}, obrigado pela confiança.` : 'Obrigado pela confiança.'}
        </h1>

        <p className="mt-6 text-center text-sm font-light leading-relaxed tracking-wide text-zinc-400 md:text-base">
          Foi um prazer fazer a nossa sessão. Se a experiência foi boa para você, uma avaliação no Google
          ajuda muito o estúdio: é assim que outras pessoas encontram o meu trabalho. Leva menos de dois minutos.
        </p>

        <ol className="mt-12 space-y-4">
          <li className="flex gap-4 border border-zinc-800 bg-zinc-950 p-5">
            <PenLine size={20} className="mt-0.5 shrink-0 text-gold-500" aria-hidden="true" />
            <div>
              <p className="text-sm font-semibold text-white">1. Dê as estrelas e conte como foi</p>
              <p className="mt-1 text-sm font-light leading-relaxed text-zinc-400">
                Toque no botão abaixo. O Google abre direto na tela de avaliação. Algumas linhas sobre a sessão já bastam.
              </p>
            </div>
          </li>
          <li className="flex gap-4 border border-zinc-800 bg-zinc-950 p-5">
            <ImagePlus size={20} className="mt-0.5 shrink-0 text-gold-500" aria-hidden="true" />
            <div>
              <p className="text-sm font-semibold text-white">2. Se quiser, inclua algumas fotos da sessão</p>
              <p className="mt-1 text-sm font-light leading-relaxed text-zinc-400">
                Na mesma tela, toque em <span className="text-zinc-200">"Adicionar fotos"</span> e escolha algumas das suas
                fotos. Não é obrigação nenhuma, mas, se você puder, ajuda muito quem está conhecendo o estúdio.
              </p>
            </div>
          </li>
        </ol>

        <div className="mt-12 text-center">
          <a
            href={LINK_AVALIACAO_GOOGLE}
            target="_blank"
            rel="noopener noreferrer"
            className="group inline-flex flex-col items-center gap-3 border border-gold-500 bg-gold-600/10 px-10 py-5 transition-all duration-500 hover:bg-gold-500 sm:px-14"
          >
            <span className="inline-flex gap-1" aria-hidden="true">
              {[0, 1, 2, 3, 4].map((i) => (
                <Star key={i} size={20} fill="currentColor" strokeWidth={0} className="text-gold-500 group-hover:text-black" />
              ))}
            </span>
            <span className="text-xs font-semibold uppercase tracking-[0.35em] text-gold-400 transition-colors duration-500 group-hover:text-black">
              Avaliar no Google
            </span>
          </a>
          <p className="mt-4 text-[10px] uppercase tracking-[0.25em] text-zinc-500">Abre o Google em uma nova aba</p>
        </div>

        <p className="mt-16 text-center text-sm font-light leading-relaxed text-zinc-400">
          Muito obrigado.
          <br />
          <span className="font-serif text-lg text-white">Mac Frois</span>
        </p>
      </div>
    </main>
  );
};

export default Avaliacao;
