/// <reference types="vite/client" />
import React, { Suspense, lazy, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { Layout } from './components/Layout';
import { Jornada } from './pages/Jornada';

// Só a página inicial (Jornada) vem junto com o primeiro carregamento.
// As demais páginas são baixadas quando a pessoa entra nelas: a abertura do site fica bem mais leve no celular.
const Portfolio = lazy(() => import('./pages/Portfolio').then((m) => ({ default: m.Portfolio })));
const Services = lazy(() => import('./pages/ServicesAndProducts').then((m) => ({ default: m.Services })));
const Products = lazy(() => import('./pages/ServicesAndProducts').then((m) => ({ default: m.Products })));
const Blog = lazy(() => import('./pages/Blog').then((m) => ({ default: m.Blog })));
const BlogPost = lazy(() => import('./pages/BlogPost'));
const Contact = lazy(() => import('./pages/Contact').then((m) => ({ default: m.Contact })));
const CorporatePhotographer = lazy(() => import('./pages/CorporatePhotographer').then((m) => ({ default: m.CorporatePhotographer })));
const FamilyPhotographer = lazy(() => import('./pages/FamilyPhotographer').then((m) => ({ default: m.FamilyPhotographer })));
const About = lazy(() => import('./pages/About').then((m) => ({ default: m.About })));
const LandingRota = lazy(() => import('./pages/LandingRota'));
// Convite de avaliação no Google, personalizado por cliente (/avaliacao/leonardo-salles).
const Avaliacao = lazy(() => import('./pages/Avaliacao'));
// Galeria do cliente (seleção de fotos e pedidos): tela própria, sem menu e rodapé do site.
const Galeria = lazy(() => import('./pages/galeria/Galeria'));
// Painel do Mac (protegido por senha no servidor).
const Estudio = lazy(() => import('./pages/estudio/Estudio'));

// Demonstração da Entrega: só no ambiente de teste (não entra no site publicado).
const EntregaDemo = import.meta.env.DEV ? lazy(() => import('./pages/entrega/Demo')) : null;

// Scroll to top helper
const ScrollToTop = () => {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
};

const App: React.FC = () => {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <Layout>
        {/* Enquanto a página carrega, o rodapé fica escondido: assim ele não "pula" quando o conteúdo chega */}
        <Suspense fallback={<div className="min-h-screen bg-zinc-950"><style>{'footer{display:none}'}</style></div>}>
          <Routes>
            <Route path="/" element={<Jornada />} />
            <Route path="/portfolio" element={<Portfolio />} />
            <Route path="/sobre" element={<About />} />
            <Route path="/servicos" element={<Services />} />
            <Route path="/produtos" element={<Products />} />
            <Route path="/blog" element={<Blog />} />
            <Route path="/blog/:slug" element={<BlogPost />} />
            <Route path="/fotografo-corporativo-florianopolis" element={<CorporatePhotographer />} />
            <Route path="/ensaio-de-familia-florianopolis" element={<FamilyPhotographer />} />
            <Route path="/jornada" element={<Navigate to="/" replace />} />
            <Route path="/contato" element={<Contact />} />
            <Route path="/galeria/:slug" element={<Galeria />} />
            <Route path="/avaliacao/:slug" element={<Avaliacao />} />
            {EntregaDemo && <Route path="/entrega/demo" element={<EntregaDemo />} />}
            <Route path="/estudio" element={<Estudio />} />
            <Route path="/estudio/:id" element={<Estudio />} />
            {/* qualquer outro endereço: páginas de destino (casal, praias, advogados, médicos...) */}
            <Route path="*" element={<LandingRota />} />
          </Routes>
        </Suspense>
      </Layout>
    </BrowserRouter>
  );
};

export default App;
