import { useId } from 'react';
import { motion } from 'framer-motion';

/** Marca de Áureo: moneda de oro con una "A" serif y destello. */
export function BrandMark({ size = 40, className }: { size?: number; className?: string }) {
  const id = useId().replace(/:/g, '');
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      className={className}
      role="img"
      aria-label="Áureo"
    >
      <defs>
        <linearGradient id={`g-${id}`} x1="6" y1="4" x2="42" y2="44" gradientUnits="userSpaceOnUse">
          <stop stopColor="#F6D78A" />
          <stop offset="0.45" stopColor="#D9A441" />
          <stop offset="1" stopColor="#9B6A1C" />
        </linearGradient>
        <linearGradient id={`e-${id}`} x1="12" y1="10" x2="36" y2="40" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFF3D2" />
          <stop offset="1" stopColor="#C99335" />
        </linearGradient>
        <radialGradient id={`s-${id}`} cx="0.3" cy="0.22" r="0.8">
          <stop stopColor="#FFFFFF" stopOpacity="0.72" />
          <stop offset="0.45" stopColor="#FFFFFF" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="24" cy="24" r="22" fill={`url(#g-${id})`} />
      <circle cx="24" cy="24" r="22" fill={`url(#s-${id})`} />
      <circle cx="24" cy="24" r="18.4" stroke="#7A4E10" strokeOpacity="0.45" strokeWidth="1.2" />
      <circle cx="24" cy="24" r="16.6" stroke="#FFF0C2" strokeOpacity="0.55" strokeWidth="0.8" />
      {/* A estilizada */}
      <path
        d="M15.4 33.4 23.1 14.6h1.9l7.6 18.8h-3.9l-1.55-4.1h-6.3l-1.55 4.1h-3.5Zm6.55-7.2h4.15L24.03 20.7l-2.08 5.5Z"
        fill="#2A1B08"
      />
      <path d="M24 10.6 25.1 13l2.4 1.1-2.4 1.1L24 17.6l-1.1-2.4-2.4-1.1 2.4-1.1L24 10.6Z" fill={`url(#e-${id})`} />
      <circle cx="38.5" cy="10" r="1.7" fill="#F6D78A" />
    </svg>
  );
}

/** Fondo decorativo: auroras doradas y textura de grano (CSS). */
export function AuroraBackdrop({ variant = 'cream' }: { variant?: 'cream' | 'obsidian' }) {
  return (
    <div className={`aurora aurora--${variant}`} aria-hidden="true">
      <span className="aurora__blob aurora__blob--a" />
      <span className="aurora__blob aurora__blob--b" />
      <span className="aurora__blob aurora__blob--c" />
      <span className="aurora__grain" />
    </div>
  );
}

