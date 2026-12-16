import { useState } from 'react';
import type { AspectRatio, PromptCase } from '../types/case';
import { track } from '../lib/track';

const ASPECT_CLASS: Record<AspectRatio, string> = {
  '1:1': 'aspect-square',
  '3:4': 'aspect-[3/4]',
  '4:3': 'aspect-[4/3]',
  '16:9': 'aspect-video',
  '9:16': 'aspect-[9/16]',
};

interface CaseArtworkProps {
  item: PromptCase;
  alt: string;
  className?: string;
  priority?: boolean;
}

function SvgEditorialArtwork({ preset, title }: { preset: string; title: string }) {
  switch (preset) {
    case 'typo-shanhai':
      return (
        <svg viewBox="0 0 600 800" className="w-full h-full block" role="img" aria-label={title}>
          <rect width="600" height="800" fill="#F5F1E8" />
          <g stroke="#D9D2C5" strokeWidth="1">
            <line x1="60" y1="0" x2="60" y2="800" />
            <line x1="300" y1="0" x2="300" y2="800" />
            <line x1="540" y1="0" x2="540" y2="800" />
            <line x1="0" y1="120" x2="600" y2="120" />
            <line x1="0" y1="420" x2="600" y2="420" />
            <line x1="0" y1="680" x2="600" y2="680" />
          </g>
          <rect x="60" y="60" width="12" height="58" fill="#C9372C" />
          <text x="86" y="84" fill="#18181B" fontSize="16" fontFamily="monospace" letterSpacing="2">SHAN HAI TYPE SPECIMEN</text>
          <text x="86" y="108" fill="#71717A" fontSize="13" fontFamily="monospace">WEIGHT 400 — 700 · NB3 VECTOR SVG</text>
          <text x="60" y="340" fill="#18181B" fontSize="170" fontWeight="700" fontFamily="serif">山海</text>
          <text x="330" y="575" fill="#C9372C" fontSize="165" fontWeight="700" fontFamily="serif">纪</text>
          <circle cx="185" cy="515" r="88" fill="none" stroke="#18181B" strokeWidth="1.5" strokeDasharray="6 6" />
          <circle cx="185" cy="515" r="42" fill="#18181B" />
          <circle cx="185" cy="515" r="14" fill="#F5F1E8" />
          <line x1="60" y1="680" x2="540" y2="680" stroke="#18181B" strokeWidth="2" />
          <text x="60" y="725" fill="#18181B" fontSize="22" fontFamily="monospace" fontWeight="600">2026 EDITION</text>
          <text x="390" y="725" fill="#71717A" fontSize="14" fontFamily="monospace">C2PA · LAYERED</text>
        </svg>
      );

    case 'stickers-coffee':
      return (
        <svg viewBox="0 0 600 600" className="w-full h-full block" role="img" aria-label={title}>
          <defs>
            <pattern id="checker-coffee" width="24" height="24" patternUnits="userSpaceOnUse">
              <rect width="24" height="24" fill="#F4F4F5" />
              <rect width="12" height="12" fill="#EAEAEF" />
              <rect x="12" y="12" width="12" height="12" fill="#EAEAEF" />
            </pattern>
          </defs>
          <rect width="600" height="600" fill="url(#checker-coffee)" />
          {/* Sticker 1: Pour-over kettle */}
          <g transform="translate(68 62) rotate(-5)">
            <rect x="0" y="0" width="200" height="200" rx="34" fill="#FFFFFF" stroke="#E4E4E7" strokeWidth="2" />
            <path d="M55 135 L70 72 L130 72 L145 135 Z" fill="#18181B" />
            <path d="M135 88 C165 88 168 122 142 124" fill="none" stroke="#18181B" strokeWidth="10" strokeLinecap="round" />
            <path d="M62 118 C36 105 32 82 22 72" fill="none" stroke="#18181B" strokeWidth="8" strokeLinecap="round" />
            <rect x="82" y="54" width="36" height="14" rx="7" fill="#F5C400" />
            <text x="100" y="172" textAnchor="middle" fill="#18181B" fontSize="15" fontWeight="700" fontFamily="monospace">POUR OVER</text>
          </g>
          {/* Sticker 2: Sleepy Cat Barista */}
          <g transform="translate(322 52) rotate(4)">
            <rect x="0" y="0" width="215" height="210" rx="36" fill="#FFFFFF" stroke="#E4E4E7" strokeWidth="2" />
            <circle cx="108" cy="96" r="52" fill="#F5C400" stroke="#18181B" strokeWidth="5" />
            <polygon points="66,68 74,34 98,54" fill="#F5C400" stroke="#18181B" strokeWidth="5" strokeLinejoin="round" />
            <polygon points="150,68 142,34 118,54" fill="#F5C400" stroke="#18181B" strokeWidth="5" strokeLinejoin="round" />
            <path d="M84 96 Q92 104 100 96 M116 96 Q124 104 132 96" fill="none" stroke="#18181B" strokeWidth="4" strokeLinecap="round" />
            <circle cx="108" cy="108" r="4" fill="#18181B" />
            <rect x="74" y="138" width="68" height="32" rx="6" fill="#18181B" />
            <text x="108" y="159" textAnchor="middle" fill="#F5C400" fontSize="13" fontWeight="700" fontFamily="monospace">CAT CAFÉ</text>
          </g>
          {/* Sticker 3: Slow Brew Ribbon */}
          <g transform="translate(64 330) rotate(3)">
            <rect x="0" y="0" width="235" height="185" rx="30" fill="#FFFFFF" stroke="#E4E4E7" strokeWidth="2" />
            <rect x="26" y="42" width="183" height="100" rx="16" fill="#18181B" />
            <rect x="34" y="50" width="167" height="84" rx="10" fill="none" stroke="#F5C400" strokeWidth="2" />
            <text x="117" y="88" textAnchor="middle" fill="#FFFFFF" fontSize="24" fontWeight="700" fontFamily="sans-serif">SLOW BREW</text>
            <text x="117" y="116" textAnchor="middle" fill="#F5C400" fontSize="13" fontFamily="monospace">SINGLE ORIGIN · 93°C</text>
          </g>
          {/* Sticker 4: Matcha Cup */}
          <g transform="translate(335 316) rotate(-6)">
            <rect x="0" y="0" width="205" height="205" rx="34" fill="#FFFFFF" stroke="#E4E4E7" strokeWidth="2" />
            <rect x="52" y="76" width="90" height="72" rx="14" fill="#2E5A44" stroke="#18181B" strokeWidth="5" />
            <path d="M142 92 C164 92 164 130 142 130" fill="none" stroke="#18181B" strokeWidth="6" />
            <ellipse cx="97" cy="76" rx="45" ry="12" fill="#84B88E" stroke="#18181B" strokeWidth="4" />
            <path d="M84 48 Q90 36 84 26 M108 46 Q114 34 108 24" fill="none" stroke="#71717A" strokeWidth="4" strokeLinecap="round" />
            <text x="102" y="180" textAnchor="middle" fill="#18181B" fontSize="14" fontWeight="700" fontFamily="monospace">OAT MATCHA</text>
          </g>
        </svg>
      );

    case 'character-courier':
      return (
        <svg viewBox="0 0 800 600" className="w-full h-full block" role="img" aria-label={title}>
          <rect width="800" height="600" fill="#F4F5F7" />
          <g stroke="#E2E5EC" strokeWidth="1">
            {[100, 200, 300, 400, 500].map((y) => (
              <line key={y} x1="40" y1={y} x2="660" y2={y} />
            ))}
          </g>
          <text x="48" y="56" fill="#18181B" fontSize="20" fontWeight="700" fontFamily="monospace">CHARACTER TURNAROUND · COURIER 07</text>
          <text x="48" y="80" fill="#71717A" fontSize="13" fontFamily="monospace">FRONT / SIDE / BACK ORTHOGRAPHIC SHEET</text>
          {/* Three orthographic silhouettes */}
          {[
            { x: 150, label: 'FRONT' },
            { x: 350, label: 'SIDE' },
            { x: 550, label: 'BACK' },
          ].map((view, idx) => (
            <g key={view.label} transform={`translate(${view.x}, 135)`}>
              {/* Head + visor */}
              <circle cx="0" cy="42" r="28" fill="#18181B" />
              {idx === 0 && <rect x="-22" y="32" width="44" height="14" rx="7" fill="#F5C400" />}
              {idx === 1 && <rect x="6" y="32" width="24" height="14" rx="7" fill="#F5C400" />}
              {idx === 2 && <rect x="-18" y="38" width="36" height="8" rx="4" fill="#52525B" />}
              {/* Ochre Parka */}
              <path d="M-44 82 L44 82 L54 225 L-54 225 Z" rx="12" fill="#D99B26" stroke="#18181B" strokeWidth="4" strokeLinejoin="round" />
              {idx === 2 && <rect x="-32" y="96" width="64" height="106" rx="10" fill="#27272A" stroke="#18181B" strokeWidth="3" />}
              {idx === 0 && <line x1="0" y1="82" x2="0" y2="225" stroke="#18181B" strokeWidth="3" />}
              {idx === 1 && <rect x="-46" y="102" width="30" height="96" rx="8" fill="#27272A" stroke="#18181B" strokeWidth="3" />}
              {/* Legs */}
              <rect x="-30" y="225" width="22" height="125" rx="6" fill="#27272A" />
              <rect x="8" y="225" width="22" height="125" rx="6" fill="#27272A" />
              <rect x="-36" y="344" width="32" height="16" rx="6" fill="#18181B" />
              <rect x="6" y="344" width="32" height="16" rx="6" fill="#18181B" />
              <text x="0" y="395" textAnchor="middle" fill="#52525B" fontSize="13" fontFamily="monospace" fontWeight="600">{view.label}</text>
            </g>
          ))}
          {/* Color swatches */}
          <g transform="translate(690 130)">
            <text x="0" y="0" fill="#71717A" fontSize="11" fontFamily="monospace">PALETTE</text>
            {[
              { c: '#D99B26', n: 'OCHRE' },
              { c: '#27272A', n: 'SLATE' },
              { c: '#F5C400', n: 'VISOR' },
              { c: '#18181B', n: 'INK' },
            ].map((sw, i) => (
              <g key={sw.n} transform={`translate(0, ${20 + i * 72})`}>
                <rect width="64" height="42" rx="6" fill={sw.c} />
                <text x="0" y="58" fill="#52525B" fontSize="10" fontFamily="monospace">{sw.n}</text>
              </g>
            ))}
          </g>
        </svg>
      );

    case 'photo-monochrome':
      return (
        <svg viewBox="0 0 600 800" className="w-full h-full block" role="img" aria-label={title}>
          <rect width="600" height="800" fill="#141416" />
          <polygon points="0,0 440,0 180,800 0,800" fill="#262629" />
          <polygon points="210,0 520,0 260,800 50,800" fill="#EAEAE8" />
          {/* Architectural steps */}
          <g fill="#18181B">
            <rect x="0" y="560" width="600" height="44" />
            <rect x="60" y="516" width="540" height="44" />
            <rect x="120" y="472" width="480" height="44" />
            <rect x="180" y="428" width="420" height="44" />
            <rect x="240" y="384" width="360" height="44" />
            <rect x="300" y="340" width="300" height="44" />
          </g>
          {/* Solitary silhouette */}
          <circle cx="290" cy="274" r="18" fill="#09090B" />
          <path d="M268 296 L312 296 L318 378 L262 378 Z" fill="#09090B" />
          <line x1="278" y1="378" x2="270" y2="428" stroke="#09090B" strokeWidth="12" strokeLinecap="round" />
          <line x1="302" y1="378" x2="314" y2="428" stroke="#09090B" strokeWidth="12" strokeLinecap="round" />
          <text x="36" y="758" fill="#A1A1AA" fontSize="13" fontFamily="monospace" letterSpacing="2">ILFORD HP5 400 · HASSELBLAD 80MM</text>
        </svg>
      );

    case 'iso-ramen':
      return (
        <svg viewBox="0 0 600 600" className="w-full h-full block" role="img" aria-label={title}>
          <rect width="600" height="600" fill="#1E242E" />
          {/* Isometric floor slab */}
          <polygon points="300,150 520,275 300,400 80,275" fill="#2D3542" stroke="#475569" strokeWidth="2" />
          <polygon points="80,275 300,400 300,432 80,307" fill="#171C24" />
          <polygon points="520,275 300,400 300,432 520,307" fill="#232A36" />
          {/* Left interior wall */}
          <polygon points="300,150 110,258 110,120 300,24" fill="#3B2F2A" stroke="#574740" strokeWidth="2" />
          {/* Right interior wall */}
          <polygon points="300,150 490,258 490,120 300,24" fill="#2B2421" stroke="#4A3F3A" strokeWidth="2" />
          {/* Warm glowing kitchen window */}
          <polygon points="155,152 275,88 275,160 155,224" fill="#F59E0B" opacity="0.92" />
          <polygon points="170,156 260,108 260,152 170,200" fill="#FEF3C7" />
          {/* Red Noren curtains */}
          {[0, 1, 2].map((i) => (
            <polygon
              key={i}
              points={`${160 + i * 38},${148 - i * 20} ${190 + i * 38},${132 - i * 20} ${190 + i * 38},${166 - i * 20} ${160 + i * 38},${182 - i * 20}`}
              fill="#C9372C"
            />
          ))}
          {/* Ramen counter */}
          <polygon points="165,256 320,170 360,192 205,278" fill="#D4A373" />
          <polygon points="205,278 360,192 360,236 205,322" fill="#9C6644" />
          {/* Bowls & steam */}
          <ellipse cx="245" cy="236" rx="16" ry="9" fill="#FFFFFF" />
          <ellipse cx="295" cy="208" rx="16" ry="9" fill="#FFFFFF" />
          {/* Vending machine outside */}
          <polygon points="410,220 456,246 456,315 410,289" fill="#E4E4E7" />
          <polygon points="456,246 480,232 480,301 456,315" fill="#A1A1AA" />
          <rect x="418" y="236" width="28" height="36" fill="#38BDF8" transform="skewY(28)" />
          {/* Glowing paper lantern */}
          <circle cx="382" cy="148" r="18" fill="#EF4444" />
          <text x="382" y="154" textAnchor="middle" fill="#FFF" fontSize="14" fontWeight="700">麺</text>
          <text x="40" y="556" fill="#94A3B8" fontSize="13" fontFamily="monospace">ISOMETRIC CUTAWAY · MIDNIGHT TOKYO RAMEN</text>
        </svg>
      );

    case 'meme-monday':
      return (
        <svg viewBox="0 0 600 600" className="w-full h-full block" role="img" aria-label={title}>
          <rect width="600" height="600" fill="#FAF6ED" />
          <text x="300" y="44" textAnchor="middle" fill="#18181B" fontSize="18" fontWeight="700" fontFamily="monospace">MONDAY 09:00 REBOOT PROTOCOL</text>
          {/* 4 comic panels */}
          {[
            { x: 30, y: 66, title: '01 · 0% BATTERY', bg: '#F4F4F5', badge: 'Zzz...' },
            { x: 310, y: 66, title: '02 · DOUBLE ESPRESSO', bg: '#FEF9C3', badge: 'POUR!' },
            { x: 30, y: 332, title: '03 · SYSTEM ONLINE', bg: '#F5C400', badge: '100%!' },
            { x: 310, y: 332, title: '04 · 47 TABS OPEN', bg: '#E4E4E7', badge: 'BUSY' },
          ].map((p, idx) => (
            <g key={p.title} transform={`translate(${p.x}, ${p.y})`}>
              <rect width="260" height="240" fill={p.bg} stroke="#18181B" strokeWidth="4" />
              <rect x="0" y="0" width="260" height="32" fill="#18181B" />
              <text x="12" y="21" fill="#FFFFFF" fontSize="12" fontFamily="monospace" fontWeight="700">{p.title}</text>
              {/* Minimalist cat character */}
              <circle cx="130" cy="136" r="44" fill="#FFFFFF" stroke="#18181B" strokeWidth="4" />
              <polygon points="94,108 100,76 122,96" fill="#FFFFFF" stroke="#18181B" strokeWidth="4" strokeLinejoin="round" />
              <polygon points="166,108 160,76 138,96" fill="#FFFFFF" stroke="#18181B" strokeWidth="4" strokeLinejoin="round" />
              {idx === 0 && (
                <>
                  <line x1="108" y1="136" x2="122" y2="136" stroke="#18181B" strokeWidth="4" />
                  <line x1="138" y1="136" x2="152" y2="136" stroke="#18181B" strokeWidth="4" />
                </>
              )}
              {idx === 1 && (
                <>
                  <circle cx="114" cy="134" r="5" fill="#18181B" />
                  <circle cx="146" cy="134" r="5" fill="#18181B" />
                  <rect x="172" y="138" width="44" height="50" rx="6" fill="#18181B" />
                </>
              )}
              {idx === 2 && (
                <>
                  <circle cx="114" cy="134" r="10" fill="#18181B" />
                  <circle cx="146" cy="134" r="10" fill="#18181B" />
                  <circle cx="114" cy="134" r="4" fill="#F5C400" />
                  <circle cx="146" cy="134" r="4" fill="#F5C400" />
                </>
              )}
              {idx === 3 && (
                <>
                  <circle cx="114" cy="134" r="7" fill="#18181B" />
                  <circle cx="146" cy="134" r="7" fill="#18181B" />
                  <rect x="44" y="176" width="172" height="36" fill="#18181B" />
                  <text x="130" y="199" textAnchor="middle" fill="#F5C400" fontSize="12" fontFamily="monospace">47 BROWSER TABS</text>
                </>
              )}
              <rect x="184" y="44" width="64" height="26" rx="6" fill="#FFFFFF" stroke="#18181B" strokeWidth="2.5" />
              <text x="216" y="61" textAnchor="middle" fill="#18181B" fontSize="11" fontWeight="700" fontFamily="monospace">{p.badge}</text>
            </g>
          ))}
        </svg>
      );

    case 'poster-riso':
      return (
        <svg viewBox="0 0 600 800" className="w-full h-full block" role="img" aria-label={title}>
          <rect width="600" height="800" fill="#F7F3E9" />
          {/* Two-tone risograph overprint shapes */}
          <circle cx="240" cy="430" r="185" fill="#F2B705" opacity="0.9" />
          <circle cx="355" cy="455" r="175" fill="#1D4ED8" opacity="0.82" style={{ mixBlendMode: 'multiply' }} />
          <rect x="64" y="68" width="472" height="12" fill="#1D4ED8" />
          <text x="64" y="148" fill="#1D4ED8" fontSize="58" fontWeight="800" fontFamily="sans-serif" letterSpacing="-2">KYOTO AUTUMN</text>
          <text x="64" y="212" fill="#18181B" fontSize="64" fontWeight="800" fontFamily="sans-serif" letterSpacing="-2">JAZZ 2026</text>
          {/* Abstract saxophone geometry */}
          <path d="M265 260 L265 510 C265 580 385 580 385 495 L385 450" fill="none" stroke="#F7F3E9" strokeWidth="26" strokeLinecap="round" />
          <circle cx="385" cy="435" r="34" fill="#F7F3E9" />
          <line x1="64" y1="688" x2="536" y2="688" stroke="#18181B" strokeWidth="2" />
          <text x="64" y="726" fill="#1D4ED8" fontSize="15" fontFamily="monospace" fontWeight="700">RISOGRAPH 2-INK OVERPRINT · COBALT + MUSTARD</text>
          <text x="64" y="752" fill="#52525B" fontSize="13" fontFamily="monospace">NOV 14–16 · KYOTO CONCERT HALL</text>
        </svg>
      );

    case 'product-matcha':
      return (
        <svg viewBox="0 0 800 600" className="w-full h-full block" role="img" aria-label={title}>
          <rect width="800" height="600" fill="#1C1E21" />
          <polygon points="0,395 800,395 800,600 0,600" fill="#272A2E" />
          {/* Soft side light cone */}
          <polygon points="0,0 380,0 620,600 0,600" fill="#FFFFFF" opacity="0.04" />
          {/* Cylindrical matte-black matcha tin */}
          <ellipse cx="380" cy="430" rx="115" ry="26" fill="#0A0A0B" opacity="0.7" />
          <rect x="280" y="170" width="200" height="255" rx="18" fill="#141416" stroke="#3F3F46" strokeWidth="2" />
          <ellipse cx="380" cy="172" rx="100" ry="22" fill="#27272A" stroke="#52525B" strokeWidth="2" />
          <rect x="304" y="236" width="152" height="120" fill="none" stroke="#D4AF37" strokeWidth="1.5" />
          <text x="380" y="276" textAnchor="middle" fill="#D4AF37" fontSize="13" fontFamily="monospace" letterSpacing="3">UJI · KYOTO</text>
          <text x="380" y="312" textAnchor="middle" fill="#F4F4F5" fontSize="22" fontWeight="700" fontFamily="serif">FIRST HARVEST</text>
          <text x="380" y="338" textAnchor="middle" fill="#84B88E" fontSize="12" fontFamily="monospace">CEREMONIAL MATCHA</text>
          {/* Matcha powder mound */}
          <path d="M510 432 Q565 375 620 432 Z" fill="#4D7C4F" />
          <path d="M532 432 Q565 392 598 432 Z" fill="#65A367" />
          <text x="48" y="556" fill="#A1A1AA" fontSize="13" fontFamily="monospace">STUDIO PACKAGING MOCKUP · NANO BANANA PRO</text>
        </svg>
      );

    case 'pattern-midcentury':
      return (
        <svg viewBox="0 0 600 600" className="w-full h-full block" role="img" aria-label={title}>
          <rect width="600" height="600" fill="#F2ECE1" />
          {[0, 200, 400].map((y) =>
            [0, 200, 400].map((x) => (
              <g key={`${x}-${y}`} transform={`translate(${x}, ${y})`}>
                <path d="M20 180 L20 90 A80 80 0 0 1 180 90 L180 180 Z" fill="#D99B26" />
                <path d="M100 180 L100 100 A80 80 0 0 1 180 180 Z" fill="#264653" />
                <circle cx="62" cy="142" r="24" fill="#F2ECE1" />
                <path d="M140 28 Q168 48 140 76 Q112 48 140 28 Z" fill="#2A9D8F" />
              </g>
            )),
          )}
        </svg>
      );

    case 'typo-neon-arch':
      return (
        <svg viewBox="0 0 800 600" className="w-full h-full block" role="img" aria-label={title}>
          <rect width="800" height="600" fill="#121318" />
          <rect x="76" y="76" width="648" height="448" rx="18" fill="#1A1C23" stroke="#2F3340" strokeWidth="3" />
          <rect x="108" y="108" width="584" height="384" rx="10" fill="none" stroke="#F5C400" strokeWidth="3" />
          <text x="400" y="295" textAnchor="middle" fill="#FFFBEB" fontSize="124" fontWeight="700" fontFamily="serif" letterSpacing="12">夜市奇谭</text>
          <line x1="168" y1="348" x2="632" y2="348" stroke="#F5C400" strokeWidth="2" />
          <text x="400" y="405" textAnchor="middle" fill="#F5C400" fontSize="28" fontWeight="700" fontFamily="monospace" letterSpacing="10">NIGHT MARKET · NB3</text>
          <text x="400" y="454" textAnchor="middle" fill="#71717A" fontSize="13" fontFamily="monospace">MULTILINGUAL TYPOGRAPHY RENDERING BENCHMARK</text>
        </svg>
      );

    case 'character-vinyl':
      return (
        <svg viewBox="0 0 600 600" className="w-full h-full block" role="img" aria-label={title}>
          <rect width="600" height="600" fill="#ECEEF2" />
          <ellipse cx="300" cy="495" rx="132" ry="26" fill="#CBD5E1" />
          {/* Astronaut Bear Vinyl Body */}
          <rect x="215" y="280" width="170" height="175" rx="58" fill="#FFFFFF" stroke="#18181B" strokeWidth="6" />
          <circle cx="206" cy="340" r="34" fill="#FFFFFF" stroke="#18181B" strokeWidth="6" />
          <circle cx="394" cy="340" r="34" fill="#FFFFFF" stroke="#18181B" strokeWidth="6" />
          <rect x="234" y="428" width="52" height="58" rx="22" fill="#FFFFFF" stroke="#18181B" strokeWidth="6" />
          <rect x="314" y="428" width="52" height="58" rx="22" fill="#FFFFFF" stroke="#18181B" strokeWidth="6" />
          {/* Yellow Helmet */}
          <circle cx="222" cy="146" r="32" fill="#F5C400" stroke="#18181B" strokeWidth="6" />
          <circle cx="378" cy="146" r="32" fill="#F5C400" stroke="#18181B" strokeWidth="6" />
          <circle cx="300" cy="215" r="102" fill="#F5C400" stroke="#18181B" strokeWidth="6" />
          <rect x="226" y="164" width="148" height="96" rx="46" fill="#18181B" />
          <circle cx="272" cy="210" r="9" fill="#FFFFFF" />
          <circle cx="328" cy="210" r="9" fill="#FFFFFF" />
          <ellipse cx="300" cy="226" rx="12" ry="8" fill="#F5C400" />
          {/* Chest badge */}
          <rect x="270" y="328" width="60" height="44" rx="10" fill="#18181B" />
          <path d="M286 356 Q300 338 316 346" fill="none" stroke="#F5C400" strokeWidth="6" strokeLinecap="round" />
          <text x="300" y="556" textAnchor="middle" fill="#52525B" fontSize="13" fontFamily="monospace">MATTE VINYL COLLECTIBLE · BLIND BOX 01</text>
        </svg>
      );

    case 'iso-keyboard':
      return (
        <svg viewBox="0 0 800 450" className="w-full h-full block" role="img" aria-label={title}>
          <rect width="800" height="450" fill="#F8F9FA" />
          <g stroke="#E2E8F0" strokeWidth="1">
            {[90, 180, 270, 360].map((y) => <line key={y} x1="0" y1={y} x2="800" y2={y} />)}
            {[160, 320, 480, 640].map((x) => <line key={x} x1={x} y1="0" x2={x} y2="450" />)}
          </g>
          {/* Exploded layers */}
          <polygon points="200,320 560,260 630,315 270,375" fill="#27272A" stroke="#18181B" strokeWidth="2" />
          <polygon points="200,248 560,188 630,243 270,303" fill="#D4AF37" opacity="0.88" stroke="#18181B" strokeWidth="2" />
          <polygon points="200,170 560,110 630,165 270,225" fill="#FFFFFF" stroke="#18181B" strokeWidth="2" />
          {/* Keycaps */}
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <rect
              key={i}
              x={245 + i * 52}
              y={148 - i * 8}
              width="34"
              height="24"
              rx="4"
              fill={i === 5 ? '#F5C400' : '#18181B'}
              transform={`skewY(-9)`}
            />
          ))}
          <text x="48" y="64" fill="#18181B" fontSize="20" fontWeight="700" fontFamily="monospace">65% ANODIZED KEYBOARD · EXPLODED CAD</text>
          <text x="48" y="410" fill="#64748B" fontSize="12" fontFamily="monospace">01 KEYCAPS · 02 BRASS PLATE · 03 CNC ALUMINUM CASE</text>
        </svg>
      );

    default:
      // Clean editorial graphic print tailored to each remaining preset
      return (
        <GenericEditorialPrint preset={preset} title={title} />
      );
  }
}

