/**
 * TEMPORÁRIO (public/images/temp/CREDITS.md): ilustração própria do horizonte de Cabo Verde.
 * Inline de propósito: sem pedido de rede nem descodificação de imagem, o LCP no telemóvel
 * passa a ser o título do hero. Substituir por fotografia final (next/image, AVIF, priority).
 */
export function HeroBackdrop({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden
      focusable="false"
      viewBox="0 0 1600 900"
      preserveAspectRatio="xMidYMid slice"
      className={className}
    >
      <defs>
        <linearGradient id="hero-ceu" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0B1B33" />
          <stop offset=".45" stopColor="#1261A0" />
          <stop offset=".72" stopColor="#68C5E8" />
          <stop offset=".86" stopColor="#F3B43F" />
          <stop offset="1" stopColor="#E6532D" />
        </linearGradient>
        <radialGradient id="hero-sol" cx=".68" cy=".68" r=".35">
          <stop offset="0" stopColor="#FFF4D6" stopOpacity=".95" />
          <stop offset=".25" stopColor="#F3B43F" stopOpacity=".55" />
          <stop offset="1" stopColor="#F3B43F" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="hero-mar" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1B7FA8" />
          <stop offset=".5" stopColor="#13294A" />
          <stop offset="1" stopColor="#0B1B33" />
        </linearGradient>
        <radialGradient id="hero-reflexo" cx=".5" cy="0" r="1">
          <stop offset="0" stopColor="#F3B43F" stopOpacity=".55" />
          <stop offset=".6" stopColor="#F3B43F" stopOpacity=".12" />
          <stop offset="1" stopColor="#F3B43F" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="1600" height="640" fill="url(#hero-ceu)" />
      <rect width="1600" height="640" fill="url(#hero-sol)" />
      <path
        fill="#24406A"
        opacity=".75"
        d="M0 600 L60 560 L120 575 L190 520 L250 548 L320 505 L380 540 L450 530 L520 575 L600 590 L640 640 L0 640 Z"
      />
      <path
        fill="#13294A"
        opacity=".9"
        d="M980 640 L1160 470 Q1188 446 1214 452 L1236 458 Q1262 450 1290 474 L1480 640 Z"
      />
      <path fill="#0F2240" d="M1160 640 L1250 560 L1274 552 L1360 640 Z" opacity=".6" />
      <path fill="#24406A" opacity=".65" d="M760 640 L800 615 L840 622 L880 640 Z" />
      <rect y="630" width="1600" height="270" fill="url(#hero-mar)" />
      <ellipse cx="1110" cy="640" rx="170" ry="230" fill="url(#hero-reflexo)" />
      <g stroke="#68C5E8" strokeOpacity=".35" strokeWidth="2" strokeLinecap="round">
        <path d="M120 700 h120 M340 742 h90 M600 690 h150 M880 760 h110 M1300 712 h140 M1420 790 h90 M240 830 h160" />
      </g>
      <g stroke="#FFF4D6" strokeOpacity=".5" strokeWidth="3" strokeLinecap="round">
        <path d="M1080 668 h70 M1100 700 h40 M1070 736 h90 M1108 772 h30" />
      </g>
    </svg>
  );
}
