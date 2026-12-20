'use client';

import React, { useId } from 'react';
import { cn } from '@/lib/utils';
import type { GraphicStylePreset, MedalGraphicKey } from '@/lib/awards-system';

interface MedalGraphicProps {
  graphicKey: MedalGraphicKey;
  stylePreset?: GraphicStylePreset;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  animated?: boolean;
  className?: string;
}

const SIZE_MAP: Record<NonNullable<MedalGraphicProps['size']>, string> = {
  xs: 'w-10 h-10',
  sm: 'w-14 h-14',
  md: 'w-20 h-20',
  lg: 'w-28 h-28',
  xl: 'w-36 h-36',
};

interface MetallicPalette {
  rimLight: string;
  rimMid: string;
  rimDark: string;
  faceTop: string;
  faceMid: string;
  faceBottom: string;
  ribbonLeft: string;
  ribbonRight: string;
  emblem: string;
  glow: string;
}

function getPalette(key: MedalGraphicKey, stylePreset: GraphicStylePreset): MetallicPalette {
  const isCrystal = stylePreset === 'crystal_prism';
  const isRoyal = stylePreset === 'royal_crest';

  switch (key) {
    case 'platinum_star':
    case 'platinum_crown':
      return {
        rimLight: '#F8FAFC',
        rimMid: isCrystal ? '#7DD3FC' : '#CBD5E1',
        rimDark: '#475569',
        faceTop: '#FFFFFF',
        faceMid: isCrystal ? '#BAE6FD' : '#E2E8F0',
        faceBottom: '#64748B',
        ribbonLeft: isRoyal ? '#1D4ED8' : '#0284C7',
        ribbonRight: '#0F172A',
        emblem: '#0284C7',
        glow: 'rgba(14, 165, 233, 0.35)',
      };
    case 'gold_medal':
    case 'trophy_month':
    case 'best_rate_crown':
      return {
        rimLight: '#FEF3C7',
        rimMid: '#F59E0B',
        rimDark: '#92400E',
        faceTop: '#FDE68A',
        faceMid: '#F59E0B',
        faceBottom: '#B45309',
        ribbonLeft: isRoyal ? '#7C2D12' : '#DC2626',
        ribbonRight: '#991B1B',
        emblem: '#78350F',
        glow: 'rgba(245, 158, 11, 0.42)',
      };
    case 'silver_medal':
    case 'trophy_week':
      return {
        rimLight: '#F8FAFC',
        rimMid: '#94A3B8',
        rimDark: '#475569',
        faceTop: '#F1F5F9',
        faceMid: '#CBD5E1',
        faceBottom: '#64748B',
        ribbonLeft: '#2563EB',
        ribbonRight: '#1E3A8A',
        emblem: '#334155',
        glow: 'rgba(148, 163, 184, 0.4)',
      };
    case 'bronze_medal':
      return {
        rimLight: '#FFEDD5',
        rimMid: '#D97706',
        rimDark: '#7C2D12',
        faceTop: '#FDBA74',
        faceMid: '#C2410C',
        faceBottom: '#7C2D12',
        ribbonLeft: '#0F766E',
        ribbonRight: '#115E59',
        emblem: '#FFF7ED',
        glow: 'rgba(194, 65, 12, 0.35)',
      };
    case 'rising_badge':
    case 'rising_star':
    case 'zero_dup_seal':
      return {
        rimLight: '#D1FAE5',
        rimMid: '#10B981',
        rimDark: '#065F46',
        faceTop: '#6EE7B7',
        faceMid: '#10B981',
        faceBottom: '#047857',
        ribbonLeft: '#0284C7',
        ribbonRight: '#0369A1',
        emblem: '#ECFDF5',
        glow: 'rgba(16, 185, 129, 0.35)',
      };
    case 'milestone_diamond':
      return {
        rimLight: '#E0E7FF',
        rimMid: '#6366F1',
        rimDark: '#312E81',
        faceTop: '#C7D2FE',
        faceMid: '#4F46E5',
        faceBottom: '#312E81',
        ribbonLeft: '#4338CA',
        ribbonRight: '#1E1B4B',
        emblem: '#FFFFFF',
        glow: 'rgba(99, 102, 241, 0.38)',
      };
    case 'quality_shield':
      return {
        rimLight: '#CCFBF1',
        rimMid: '#14B8A6',
        rimDark: '#115E59',
        faceTop: '#5EEAD4',
        faceMid: '#0D9488',
        faceBottom: '#134E4A',
        ribbonLeft: '#0F766E',
        ribbonRight: '#042F2E',
        emblem: '#F0FDFA',
        glow: 'rgba(20, 184, 166, 0.36)',
      };
    case 'satisfaction_star':
      return {
        rimLight: '#FEF08A',
        rimMid: '#EC4899',
        rimDark: '#9D174D',
        faceTop: '#FDE047',
        faceMid: '#F59E0B',
        faceBottom: '#DB2777',
        ribbonLeft: '#BE185D',
        ribbonRight: '#831843',
        emblem: '#FFFBEB',
        glow: 'rgba(236, 72, 153, 0.35)',
      };
    case 'consistent_flame':
      return {
        rimLight: '#FED7AA',
        rimMid: '#F97316',
        rimDark: '#9A3412',
        faceTop: '#FDBA74',
        faceMid: '#EA580C',
        faceBottom: '#9A3412',
        ribbonLeft: '#C2410C',
        ribbonRight: '#7C2D12',
        emblem: '#FFF7ED',
        glow: 'rgba(249, 115, 22, 0.38)',
      };
    default:
      return {
        rimLight: '#FFE4E6',
        rimMid: '#F43F5E',
        rimDark: '#9F1239',
        faceTop: '#FDA4AF',
        faceMid: '#E11D48',
        faceBottom: '#881337',
        ribbonLeft: '#475569',
        ribbonRight: '#1E293B',
        emblem: '#FFF1F2',
        glow: 'rgba(225, 29, 72, 0.25)',
      };
  }
}

