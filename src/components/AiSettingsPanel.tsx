import { useMemo, useState } from 'react';
import { CheckCircle2, Eye, EyeOff, ExternalLink, Gauge, KeyRound, Loader2, PlugZap, ShieldCheck, Sparkles, TriangleAlert } from 'lucide-react';
import { useStore } from '../store/useStore';
import { AI_PROVIDERS } from '../lib/defaults';
import { contextDebugInfo, isAiReady, testAiConnection } from '../lib/ai';
import { Segmented } from './ui/Segmented';
import { Switch } from './ui/Switch';
import type { AiProvider } from '../lib/types';
import { cx } from '../lib/utils';

const PROVIDER_ORDER: AiProvider[] = ['local', 'gemini', 'groq', 'openrouter', 'ollama'];

/** Panel de configuración del asistente: proveedor, API key, modelo y ahorro de tokens. */
export function AiSettingsPanel() {
  const ai = useStore((s) => s.settings.ai);
  const setAiSettings = useStore((s) => s.setAiSettings);
  const txns = useStore((s) => s.txns);
  const fx = useStore((s) => s.fx);
  const settingsNonce = useStore((s) => s.settings);

  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);

  const meta = AI_PROVIDERS[ai.provider];
  const ready = isAiReady(ai);
  const info = useMemo(() => contextDebugInfo(useStore.getState(), ai), [ai, txns, fx, settingsNonce]);

  const selectProvider = (provider: AiProvider) => {
    setTestResult(null);
    setAiSettings({ provider, model: AI_PROVIDERS[provider].defaultModel });
  };

  const runTest = async () => {
    setTesting(true);
    setTestResult(null);
    const res = await testAiConnection(useStore.getState().settings.ai);
    setTesting(false);
    setTestResult({ ok: res.ok, message: `${res.message}${res.ok && res.latencyMs ? ` · ${res.latencyMs} ms` : ''}` });
  };

  return (
    <div className="ai-panel">
      <div className="ai-panel__status">
        <span className={cx('ai-pill', ready ? 'is-live' : 'is-local')}>
          <Sparkles size={13} />{' '}
          {ready
            ? `${meta.label} conectado`
            : ai.provider === 'local'
              ? 'Asistente local · 0 tokens'
              : `${meta.label} · sin conectar`}
        </span>
        <p>{meta.tagline}</p>
      </div>

      <div className="provider-grid" role="radiogroup" aria-label="Proveedor de IA">
        {PROVIDER_ORDER.map((id) => {
          const p = AI_PROVIDERS[id];
          const active = ai.provider === id;
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={active}
              className={cx('provider-card', active && 'is-active')}
              onClick={() => selectProvider(id)}
            >
              <span className="provider-card__head">
                <strong>{p.label}</strong>
                <span className="provider-card__badge">{p.badge}</span>
              </span>
              <span className="provider-card__desc">{p.tagline}</span>
            </button>
          );
        })}
      </div>

      {meta.needsKey && (
        <label className="field">
          <span className="field__label">
            <KeyRound size={14} /> API key de {meta.label}
          </span>
          <span className="key-input">
            <input
              className="field__input"
              type={showKey ? 'text' : 'password'}
              placeholder="Pega aquí tu API key…"
              autoComplete="off"
              spellCheck={false}
              value={ai.apiKey}
              onChange={(e) => {
                setAiSettings({ apiKey: e.target.value.trim() });
                setTestResult(null);
              }}
            />
            <button type="button" className="key-input__eye" onClick={() => setShowKey((v) => !v)} aria-label={showKey ? 'Ocultar API key' : 'Mostrar API key'}>
              {showKey ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          </span>
          <span className="field__hint">
            <span>
              Se guarda solo en este dispositivo y nunca se incluye en los respaldos.
              {meta.keyUrl && (
                <>
                  {' '}
                  <a href={meta.keyUrl} target="_blank" rel="noreferrer noopener" className="inline-link">
                    Obtener una gratis <ExternalLink size={12} />
                  </a>
                </>
              )}
            </span>
          </span>
        </label>
      )}

      {ai.provider === 'ollama' && (
        <label className="field">
          <span className="field__label">URL de Ollama</span>
          <input
            className="field__input"
            type="url"
            placeholder="http://localhost:11434"
            value={ai.ollamaUrl}
            onChange={(e) => {
              setAiSettings({ ollamaUrl: e.target.value.trim() });
              setTestResult(null);
            }}
          />
          <span className="field__hint">En Android usa la IP de tu PC (ej. http://192.168.1.20:11434) y arranca Ollama con OLLAMA_ORIGINS=*.</span>
        </label>
      )}

      {ai.provider !== 'local' && (
        <label className="field">
          <span className="field__label">Modelo</span>
          <input
            className="field__input"
            type="text"
            list="ai-model-list"
            placeholder={meta.defaultModel}
            value={ai.model}
            onChange={(e) => {
              setAiSettings({ model: e.target.value });
              setTestResult(null);
            }}
          />
          <datalist id="ai-model-list">
            {meta.models.map((m) => (
              <option key={m} value={m} />
            ))}
          </datalist>
          <span className="field__hint">
            <span>
              Recomendado:{' '}
              <button type="button" className="inline-link" onClick={() => setAiSettings({ model: meta.defaultModel })}>
                {meta.defaultModel}
              </button>
              . Usa modelos ligeros para gastar menos tokens.
            </span>
          </span>
        </label>
      )}

      <div className="ai-panel__savings">
        <div className="ai-panel__row">
          <div>
            <strong className="ai-panel__row-title"><Gauge size={15} /> Contexto enviado</strong>
            <p className="ai-panel__row-desc">Compacto resume todo al mínimo; completo añade más movimientos y la serie de 6 meses.</p>
          </div>
          <Segmented
            options={[
              { id: 'compact', label: 'Compacto' },
              { id: 'full', label: 'Completo' },
            ]}
            value={ai.contextMode}
            onChange={(v) => setAiSettings({ contextMode: v as 'compact' | 'full' })}
            ariaLabel="Tamaño del contexto"
            size="sm"
          />
        </div>
        <div className="ai-panel__row">
          <div>
            <strong className="ai-panel__row-title">Modo ahorro de tokens</strong>
            <p className="ai-panel__row-desc">Envía solo totales por perfil, presupuestos y categorías. Omite movimientos recientes y acorta el historial.</p>
          </div>
          <Switch checked={ai.savingsMode} onChange={(v) => setAiSettings({ savingsMode: v })} label="Modo ahorro de tokens" />
        </div>
        <div className="ai-panel__meter">
          <span>Contexto actual: ~{info.approxTokens.toLocaleString('es-VE')} tokens por pregunta</span>
          <span>{info.chars.toLocaleString('es-VE')} caracteres</span>
        </div>
      </div>

      <div className="ai-panel__test">
        <button type="button" className="btn btn--soft" onClick={runTest} disabled={testing || !ready}>
          {testing ? <Loader2 size={16} className="spin" /> : <PlugZap size={16} />}
          {testing ? 'Probando…' : 'Probar conexión'}
        </button>
        <p className="field__hint">
          {ready
            ? 'La prueba envía un “ping” mínimo y consume muy pocos tokens.'
            : ai.provider === 'local'
              ? 'El asistente local funciona sin internet ni API key.'
              : 'Escribe tu API key (o URL) para poder probar la conexión.'}
        </p>
      </div>

      {testResult && (
        <p className={cx('ai-test-result', testResult.ok ? 'is-ok' : 'is-bad')} role="status">
          {testResult.ok ? <CheckCircle2 size={16} /> : <TriangleAlert size={16} />}
          {testResult.message}
        </p>
      )}

      <div className="ai-panel__privacy">
        <ShieldCheck size={16} />
        <p>
          <strong>Privacidad y bajo consumo:</strong> tus finanzas se guardan localmente. Si conectas una IA, solo se envía un resumen compacto en JSON (nunca números de tarjeta completos, CVV ni claves bancarias). Sin IA, todo se calcula en tu dispositivo con 0 tokens.
        </p>
      </div>
    </div>
  );
}