const PRESET_THEMES: Record<
  string,
  { bg: string; fg: string; accent: string; sub: string; code: string; label: string }
> = {
  'scene-nordic': {
    bg: '#EFECE6',
    fg: '#1C1917',
    accent: '#C28E4E',
    sub: '#78716C',
    code: '16:9 · 4K · INTERIOR',
    label: 'COPENHAGEN 08:00',
  },
  'portrait-window': {
    bg: '#E8E4DC',
    fg: '#18181B',
    accent: '#4A6B62',
    sub: '#57534E',
    code: '3:4 · FUJI 400H',
    label: 'WINDOW LIGHT STUDY',
  },
  'photo-iceland': {
    bg: '#181B20',
    fg: '#F4F4F5',
    accent: '#E09F3E',
    sub: '#94A3B8',
    code: '16:9 · LEICA 28MM',
    label: 'BASALT TIDE',
  },
  'scifi-solarpunk': {
    bg: '#F3E3CF',
    fg: '#1F2937',
    accent: '#0F766E',
    sub: '#7C2D12',
    code: '16:9 · SOLARPUNK',
    label: 'WIND-SAIL ARK',
  },
  'illus-botanical': {
    bg: '#F6F2E7',
    fg: '#292524',
    accent: '#CA8A04',
    sub: '#57534E',
    code: '3:4 · WATERCOLOR',
    label: 'GINKGO BILOBA',
  },
  'scene-bookshop': {
    bg: '#1E2530',
    fg: '#FEF3C7',
    accent: '#F59E0B',
    sub: '#94A3B8',
    code: '9:16 · TWILIGHT',
    label: 'PAPER & TEA',
  },
  'meme-logo-paradox': {
    bg: '#F5C400',
    fg: '#18181B',
    accent: '#FFFFFF',
    sub: '#27272A',
    code: '4:3 · VISUAL PUN',
    label: 'MAKE IT POP, YET SUBTLE',
  },
  'poster-camera-info': {
    bg: '#F4F1EA',
    fg: '#18181B',
    accent: '#C9372C',
    sub: '#52525B',
    code: '3:4 · INFOGRAPHIC',
    label: 'RANGEFINDER 1964',
  },
  'typo-solstice': {
    bg: '#16213E',
    fg: '#F8FAFC',
    accent: '#93C5FD',
    sub: '#94A3B8',
    code: '1:1 · NB3 TYPE',
    label: '冬至 · SOLSTICE',
  },
  'stickers-astro': {
    bg: '#18181B',
    fg: '#FAFAFA',
    accent: '#F5C400',
    sub: '#A1A1AA',
    code: '1:1 · SVG LAYERED',
    label: 'OBSERVATORY KIT',
  },
  'scene-coastal-train': {
    bg: '#E0EEF8',
    fg: '#1E293B',
    accent: '#EA580C',
    sub: '#475569',
    code: '16:9 · GOLDEN HOUR',
    label: 'COASTAL CROSSING',
  },
};