/** Ilustración de bienvenida: tarjetas flotando sobre un halo dorado. */
export function WelcomeArt() {
  const id = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 360 300" className="art art--welcome" role="img" aria-label="Tarjetas y monedas Áureo">
      <defs>
        <linearGradient id={`w-halo-${id}`} x1="180" y1="20" x2="180" y2="280" gradientUnits="userSpaceOnUse">
          <stop stopColor="#F4D48A" stopOpacity="0.9" />
          <stop offset="1" stopColor="#F4D48A" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={`w-card1-${id}`} x1="70" y1="95" x2="250" y2="230" gradientUnits="userSpaceOnUse">
          <stop stopColor="#1B2420" />
          <stop offset="1" stopColor="#0C100E" />
        </linearGradient>
        <linearGradient id={`w-card2-${id}`} x1="150" y1="70" x2="330" y2="190" gradientUnits="userSpaceOnUse">
          <stop stopColor="#F3D48C" />
          <stop offset="0.55" stopColor="#D9A441" />
          <stop offset="1" stopColor="#A8751F" />
        </linearGradient>
        <linearGradient id={`w-coin-${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#FBE7AF" />
          <stop offset="1" stopColor="#C08A2E" />
        </linearGradient>
        <filter id={`w-blur-${id}`} x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="18" />
        </filter>
      </defs>
      <ellipse cx="180" cy="140" rx="140" ry="110" fill={`url(#w-halo-${id})`} opacity="0.55" filter={`url(#w-blur-${id})`} />
      <circle cx="180" cy="138" r="96" fill="none" stroke="#C08A2E" strokeOpacity="0.22" strokeDasharray="2 7" />
      <circle cx="180" cy="138" r="126" fill="none" stroke="#C08A2E" strokeOpacity="0.12" />

      {/* Tarjeta oscura trasera */}
      <g transform="translate(42 110) rotate(-11 108 62)">
        <rect width="216" height="124" rx="18" fill={`url(#w-card1-${id})`} />
        <rect x="1" y="1" width="214" height="122" rx="17" fill="none" stroke="#F4D48A" strokeOpacity="0.28" />
        <circle cx="178" cy="34" r="42" fill="#D9A441" opacity="0.16" />
        <circle cx="178" cy="34" r="30" fill="#D9A441" opacity="0.12" />
        <rect x="20" y="24" width="28" height="21" rx="5" fill="#E8C375" opacity="0.9" />
        <path d="M20 33h28M29 24v21M39 24v21" stroke="#8A6420" strokeWidth="1.1" opacity="0.55" />
        <text x="20" y="92" fontFamily="Fraunces, serif" fontSize="21" fill="#F6E7C4" letterSpacing="0.5">Áureo</text>
        <text x="20" y="110" fontFamily="Manrope, sans-serif" fontSize="9" fill="#F6E7C4" opacity="0.55" letterSpacing="2">4R3S · USD</text>
        <circle cx="188" cy="98" r="13" fill="#F4D48A" opacity="0.9" />
        <circle cx="172" cy="98" r="13" fill="#F4D48A" opacity="0.45" />
      </g>

      {/* Tarjeta dorada delantera */}
      <g transform="translate(136 74) rotate(8 100 58)">
        <rect width="196" height="116" rx="17" fill={`url(#w-card2-${id})`} />
        <rect x="1" y="1" width="194" height="114" rx="16" fill="none" stroke="#FFF2CE" strokeOpacity="0.65" />
        <path d="M0 84C46 60 110 74 196 34V99a17 17 0 0 1-17 17H17A17 17 0 0 1 0 99V84Z" fill="#8A5E15" opacity="0.2" />
        <circle cx="164" cy="24" r="36" fill="#FFF3D2" opacity="0.2" />
        <rect x="18" y="22" width="26" height="19" rx="4.5" fill="#FFF2CE" opacity="0.92" />
        <path d="M18 30h26M26 22v19M35 22v19" stroke="#9A6E25" strokeWidth="1" opacity="0.55" />
        <text x="18" y="86" fontFamily="Fraunces, serif" fontSize="20" fill="#2A1B08">Áureo</text>
        <text x="18" y="102" fontFamily="Manrope, sans-serif" fontSize="7.5" fontWeight="700" fill="#2A1B08" opacity="0.66" letterSpacing="1.3">TU DINERO · CLARIDAD</text>
        <text x="152" y="102" fontFamily="Manrope, sans-serif" fontSize="10.5" fontWeight="700" fill="#2A1B08">4821</text>
      </g>

      {/* Monedas */}
      <g transform="translate(64 46)">
        <circle cx="22" cy="22" r="21" fill={`url(#w-coin-${id})`} />
        <circle cx="22" cy="22" r="16" fill="none" stroke="#8A5E15" strokeOpacity="0.4" />
        <text x="22" y="28" textAnchor="middle" fontFamily="Fraunces, serif" fontSize="20" fontWeight="600" fill="#3A2609">$</text>
      </g>
      <motion.g
        animate={{ y: [0, -7, 0] }}
        transition={{ duration: 4.2, repeat: Infinity, ease: 'easeInOut' }}
        transform="translate(288 190)"
      >
        <circle cx="24" cy="24" r="23" fill={`url(#w-coin-${id})`} />
        <circle cx="24" cy="24" r="17.5" fill="none" stroke="#8A5E15" strokeOpacity="0.4" />
        <text x="24" y="30" textAnchor="middle" fontFamily="Fraunces, serif" fontSize="19" fontWeight="600" fill="#3A2609">Bs</text>
      </motion.g>
      <g transform="translate(108 236)">
        <circle cx="14" cy="14" r="13" fill="#1E9E72" opacity="0.92" />
        <path d="M8 15.5 12.5 20l7.5-9" stroke="#F3EEE5" strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      <path d="M40 222c-8-18 2-34 22-38" stroke="#C08A2E" strokeWidth="1.5" fill="none" opacity="0.4" strokeLinecap="round" />
      <path d="M300 68c10 4 18 12 22 24" stroke="#C08A2E" strokeWidth="1.5" fill="none" opacity="0.4" strokeLinecap="round" />
      <path d="M322 88l1.5 5.2-5.3-.8" stroke="#C08A2E" strokeWidth="1.5" fill="none" opacity="0.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Ilustración: tasas BCV y Binance convergiendo (dólar → bolívares). */
export function RatesArt() {
  const id = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 360 280" className="art" role="img" aria-label="Conversión BCV y Binance">
      <defs>
        <linearGradient id={`r-gold-${id}`} x1="60" y1="40" x2="300" y2="240" gradientUnits="userSpaceOnUse">
          <stop stopColor="#F6D78A" />
          <stop offset="1" stopColor="#C08A2E" />
        </linearGradient>
        <radialGradient id={`r-halo-${id}`} cx="0.5" cy="0.5" r="0.5">
          <stop stopColor="#F4D48A" stopOpacity="0.6" />
          <stop offset="1" stopColor="#F4D48A" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="180" cy="140" r="128" fill={`url(#r-halo-${id})`} />
      <circle cx="180" cy="140" r="104" fill="none" stroke="#C08A2E" strokeOpacity="0.22" strokeDasharray="2 7" />
      <g transform="translate(22 58) rotate(-6 112 35)">
        <rect width="224" height="70" rx="18" fill="#FFFDF8" stroke="#E7D9BE" />
        <circle cx="32" cy="35" r="17" fill="#1E9E72" opacity="0.14" />
        <path d="M25 35l5 5 9-11" stroke="#1E9E72" strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        <text x="58" y="30" fontFamily="Manrope, sans-serif" fontSize="9.5" fontWeight="700" fill="#8A7A5F" letterSpacing="1.6">BCV · OFICIAL</text>
        <text x="58" y="51" fontFamily="Fraunces, serif" fontSize="17" fill="#1A211D">Bs 948,46 / $</text>
      </g>
      <g transform="translate(114 152) rotate(5 112 35)">
        <rect width="224" height="70" rx="18" fill="#121815" />
        <circle cx="32" cy="35" r="17" fill="#F0B90B" opacity="0.2" />
        <path d="M32 26l7.5 9-7.5 9-7.5-9 7.5-9Z" fill="#F0B90B" />
        <text x="58" y="30" fontFamily="Manrope, sans-serif" fontSize="9.5" fontWeight="700" fill="#D9C9A7" letterSpacing="1.6">BINANCE · P2P</text>
        <text x="58" y="51" fontFamily="Fraunces, serif" fontSize="17" fill="#FBF3E2">Bs 1.090,50 / USDT</text>
      </g>
      <g transform="translate(162 112)">
        <circle cx="18" cy="18" r="18" fill={`url(#r-gold-${id})`} />
        <path d="M13 24l5-12 5 12M14.5 20h7" stroke="#2A1B08" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      </g>
      <path d="M84 140c10 14 22 22 38 26" stroke="#C08A2E" strokeWidth="1.5" fill="none" strokeDasharray="3 5" />
      <path d="M270 142c-10 10-20 16-34 20" stroke="#C08A2E" strokeWidth="1.5" fill="none" strokeDasharray="3 5" />
      <g transform="translate(60 216)">
        <circle cx="9" cy="9" r="9" fill="#C08A2E" opacity="0.2" />
        <circle cx="9" cy="9" r="3.5" fill="#C08A2E" />
      </g>
      <g transform="translate(280 42)">
        <path d="M0 10 10 0l10 10M10 0v20" stroke="#C08A2E" strokeWidth="1.6" fill="none" strokeLinecap="round" />
      </g>
    </svg>
  );
}

/** Orbe del asistente: esfera dorada con anillos orbitales (se anima con CSS). */
export function ChatOrb({ size = 132 }: { size?: number }) {
  const id = useId().replace(/:/g, '');
  return (
    <div className="chat-orb" style={{ width: size, height: size }} aria-hidden="true">
      <svg viewBox="0 0 140 140" width={size} height={size}>
        <defs>
          <radialGradient id={`o-core-${id}`} cx="0.35" cy="0.3" r="0.75">
            <stop stopColor="#FFF6DD" />
            <stop offset="0.35" stopColor="#F1C96F" />
            <stop offset="0.75" stopColor="#C99335" />
            <stop offset="1" stopColor="#8C5E17" />
          </radialGradient>
          <radialGradient id={`o-glow-${id}`} cx="0.5" cy="0.5" r="0.5">
            <stop stopColor="#F4D48A" stopOpacity="0.85" />
            <stop offset="1" stopColor="#F4D48A" stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle cx="70" cy="70" r="68" fill={`url(#o-glow-${id})`} />
        <ellipse cx="70" cy="70" rx="62" ry="24" fill="none" stroke="#C08A2E" strokeOpacity="0.5" strokeWidth="1.4" transform="rotate(-24 70 70)" />
        <ellipse cx="70" cy="70" rx="58" ry="20" fill="none" stroke="#C08A2E" strokeOpacity="0.32" strokeWidth="1.2" transform="rotate(38 70 70)" />
        <circle cx="70" cy="70" r="32" fill={`url(#o-core-${id})`} />
        <ellipse cx="60" cy="58" rx="12" ry="7" fill="#FFFFFF" opacity="0.5" transform="rotate(-28 60 58)" />
        <path d="M70 50l4.2 11.3L86 65l-11.8 3.7L70 80l-4.2-11.3L54 65l11.8-3.7L70 50Z" fill="#2A1B08" opacity="0.82" />
        <circle cx="116" cy="38" r="4" fill="#F6D78A" />
        <circle cx="20" cy="96" r="2.6" fill="#D9A441" />
        <circle cx="104" cy="118" r="2.2" fill="#C08A2E" opacity="0.8" />
      </svg>
    </div>
  );
}

/** Arte para la tarjeta de 4R3S Inventory (puente POS). */
export function PosBridgeArt() {
  const id = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 260 150" className="art art--pos" role="img" aria-label="Puente con 4R3S Inventory">
      <defs>
        <linearGradient id={`p-gold-${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#F6D78A" />
          <stop offset="1" stopColor="#C08A2E" />
        </linearGradient>
      </defs>
      <circle cx="130" cy="75" r="66" fill="#F4D48A" opacity="0.22" />
      <g transform="translate(12 36)">
        <rect width="92" height="78" rx="16" fill="#101613" />
        <rect x="12" y="14" width="68" height="34" rx="6" fill="#1E9E72" opacity="0.26" />
        <path d="M22 38l10-10 8 2 6 6 10-12 8 4" stroke="#7BE0B4" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        <rect x="12" y="56" width="30" height="5" rx="2.5" fill="#F4D48A" opacity="0.7" />
        <rect x="12" y="65" width="46" height="4" rx="2" fill="#F4D48A" opacity="0.3" />
        <circle cx="72" cy="62" r="9" fill={`url(#p-gold-${id})`} />
        <path d="M68.5 62l2.5 2.5 4.5-5" stroke="#2A1B08" strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      <g transform="translate(158 36)">
        <rect width="92" height="78" rx="16" fill="#FFFDF8" stroke="#E7D9BE" />
        <circle cx="46" cy="34" r="17" fill={`url(#p-gold-${id})`} />
        <path d="M39 39l7-13 7 13M41.5 34.5h9" stroke="#2A1B08" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        <rect x="22" y="60" width="48" height="5" rx="2.5" fill="#1E9E72" opacity="0.55" />
      </g>
      <path d="M102 75h58" stroke={`url(#p-gold-${id})`} strokeWidth="2" strokeDasharray="4 5" strokeLinecap="round" />
      <circle cx="131" cy="75" r="12" fill={`url(#p-gold-${id})`} />
      <path d="M126 75h10M132 71l4 4-4 4" stroke="#2A1B08" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Icono ilustrado para estados vacíos / onboarding en tarjetas. */
export function CoinBadge({ size = 44 }: { size?: number }) {
  const id = useId().replace(/:/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={`cb-${id}`} x1="4" y1="4" x2="44" y2="44" gradientUnits="userSpaceOnUse">
          <stop stopColor="#F6D78A" />
          <stop offset="1" stopColor="#B47E24" />
        </linearGradient>
      </defs>
      <circle cx="24" cy="24" r="22" fill={`url(#cb-${id})`} />
      <circle cx="24" cy="24" r="17.5" fill="none" stroke="#7A4E10" strokeOpacity="0.4" />
      <path d="M24 12l3.4 7.6L35 23l-7.6 3.4L24 34l-3.4-7.6L13 23l7.6-3.4L24 12Z" fill="#2A1B08" />
    </svg>
  );
}