export function MedalGraphic({
  graphicKey,
  stylePreset = 'classic_3d',
  size = 'md',
  animated = false,
  className,
}: MedalGraphicProps) {
  const uid = useId().replace(/:/g, '');
  const p = getPalette(graphicKey, stylePreset);
  const isTrophy = graphicKey === 'trophy_month' || graphicKey === 'trophy_week';
  const isShield = graphicKey === 'quality_shield' || graphicKey === 'zero_dup_seal';
  const isDiamond = graphicKey === 'milestone_diamond';

  return (
    <div
      className={cn(
        'relative inline-flex items-center justify-center select-none shrink-0',
        SIZE_MAP[size],
        animated && 'transition-transform duration-500 hover:scale-105',
        className
      )}
      style={{ filter: `drop-shadow(0 10px 16px ${p.glow})` }}
    >
      <svg viewBox="0 0 120 120" className="w-full h-full overflow-visible" aria-hidden="true">
        <defs>
          <linearGradient id={`rim-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={p.rimLight} />
            <stop offset="48%" stopColor={p.rimMid} />
            <stop offset="100%" stopColor={p.rimDark} />
          </linearGradient>
          <linearGradient id={`face-${uid}`} x1="15%" y1="5%" x2="85%" y2="95%">
            <stop offset="0%" stopColor={p.faceTop} />
            <stop offset="50%" stopColor={p.faceMid} />
            <stop offset="100%" stopColor={p.faceBottom} />
          </linearGradient>
          <linearGradient id={`sheen-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.65" />
            <stop offset="45%" stopColor="#FFFFFF" stopOpacity="0.12" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
          <linearGradient id={`ribL-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor={p.ribbonLeft} />
            <stop offset="100%" stopColor={p.ribbonRight} />
          </linearGradient>
        </defs>

        {isTrophy ? (
          <g>
            {/* 3D Trophy Handles */}
            <path
              d="M34 32 C16 32, 16 58, 36 62"
              fill="none"
              stroke={`url(#rim-${uid})`}
              strokeWidth="6"
              strokeLinecap="round"
            />
            <path
              d="M86 32 C104 32, 104 58, 84 62"
              fill="none"
              stroke={`url(#rim-${uid})`}
              strokeWidth="6"
              strokeLinecap="round"
            />
            {/* Pedestal Base */}
            <rect x="34" y="96" width="52" height="12" rx="4" fill="#1E293B" />
            <rect x="38" y="90" width="44" height="8" rx="3" fill={`url(#rim-${uid})`} />
            {/* Stem */}
            <path d="M52 72 L68 72 L72 90 L48 90 Z" fill={`url(#rim-${uid})`} />
            {/* Cup Body */}
            <path
              d="M30 22 H90 L84 58 C82 70, 72 78, 60 78 C48 78, 38 70, 36 58 Z"
              fill={`url(#face-${uid})`}
              stroke={`url(#rim-${uid})`}
              strokeWidth="3"
            />
            {/* Specular Cup Highlight */}
            <path
              d="M35 26 H58 L54 70 C45 68, 40 62, 39 54 Z"
              fill={`url(#sheen-${uid})`}
            />
            {/* Center Star */}
            <polygon
              points="60,33 64,44 76,44 66,51 70,62 60,55 50,62 54,51 44,44 56,44"
              fill="#FFFFFF"
              fillOpacity="0.92"
            />
            {/* Nameplate */}
            <rect x="44" y="99" width="32" height="6" rx="2" fill={p.faceTop} />
          </g>
        ) : isShield ? (
          <g>
            <path
              d="M60 10 L100 26 V58 C100 84, 82 100, 60 110 C38 100, 20 84, 20 58 V26 Z"
              fill={`url(#rim-${uid})`}
            />
            <path
              d="M60 16 L94 30 V57 C94 80, 78 94, 60 103 C42 94, 26 80, 26 57 V30 Z"
              fill={`url(#face-${uid})`}
            />
            <path
              d="M60 16 L94 30 V57 C94 64, 92 70, 89 75 L31 32 Z"
              fill={`url(#sheen-${uid})`}
            />
            {graphicKey === 'zero_dup_seal' ? (
              <path
                d="M44 60 L55 71 L78 46"
                fill="none"
                stroke="#FFFFFF"
                strokeWidth="7.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ) : (
              <polygon
                points="60,34 65,48 80,48 68,57 73,71 60,62 47,71 52,57 40,48 55,48"
                fill="#FFFFFF"
                fillOpacity="0.95"
              />
            )}
          </g>
        ) : isDiamond ? (
          <g>
            {/* 3D Faceted Diamond Crest */}
            <polygon
              points="60,12 104,46 60,108 16,46"
              fill={`url(#rim-${uid})`}
            />
            <polygon
              points="60,18 96,46 60,100 24,46"
              fill={`url(#face-${uid})`}
            />
            <polygon points="60,18 96,46 60,46" fill="#FFFFFF" fillOpacity="0.32" />
            <polygon points="60,18 24,46 60,46" fill="#FFFFFF" fillOpacity="0.52" />
            <polygon points="60,46 96,46 60,100" fill="#000000" fillOpacity="0.14" />
            <polygon
              points="60,41 64,51 75,51 66,57 69,67 60,61 51,67 54,57 45,51 56,51"
              fill="#FFFFFF"
            />
          </g>
        ) : (
          <g>
            {/* Silk 3D Medal Ribbons */}
            <path d="M36 8 L54 8 L60 44 L44 44 Z" fill={`url(#ribL-${uid})`} />
            <path d="M84 8 L66 8 L60 44 L76 44 Z" fill={p.ribbonRight} />
            <rect x="44" y="38" width="32" height="7" rx="3.5" fill={`url(#rim-${uid})`} />

            {/* Outer Scalloped or Royal Ring */}
            {stylePreset === 'royal_crest' && (
              <circle
                cx="60"
                cy="74"
                r="40"
                fill="none"
                stroke={p.rimMid}
                strokeWidth="3"
                strokeDasharray="6 4"
              />
            )}

            {/* Outer 3D Bevel Rim */}
            <circle cx="60" cy="74" r="36" fill={`url(#rim-${uid})`} />
            {/* Inner Recessed Medal Face */}
            <circle cx="60" cy="74" r="29" fill={`url(#face-${uid})`} />
            {/* Inner Engraved Ring */}
            <circle
              cx="60"
              cy="74"
              r="24.5"
              fill="none"
              stroke="#FFFFFF"
              strokeOpacity="0.45"
              strokeWidth="1.6"
            />
            {/* Top-Left Specular Glass/Metal Sheen */}
            <path
              d="M34 62 A29 29 0 0 1 86 62 C74 72, 46 72, 34 62 Z"
              fill={`url(#sheen-${uid})`}
            />

            {/* Center 3D Iconography */}
            {graphicKey === 'platinum_crown' || graphicKey === 'best_rate_crown' ? (
              <path
                d="M42 84 L45 64 L54 72 L60 58 L66 72 L75 64 L78 84 Z"
                fill="#FFFFFF"
                fillOpacity="0.95"
              />
            ) : graphicKey === 'consistent_flame' ? (
              <path
                d="M60 52 C68 61, 74 68, 72 78 C70 86, 64 90, 60 90 C53 90, 47 84, 48 75 C49 69, 53 65, 55 61 C55 65, 57 67, 59 67 C57 61, 58 56, 60 52 Z"
                fill="#FFFFFF"
                fillOpacity="0.95"
              />
            ) : graphicKey === 'improvement_badge' ? (
              <path
                d="M60 58 V76 M60 84 V86"
                stroke="#FFFFFF"
                strokeWidth="6"
                strokeLinecap="round"
              />
            ) : (
              <polygon
                points="60,54 65,67 79,67 68,75 72,88 60,80 48,88 52,75 41,67 55,67"
                fill={graphicKey === 'platinum_star' ? p.emblem : '#FFFFFF'}
                fillOpacity="0.95"
              />
            )}
          </g>
        )}
      </svg>
    </div>
  );
}

export function StarLevelDisplay({
  stars,
  maxStars = 5,
  size = 'md',
}: {
  stars: number;
  maxStars?: number;
  size?: 'sm' | 'md' | 'lg';
}) {
  const dim = size === 'sm' ? 'w-4 h-4' : size === 'lg' ? 'w-6 h-6' : 'w-5 h-5';
  const safeStars = Math.max(0, Math.min(maxStars, Math.round(stars)));
  return (
    <div
      className="inline-flex items-center gap-1"
      aria-label={`${safeStars} out of ${maxStars} star performance level`}
    >
      {Array.from({ length: maxStars }).map((_, idx) => {
        const filled = idx < safeStars;
        return (
          <svg
            key={idx}
            viewBox="0 0 24 24"
            className={cn(dim, filled ? 'text-amber-400 drop-shadow-xs' : 'text-slate-300 dark:text-slate-700')}
            fill="currentColor"
            aria-hidden="true"
          >
            <path d="M12 2.25l2.92 5.92 6.53.95-4.72 4.6 1.11 6.5L12 17.15l-5.84 3.07 1.11-6.5-4.72-4.6 6.53-.95L12 2.25z" />
          </svg>
        );
      })}
    </div>
  );
}