function GenericEditorialPrint({ preset, title }: { preset: string; title: string }) {
  const theme = PRESET_THEMES[preset] || {
    bg: '#F4F4F5',
    fg: '#18181B',
    accent: '#F5C400',
    sub: '#71717A',
    code: 'NANO BANANA 3',
    label: 'VISUAL CASE',
  };

  return (
    <svg viewBox="0 0 600 450" className="w-full h-full block" role="img" aria-label={title}>
      <rect width="600" height="450" fill={theme.bg} />
      <g opacity="0.16" stroke={theme.fg} strokeWidth="1">
        <line x1="48" y1="0" x2="48" y2="450" />
        <line x1="552" y1="0" x2="552" y2="450" />
        <line x1="0" y1="90" x2="600" y2="90" />
        <line x1="0" y1="360" x2="600" y2="360" />
      </g>
      <circle cx="435" cy="215" r="108" fill={theme.accent} opacity="0.9" />
      <rect x="76" y="136" width="220" height="176" fill="none" stroke={theme.fg} strokeWidth="3" />
      <line x1="76" y1="224" x2="296" y2="224" stroke={theme.fg} strokeWidth="2" />
      <circle cx="186" cy="224" r="46" fill={theme.bg} stroke={theme.fg} strokeWidth="3" />
      <circle cx="186" cy="224" r="16" fill={theme.fg} />
      <text x="48" y="64" fill={theme.sub} fontSize="14" fontFamily="monospace" letterSpacing="2">
        {theme.code}
      </text>
      <text x="48" y="405" fill={theme.fg} fontSize="28" fontWeight="700" fontFamily="sans-serif">
        {theme.label}
      </text>
    </svg>
  );
}

