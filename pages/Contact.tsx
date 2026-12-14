
import React, { useState, useEffect, useRef } from 'react';
import { SectionTitle, Button, Card } from '../components/UI';
import { Mail, Phone, MapPin, CheckCircle2, Loader2 } from 'lucide-react';
import { AvalieGoogle } from '../components/AvalieGoogle';
import { CopiarEmail, MAILTO_CONTATO } from '../components/CopiarEmail';

export const Contact: React.FC = () => {
  useEffect(() => {
    document.title = 'Contato | Mac Frois — Fotógrafo Corporativo em Florianópolis';
    const meta = document.querySelector('meta[name="description"]');
    if (meta) meta.setAttribute('content', 'Entre em contato com Mac Frois para agendar sua sessão de retratos corporativos em Florianópolis, SC. WhatsApp (48) 99623-1894.');
    const canonical = document.querySelector('link[rel="canonical"]');
    if (canonical) canonical.setAttribute('href', 'https://www.macfrois.com.br/contato');
  }, []);

  // Mapa: clique abre a rota no Google Maps; segurando Ctrl o mapa fica interativo
  const [mapExplore, setMapExplore] = useState(false);
  useEffect(() => {
    const down = (e: KeyboardEvent) => { if (e.key === 'Control') setMapExplore(true); };
    const up = (e: KeyboardEvent) => { if (e.key === 'Control') setMapExplore(false); };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  const [status, setStatus] = useState<'idle' | 'sending' | 'success'>('idle');
  const [formData, setFormData] = useState({
    nome: '',
    telefone: '',
    email: '',
    projeto: '',
    mensagem: ''
  });

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  // Anti-spam (conferido em api/contato.ts): hora em que a página abriu e um campo escondido.
  const abertoEm = useRef(Date.now());
  const campoEscondido = useRef<HTMLInputElement>(null);
  // Opcional e desmarcada: só quem marcar autoriza campanhas.
  const [aceitaNovidades, setAceitaNovidades] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus('sending');

    const erroPadrao = 'Ocorreu um erro ao enviar. Por favor, tente novamente ou use o WhatsApp.';
    try {
      const response = await fetch('/api/contato', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          ...formData,
          aceita_novidades: aceitaNovidades,
          tempo: Date.now() - abertoEm.current,
          confirmacao_extra: campoEscondido.current?.value ?? ''
        })
      });

      if (response.ok) {
        setStatus('success');
      } else {
        const resposta = await response.json().catch(() => null);
        alert(resposta?.error ? `${resposta.error} Se preferir, fale pelo WhatsApp.` : erroPadrao);
        setStatus('idle');
      }
    } catch (error) {
      console.error('Erro de rede:', error);
      alert(erroPadrao);
      setStatus('idle');
    }
  };

  if (status === 'success') {
    return (
      <div className="pt-32 pb-24 bg-black min-h-screen flex items-center">
        <div className="container mx-auto px-6 text-center animate-fade-in">
          <div className="inline-flex items-center justify-center w-20 h-20 bg-gold-600/20 rounded-full mb-8 text-gold-500">
            <CheckCircle2 size={40} />
          </div>
          <h2 className="text-4xl font-serif text-white mb-4">MENSAGEM ENVIADA</h2>
          <p className="text-zinc-400 max-w-md mx-auto mb-10 text-lg font-light">
            Obrigado por iniciar seu processo de posicionamento, {formData.nome.split(' ')[0]}. Analisaremos seu perfil em breve.
          </p>
          <Button onClick={() => setStatus('idle')} variant="outline">Enviar Nova Mensagem</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="pt-32 pb-24 bg-black min-h-screen">
      <div className="container mx-auto px-6">
        <SectionTitle title="Fale Conosco" subtitle="O RETRATO COMO ATIVO ESTRATÉGICO" h1 />
        
        <div className="grid lg:grid-cols-2 gap-16">
          {/* Contact Info */}
          <div className="animate-fade-in">
            <h3 className="text-3xl font-serif text-white mb-6">ESTÚDIO MAC FROIS</h3>
            <p className="text-zinc-400 mb-10 leading-relaxed text-lg font-light tracking-wide">
              Um ambiente projetado para capturar a autoridade que você já possui.
              Atendimento exclusivo mediante agendamento.
            </p>
            
            <div className="space-y-8 mb-10">
              <div className="flex items-start">
                <div className="w-12 h-12 bg-zinc-900 border border-zinc-800 rounded-sm flex items-center justify-center text-gold-500 mr-4 shrink-0">
                  <MapPin size={20} />
                </div>
                <div>
                  <h4 className="text-white font-medium mb-1 text-sm tracking-widest">LOCALIZAÇÃO</h4>
                  <p className="text-zinc-500 text-sm font-light">Rua Fúlvio Aducci<br/>Estreito, Florianópolis - SC</p>
                </div>
              </div>

              <div className="flex items-start">
                <div className="w-12 h-12 bg-zinc-900 border border-zinc-800 rounded-sm flex items-center justify-center text-gold-500 mr-4 shrink-0">
                  <Mail size={20} />
                </div>
                <div>
                  <h4 className="text-white font-medium mb-1 text-sm tracking-widest">EMAIL</h4>
                  <a href={MAILTO_CONTATO} className="text-zinc-500 text-sm hover:text-gold-500 transition-colors font-light">contato@macfrois.com.br</a>
                  <CopiarEmail className="ml-3" />
                </div>
              </div>

              <div className="flex items-start">
                <div className="w-12 h-12 bg-zinc-900 border border-zinc-800 rounded-sm flex items-center justify-center text-gold-500 mr-4 shrink-0">
                  <Phone size={20} />
                </div>
                <div>
                  <h4 className="text-white font-medium mb-1 text-sm tracking-widest">TELEFONE</h4>
                  <p className="text-zinc-500 text-sm font-light">(48) 99623-1894</p>
                </div>
              </div>
            </div>

            <div
              className="group w-full h-64 bg-zinc-900 rounded-sm overflow-hidden relative"
              onMouseLeave={() => setMapExplore(false)}
            >
               <div className="w-full h-full grayscale opacity-40 group-hover:opacity-100 transition-all duration-700">
                 <iframe
                   src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3535.845941913406!2d-48.58332465!3d-27.5960013!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x9527386000c010c9%3A0xa648834d8d1e3450!2sRua%20F%C3%BAlvio%20Aducci%2C%20757%20-%20Estreito%2C%20Florian%C3%B3polis%20-%20SC%2C%2088075-001!5e0!3m2!1spt-BR!2sbr!4v1698712345678!5m2!1spt-BR!2sbr"
                   width="100%"
                   height="100%"
                   style={{border:0}}
                   allowFullScreen={true}
                   loading="lazy"
                   title="Localização Estúdio"
                 ></iframe>
               </div>

               {/* Clique no mapa = rota até o estúdio. Segurando Ctrl, o mapa fica interativo. */}
               <a
                 href="https://www.google.com/maps/dir/?api=1&destination=Rua+F%C3%BAlvio+Aducci,+757,+Estreito,+Florian%C3%B3polis,+SC"
                 target="_blank"
                 rel="noopener noreferrer"
                 aria-label="Como chegar ao Estúdio Mac Frois no Google Maps"
                 className={`absolute inset-0 z-10 flex items-end justify-between p-3 ${mapExplore ? 'pointer-events-none' : 'cursor-pointer'}`}
               >
                 <span className="inline-flex items-center gap-2 bg-black/80 border border-zinc-700 text-white text-[10px] uppercase tracking-[0.2em] font-bold px-3 py-2 rounded-sm group-hover:border-gold-600 group-hover:text-gold-500 transition-colors">
                   <MapPin size={14} className="text-gold-500" />
                   Como chegar
                 </span>
                 <span className="hidden md:inline-block bg-black/70 text-zinc-400 text-[10px] tracking-wider px-2 py-1 rounded-sm opacity-0 group-hover:opacity-100 transition-opacity">
                   Segure Ctrl para explorar o mapa
                 </span>
               </a>
            </div>
          </div>

          {/* Form */}
          <Card className="bg-zinc-900/30 border-zinc-800 backdrop-blur-sm">
            <h3 className="text-2xl font-serif text-white mb-8 text-center lg:text-left">SOLICITE UM ORÇAMENTO</h3>
            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Campo escondido contra robôs: pessoas não veem nem preenchem. */}
              <input ref={campoEscondido} type="text" name="confirmacao_extra" defaultValue="" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <label className="text-[10px] uppercase tracking-[0.2em] text-zinc-500 font-bold">NOME COMPLETO</label>
                  <input 
                    type="text" 
                    name="nome"
                    maxLength={100}
                    required
                    value={formData.nome}
                    onChange={handleChange}
                    className="w-full bg-black border border-zinc-800 p-4 text-white focus:border-gold-600 outline-none transition-colors rounded-sm text-sm font-light" 
                    placeholder="DIGITE SEU NOME" 
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] uppercase tracking-[0.2em] text-zinc-500 font-bold">TELEFONE / WHATSAPP</label>
                  <input 
                    type="text" 
                    name="telefone"
                    maxLength={40}
                    required
                    value={formData.telefone}
                    onChange={handleChange}
                    className="w-full bg-black border border-zinc-800 p-4 text-white focus:border-gold-600 outline-none transition-colors rounded-sm text-sm font-light" 
                    placeholder="(48) 9XXXX-XXXX" 
                  />
                </div>
              </div>
              
              <div className="space-y-2">
                <label className="text-[10px] uppercase tracking-[0.2em] text-zinc-500 font-bold">EMAIL PROFISSIONAL</label>
                <input 
                  type="email" 
                  name="email"
                  maxLength={200}
                  required
                  value={formData.email}
                  onChange={handleChange}
                  className="w-full bg-black border border-zinc-800 p-4 text-white focus:border-gold-600 outline-none transition-colors rounded-sm text-sm font-light" 
                  placeholder="EXEMPLO@EMAIL.COM" 
                />
              </div>

              <div className="space-y-2">
                <label className="text-[10px] uppercase tracking-[0.2em] text-zinc-500 font-bold">PROJETO DE INTERESSE</label>
                <select 
                  name="projeto"
                  value={formData.projeto}
                  onChange={handleChange}
                  className="w-full bg-black border border-zinc-800 p-4 text-white focus:border-gold-600 outline-none transition-colors rounded-sm appearance-none text-sm font-light"
                >
                  <option value="">Selecione um projeto</option>
                  <optgroup label="Fotografia corporativa">
                    <option value="Corporativo — Pacote Presença">Corporativo — Pacote Presença</option>
                    <option value="Corporativo — Pacote Autoridade">Corporativo — Pacote Autoridade</option>
                    <option value="Corporativo — Pacote Liderança">Corporativo — Pacote Liderança</option>
                  </optgroup>
                  <optgroup label="Fotos de equipe e sócios">
                    <option value="Equipe — Pacote Essencial (até 5 pessoas)">Equipe — Pacote Essencial (até 5 pessoas)</option>
                    <option value="Equipe — Pacote Profissional (6 a 10 pessoas)">Equipe — Pacote Profissional (6 a 10 pessoas)</option>
                    <option value="Equipe — Pacote Corporativo (mais de 10 pessoas)">Equipe — Pacote Corporativo (mais de 10 pessoas)</option>
                    <option value="Equipe — Sessão de sócios e CEO">Equipe — Sessão de sócios e CEO</option>
                  </optgroup>
                  <optgroup label="Ensaio de família">
                    <option value="Família — Pacote Momento">Família — Pacote Momento</option>
                    <option value="Família — Pacote Memória">Família — Pacote Memória</option>
                    <option value="Família — Pacote Legado">Família — Pacote Legado</option>
                    <option value="Família — Legado + Além do Tempo, 1 ano">Família — Legado + Além do Tempo, 1 ano</option>
                    <option value="Família — Legado + Além do Tempo, 2 anos">Família — Legado + Além do Tempo, 2 anos</option>
                  </optgroup>
                  <optgroup label="Ensaio de casal">
                    <option value="Casal — Pacote Momento">Casal — Pacote Momento</option>
                    <option value="Casal — Pacote Memória">Casal — Pacote Memória</option>
                    <option value="Casal — Pacote Legado">Casal — Pacote Legado</option>
                  </optgroup>
                  <optgroup label="Projetos estratégicos de imagem">
                    <option value="Projeto Da Vinci — Posicionamento Estratégico">Projeto Da Vinci — Posicionamento Estratégico</option>
                    <option value="Projeto Michelangelo — Imersão Completa">Projeto Michelangelo — Imersão Completa</option>
                  </optgroup>
                    <option value="Ainda não sei, quero conversar">Ainda não sei, quero conversar</option>
                </select>
              </div>

              <div className="space-y-2">
                <label className="text-[10px] uppercase tracking-[0.2em] text-zinc-500 font-bold">OBJETIVO DA IMAGEM</label>
                <textarea 
                  name="mensagem"
                  maxLength={5000}
                  required
                  value={formData.mensagem}
                  onChange={handleChange}
                  rows={4} 
                  className="w-full bg-black border border-zinc-800 p-4 text-white focus:border-gold-600 outline-none transition-colors rounded-sm text-sm font-light" 
                  placeholder="DESCREVA A MENSAGEM QUE DESEJA TRANSMITIR"
                ></textarea>
              </div>

              <label className="flex items-start gap-3 cursor-pointer text-sm text-zinc-400 font-light">
                <input
                  type="checkbox"
                  name="aceita_novidades"
                  checked={aceitaNovidades}
                  onChange={(e) => setAceitaNovidades(e.target.checked)}
                  className="mt-1 h-4 w-4 shrink-0 accent-gold-600"
                />
                <span>Quero receber novidades e ofertas do Mac Frois por e-mail (opcional).</span>
              </label>

              <p className="text-xs text-zinc-500 font-light">
                Veja como seus dados são tratados na <a href="/politica-de-privacidade" target="_blank" rel="noopener" className="underline underline-offset-4 hover:text-gold-600">Política de Privacidade</a>.
              </p>

              <Button 
                type="submit" 
                className="w-full shadow-lg flex items-center justify-center py-5 tracking-[0.3em]"
                disabled={status === 'sending'}
              >
                {status === 'sending' ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ENVIANDO...
                  </>
                ) : 'ENVIAR SOLICITAÇÃO'}
              </Button>
            </form>
          </Card>
        </div>

        <AvalieGoogle />
      </div>
    </div>
  );
};
