import { useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, BarChart3, Bot, Check, Database, Landmark, RefreshCw, ShieldCheck, Sparkles, Wallet } from 'lucide-react';
import { BrandMark, ChatOrb, RatesArt, WelcomeArt } from '../components/illustrations/Illustrations';
import { useStore } from '../store/useStore';
import { cx } from '../lib/utils';

const SLIDES = [
  {
    art: <WelcomeArt />,
    eyebrow: 'Bienvenido a Áureo',
    title: 'Tu dinero, con claridad dorada.',
    text: 'Reúne tus cuentas, tarjetas y billeteras en una sola app privada, rápida y hecha para Venezuela.',
    points: [
      { icon: Wallet, text: 'Binance, VNL, Zinli, Banesco, efectivo y más en un solo lugar.' },
      { icon: Landmark, text: 'Perfiles separados: tu cuenta, la de Nai y tu negocio, sin enredos.' },
      { icon: ShieldCheck, text: 'Tus datos se guardan en tu dispositivo. Sin banco conectado ni claves.' },
    ],
  },
  {
    art: <RatesArt />,
    eyebrow: 'Dólares y bolívares',
    title: 'USD, BCV y Binance a la vista.',
    text: 'Trabaja siempre en dólares y cambia la vista con un toque. Áureo consulta la tasa oficial del BCV y el precio P2P de Binance.',
    points: [
      { icon: RefreshCw, text: 'Tasa BCV en vivo con la misma lógica del sistema original de 4R3S.' },
      { icon: BarChart3, text: 'Precio del USDT en Binance P2P para que sepas cuánto vale tu dinero en Bs.' },
      { icon: Sparkles, text: 'Cambia arriba entre USD, Bs BCV y Bs Binance; todo se convierte al instante.' },
    ],
  },
  {
    art: (
      <div className="onboard-orb">
        <ChatOrb size={190} />
        <span className="onboard-orb__chip onboard-orb__chip--a">“¿Cuánto tiene Luis?”</span>
        <span className="onboard-orb__chip onboard-orb__chip--b">“Desglosa mis gastos poco a poco”</span>
      </div>
    ),
    eyebrow: 'Asistente inteligente',
    title: 'Pregunta en español, entiende al instante.',
    text: 'Un asistente que conoce tus saldos, gastos, presupuestos y comisiones. Sin gastar tokens si no quieres.',
    points: [
      { icon: Bot, text: 'Motor local con 0 tokens: responde saldos y gastos aun sin internet.' },
      { icon: Database, text: 'O conecta Gemini, Groq, OpenRouter u Ollama con contexto compacto.' },
      { icon: ShieldCheck, text: 'Solo se envía un resumen mínimo; tu API key vive en tu dispositivo.' },
    ],
  },
];