/**
 * Resolve the WebP thumbnail variant for local images.
 *
 * Local hero images ship ~1MB originals; thumbs/ carries 320w/640w WebP
 * (10-40x smaller). Card grids load the 640w variant via srcset, the modal
 * (priority=true) keeps the original for full fidelity. Remote URLs are
 * returned untouched — they are already CDN-served source images.
 */
function artworkVariants(imageUrl: string): { src: string; srcSet?: string } {
  if (!imageUrl.startsWith('/images/')) return { src: imageUrl };
  const base = imageUrl.replace(/\.(jpe?g|png)$/i, '');
  return {
    src: `${base}-640.webp`.replace('/images/', '/images/thumbs/'),
    srcSet: [
      `${base}-320.webp`.replace('/images/', '/images/thumbs/') + ' 320w',
      `${base}-640.webp`.replace('/images/', '/images/thumbs/') + ' 640w',
      imageUrl + ' 1024w',
    ].join(', '),
  };
}

export function CaseArtwork({
  item,
  alt,
  className = '',
  priority = false,
  fill = false,
}: CaseArtworkProps & { fill?: boolean }) {
  const [imgFailed, setImgFailed] = useState(false);
  const frameClass = fill ? 'h-full' : ASPECT_CLASS[item.aspectRatio] || 'aspect-[4/3]';

  if (item.imageUrl && !imgFailed) {
    const { src, srcSet } = artworkVariants(item.imageUrl);
    return (
      <div className={`relative w-full overflow-hidden bg-zinc-100 dark:bg-zinc-900 ${frameClass} ${className}`}>
        <img
          src={priority ? item.imageUrl : src}
          srcSet={priority ? undefined : srcSet}
          sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 320px"
          alt={alt}
          width={item.width || 1024}
          height={item.height || 1024}
          loading={priority ? 'eager' : 'lazy'}
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => {
            setImgFailed(true);
            if (item.imageUrl) {
              track('broken_image', { id: item.id, url: item.imageUrl });
            }
          }}
          className="w-full h-full object-cover block"
        />
      </div>
    );
  }

  return (
    <div className={`relative w-full overflow-hidden bg-zinc-100 ${frameClass} ${className}`}>
      <SvgEditorialArtwork preset={item.artworkPreset || 'default'} title={alt} />
    </div>
  );
}
