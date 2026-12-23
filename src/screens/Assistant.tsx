import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { motion } from 'framer-motion';
import { Eraser, Lightbulb, Send, Settings2, Sparkles, Trash2 } from 'lucide-react';
import { Sheet } from '../components/ui/Sheet';
import { RichBlock } from '../components/RichText';
import { ChatOrb, BrandMark } from '../components/illustrations/Illustrations';
import { AiSettingsPanel } from '../components/AiSettingsPanel';
import { useStore, dataSlice } from '../store/useStore';
import { useUi } from '../store/useUi';
import { askAssistant, isAiReady } from '../lib/ai';
import { AI_PROVIDERS } from '../lib/defaults';
import { formatTime } from '../lib/finance';
import { cx, uid } from '../lib/utils';

const MIN_THINK_MS = 520;

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function viaLabel(m: { via?: 'local' | 'ia' | 'ia-fallback'; provider?: string; tokensEstimate?: number }): string {
  if (m.via === 'ia') return `${m.provider ?? 'IA'} · ~${m.tokensEstimate ?? 0} tokens`;
  if (m.via === 'ia-fallback') return 'Respaldo local · 0 tokens';
  return 'Local · 0 tokens';
}

export function Assistant() {
  const pushChat = useStore((s) => s.pushChat);
  const clearChat = useStore((s) => s.clearChat);
  const chat = useStore((s) => s.chat);
  const txns = useStore((s) => s.txns);
  const ai = useStore((s) => s.settings.ai);
  const profiles = useStore((s) => s.profiles);
  const toast = useUi((s) => s.toast);

  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  const ready = isAiReady(ai);
  const provider = AI_PROVIDERS[ai.provider];

  const suggestions = useMemo(() => {
    const second = profiles[1]?.name || 'Nai';
    const first = profiles[0]?.name || 'Luis';
    return [
      `¿Cuánto saldo le queda a la cuenta de ${second}?`,
      'Descríbeme los gastos de este mes poco a poco',
      `¿Cuál es el saldo consolidado de ${first}?`,
      '¿Cuánto tengo disponible en total?',
      '¿Cuánto gasté en comida este mes?',
      '¿Cuánto he cobrado en comisiones?',
    ];
  }, [profiles]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [chat.length, sending]);

  const send = async (raw: string) => {
    const question = raw.trim();
    if (!question || sending) return;

    const now = new Date();
    const db = dataSlice(useStore.getState());
    pushChat({ id: uid('msg'), role: 'user', text: question, at: now.toISOString() });
    setInput('');
    setSending(true);

    try {
      const [reply] = await Promise.all([askAssistant(question, db, now), wait(MIN_THINK_MS)]);
      pushChat({
        id: uid('msg'),
        role: 'assistant',
        text: reply.text,
        at: new Date().toISOString(),
        via: reply.via,
        provider: reply.provider,
        tokensEstimate: reply.tokensEstimate,
      });
      if (reply.via === 'ia-fallback') {
        toast('La IA no respondió; contesté en modo local sin gastar tokens.', 'info');
      }
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'error inesperado';
      pushChat({
        id: uid('msg'),
        role: 'assistant',
        text: `⚠️ No pude responder esta vez (${reason}). Intenta de nuevo; tus datos siguen seguros en este dispositivo.`,
        at: new Date().toISOString(),
        via: 'ia-fallback',
        provider: 'Local',
        tokensEstimate: 0,
      });
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void send(input);
  };

  const handleClear = () => {
    if (sending) return;
    clearChat();
    toast('Conversación borrada. Tus datos financieros siguen intactos.', 'info');
  };

  return (
    <div className="screen screen--chat chat-screen">
      <header className="chat-head">
        <div className="chat-head__id">
          <span className="chat-head__orb">
            <ChatOrb size={44} />
          </span>
          <div className="chat-head__titles">
            <p className="eyebrow">Tu dinero, en palabras</p>
            <h1 className="chat-head__title">Asistente Áureo</h1>
          </div>
        </div>
        <div className="chat-head__actions">
          {chat.length > 0 && (
            <button type="button" className="icon-btn icon-btn--sm" onClick={handleClear} disabled={sending} aria-label="Borrar conversación">
              <Eraser size={16} />
            </button>
          )}
          <button type="button" className="chat-provider" onClick={() => setSheetOpen(true)} aria-label="Configurar asistente">
            <Sparkles size={13} />
            <span>{ready ? provider.label : 'Local · 0 tokens'}</span>
          </button>
        </div>
      </header>

      <div className={cx('chat-scroll', chat.length === 0 && !sending && 'chat-scroll--empty')} ref={scrollRef}>
        {chat.length === 0 && !sending ? (
          <motion.div
            className="chat-empty"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="chat-empty__art">
              <ChatOrb size={124} />
              <span className="chat-empty__art-tag chat-empty__art-tag--a">“¿Cuánto le queda a Luis?”</span>
              <span className="chat-empty__art-tag chat-empty__art-tag--b">“Desglosa mis gastos”</span>
            </div>
            <h2 className="chat-empty__title">Pregúntame por tus finanzas en español</h2>
            <p className="chat-empty__text">
              Conozco tus saldos por perfil y cuenta, tus gastos, presupuestos, tarjetas y comisiones. Respondo al instante en modo local (0 tokens) o con la IA que conectes.
            </p>
            <div className="chat-suggestions" aria-label="Preguntas sugeridas">
              {suggestions.map((q, i) => (
                <motion.button
                  key={q}
                  type="button"
                  className="chat-suggestion"
                  onClick={() => void send(q)}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.08 + i * 0.05 }}
                >
                  <Lightbulb size={15} />
                  <span>{q}</span>
                </motion.button>
              ))}
            </div>
            <div className="chat-empty__privacy">
              <BrandMark size={22} />
              <span>
                {ready
                  ? `Contexto ${ai.contextMode === 'compact' ? 'compacto' : 'completo'}${ai.savingsMode ? ' con ahorro de tokens' : ''}. Nunca se envían números de tarjeta ni claves bancarias.`
                  : 'Sin internet ni API key: todo se calcula en tu dispositivo. Si conectas una IA, solo se envía un resumen compacto.'}
              </span>
            </div>
          </motion.div>
        ) : (
          <div className="chat-messages">
            {chat.map((m) => (
              <div key={m.id} className={cx('bubble-row', m.role === 'user' && 'bubble-row--user')}>
                {m.role === 'assistant' && (
                  <span className="bubble-avatar" aria-hidden="true">
                    <BrandMark size={26} />
                  </span>
                )}
                <div className={cx('bubble', m.role === 'user' ? 'bubble--user' : 'bubble--assistant')}>
                  {m.role === 'assistant' ? <RichBlock text={m.text} className="bubble__rich" /> : <p className="bubble__text">{m.text}</p>}
                  <span className="bubble__meta">
                    {m.role === 'assistant' && <i className={cx('bubble__via', m.via === 'ia' && 'is-ai')}>{viaLabel(m)}</i>}
                    <time dateTime={m.at}>{formatTime(new Date(m.at))}</time>
                  </span>
                </div>
              </div>
            ))}

            {sending && (
              <div className="bubble-row">
                <span className="bubble-avatar" aria-hidden="true">
                  <BrandMark size={26} />
                </span>
                <div className="bubble bubble--assistant bubble--typing" role="status" aria-live="polite">
                  <span className="typing-dots" aria-hidden="true">
                    <i />
                    <i />
                    <i />
                  </span>
                  <span className="typing-text">{ready ? `${provider.label} está pensando…` : 'Calculando con tus datos…'}</span>
                </div>
              </div>
            )}

            {!sending && chat.length > 0 && chat[chat.length - 1]?.role === 'assistant' && (
              <div className="chat-followups">
                {['Resumen de este mes', '¿Cuánto tengo en total?', 'Ver mis últimos movimientos'].map((q) => (
                  <button key={q} type="button" className="chat-followup" onClick={() => void send(q)}>
                    {q}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <form className="chat-composer" onSubmit={handleSubmit}>
        <div className="chat-composer__box">
          <input
            type="text"
            className="chat-composer__input"
            placeholder="Pregunta por saldos, gastos, comisiones…"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            maxLength={280}
            aria-label="Escribe tu pregunta"
            autoComplete="off"
            disabled={sending}
          />
          <button
            type="submit"
            className="chat-send"
            disabled={sending || !input.trim()}
            aria-label="Enviar pregunta"
          >
            <Send size={18} />
          </button>
        </div>
        <p className="chat-composer__hint">
          {ready
            ? `${provider.label}${ai.model ? ` · ${ai.model}` : ''} · respuestas con tu contexto ${ai.contextMode === 'compact' ? 'compacto' : 'completo'}`
            : 'Asistente local · 0 tokens · funciona sin internet'}
          <span> · </span>
          <button type="button" onClick={() => setSheetOpen(true)}>
            <Settings2 size={12} /> Ajustar IA
          </button>
        </p>
        <span className="sr-only" aria-live="polite">{txns.length} movimientos disponibles para consultar</span>
      </form>

      <Sheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title="Asistente IA"
        subtitle="Elige proveedor, modelo y ahorro de tokens. Puedes volver al modo local cuando quieras."
        footer={
          <div className="sheet-actions">
            {chat.length > 0 && (
              <button type="button" className="btn btn--ghost btn--danger-text" onClick={() => { setSheetOpen(false); handleClear(); }}>
                <Trash2 size={16} /> Borrar chat
              </button>
            )}
            <button type="button" className="btn btn--primary btn--grow" onClick={() => setSheetOpen(false)}>
              Listo
            </button>
          </div>
        }
      >
        <AiSettingsPanel />
      </Sheet>
    </div>
  );
}