export function Onboarding() {
  const completeOnboarding = useStore((s) => s.completeOnboarding);
  const [step, setStep] = useState(0);
  const [name, setName] = useState('Luis');
  const [mode, setMode] = useState<'demo' | 'blank'>('demo');
  const [leaving, setLeaving] = useState(false);

  const isSetup = step === SLIDES.length;
  const slide = SLIDES[Math.min(step, SLIDES.length - 1)];

  const finish = () => {
    setLeaving(true);
    completeOnboarding({ userName: name.trim() || 'Luis', demo: mode === 'demo' });
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    finish();
  };

  return (
    <div className={cx('onboarding', leaving && 'is-leaving')}>
      <div className="onboarding__aurora" aria-hidden="true">
        <span className="onboarding__blob onboarding__blob--a" />
        <span className="onboarding__blob onboarding__blob--b" />
        <span className="onboarding__noise" />
      </div>

      <header className="onboarding__top">
        <span className="onboarding__brand">
          <BrandMark size={34} />
          <span>
            <strong>Áureo</strong>
            <small>by 4R3S</small>
          </span>
        </span>
        {!isSetup && step < SLIDES.length - 1 && (
          <button type="button" className="onboarding__skip" onClick={() => setStep(SLIDES.length)}>
            Saltar
          </button>
        )}
        {isSetup && (
          <button type="button" className="onboarding__skip" onClick={() => setStep(SLIDES.length - 1)}>
            Atrás
          </button>
        )}
      </header>

      <main className="onboarding__main">
        <AnimatePresence mode="wait" initial={false}>
          {!isSetup ? (
            <motion.section
              key={`slide-${step}`}
              className="onboard-slide"
              initial={{ opacity: 0, x: 28 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -22 }}
              transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
            >
              <div className="onboard-slide__art">{slide.art}</div>
              <p className="onboard-slide__eyebrow">{slide.eyebrow}</p>
              <h1 className="onboard-slide__title">{slide.title}</h1>
              <p className="onboard-slide__text">{slide.text}</p>
              <ul className="onboard-slide__points">
                {slide.points.map((p) => {
                  const Icon = p.icon;
                  return (
                    <li key={p.text}>
                      <span className="onboard-slide__point-icon"><Icon size={17} /></span>
                      <span>{p.text}</span>
                    </li>
                  );
                })}
              </ul>
            </motion.section>
          ) : (
            <motion.section
              key="setup"
              className="onboard-setup"
              initial={{ opacity: 0, x: 28 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -22 }}
              transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
            >
              <div className="onboard-setup__badge">
                <Sparkles size={15} /> Último paso
              </div>
              <h1 className="onboard-slide__title">¿Cómo te llamamos?</h1>
              <p className="onboard-slide__text">
                Personalizamos tu perfil principal. Podrás añadir más perfiles (familia, negocio) cuando quieras.
              </p>
              <form className="onboard-setup__form" onSubmit={handleSubmit}>
                <label className="field">
                  <span className="field__label">Tu nombre</span>
                  <input
                    className="field__input field__input--xl"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Luis"
                    maxLength={28}
                    autoComplete="given-name"
                    autoFocus
                  />
                </label>

                <div className="mode-cards" role="radiogroup" aria-label="Datos iniciales">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={mode === 'demo'}
                    className={cx('mode-card', mode === 'demo' && 'is-active')}
                    onClick={() => setMode('demo')}
                  >
                    <span className="mode-card__icon mode-card__icon--gold"><Sparkles size={19} /></span>
                    <span className="mode-card__body">
                      <strong>Explorar con datos de ejemplo</strong>
                      <small>3 perfiles, 8 cuentas, 4 tarjetas, comisiones y 125 días de movimientos. Ideal para probar todo ya.</small>
                    </span>
                    <span className="mode-card__check">{mode === 'demo' && <Check size={14} />}</span>
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={mode === 'blank'}
                    className={cx('mode-card', mode === 'blank' && 'is-active')}
                    onClick={() => setMode('blank')}
                  >
                    <span className="mode-card__icon mode-card__icon--green"><Wallet size={19} /></span>
                    <span className="mode-card__body">
                      <strong>Empezar en blanco</strong>
                      <small>Solo tu perfil, sin movimientos. Tú agregas tus cuentas, tarjetas y gastos desde cero.</small>
                    </span>
                    <span className="mode-card__check">{mode === 'blank' && <Check size={14} />}</span>
                  </button>
                </div>

                <button type="submit" className="btn btn--primary btn--full btn--lg onboard-setup__cta">
                  Entrar a Áureo <ArrowRight size={18} />
                </button>
                <p className="onboard-setup__legal">
                  Todo queda guardado en este dispositivo. Puedes exportar o importar un respaldo en Ajustes.
                </p>
              </form>
            </motion.section>
          )}
        </AnimatePresence>
      </main>

      {!isSetup && (
        <footer className="onboarding__foot">
          <div className="onboarding__dots" aria-hidden="true">
            {SLIDES.map((_, i) => (
              <span key={i} className={cx('onboarding__dot', i === step && 'is-active')} />
            ))}
          </div>
          <button
            type="button"
            className="btn btn--primary btn--lg onboarding__next"
            onClick={() => setStep((s) => s + 1)}
          >
            {step === SLIDES.length - 1 ? 'Crear mi espacio' : 'Siguiente'} <ArrowRight size={18} />
          </button>
        </footer>
      )}
    </div>
  );
}
