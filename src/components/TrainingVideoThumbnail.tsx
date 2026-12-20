'use client';

import { useState, useEffect } from 'react';
import { Play, MonitorPlay } from 'lucide-react';
import { cn } from '@/lib/utils';
import { extractYouTubeId, getCourseThumbnail, isDirectVideoUrl } from '@/lib/training-utils';

interface TrainingVideoThumbnailProps {
  title: string;
  videoUrl?: string;
  thumbnailUrl?: string;
  category?: string;
  durationLabel?: string;
  isCompleted?: boolean;
  onClick?: () => void;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  badgeText?: string;
  showPlayHint?: boolean;
}

export function TrainingVideoThumbnail({
  title,
  videoUrl,
  thumbnailUrl,
  category,
  durationLabel,
  isCompleted = false,
  onClick,
  size = 'md',
  className,
  badgeText,
  showPlayHint = true,
}: TrainingVideoThumbnailProps) {
  const ytId = extractYouTubeId(videoUrl);
  const resolvedThumb = getCourseThumbnail({ thumbnailUrl, videoUrl: videoUrl || '' });
  const [imgSrc, setImgSrc] = useState<string | null>(resolvedThumb);
  const [videoPreviewFailed, setVideoPreviewFailed] = useState(false);

  useEffect(() => {
    setImgSrc(getCourseThumbnail({ thumbnailUrl, videoUrl: videoUrl || '' }));
    setVideoPreviewFailed(false);
  }, [thumbnailUrl, videoUrl]);

  const canShowDirectVideoFrame = !imgSrc && Boolean(videoUrl) && isDirectVideoUrl(videoUrl) && !videoPreviewFailed;
  const videoPreviewSrc =
    videoUrl && !videoUrl.includes('#') && !videoUrl.startsWith('data:')
      ? `${videoUrl}#t=0.5`
      : videoUrl;

  const handleImageError = () => {
    if (ytId && imgSrc && imgSrc.includes('hqdefault.jpg')) {
      setImgSrc(`https://img.youtube.com/vi/${ytId}/mqdefault.jpg`);
      return;
    }
    setImgSrc(null);
  };

  const buttonSizeClass =
    size === 'sm'
      ? 'w-8 h-8'
      : size === 'lg'
        ? 'w-16 h-16 sm:w-20 sm:h-20'
        : 'w-12 h-12 sm:w-14 sm:h-14';

  const iconSizeClass =
    size === 'sm'
      ? 'w-3.5 h-3.5 ml-0.5'
      : size === 'lg'
        ? 'w-7 h-7 sm:w-8 sm:h-8 ml-1'
        : 'w-5 h-5 sm:w-6 sm:h-6 ml-0.5';

  const WrapperTag = onClick ? 'button' : 'div';

  return (
    <WrapperTag
      {...(onClick
        ? {
            type: 'button' as const,
            onClick,
            'aria-label': `Play training video: ${title}`,
          }
        : {})}
      className={cn(
        'group relative w-full h-full overflow-hidden bg-slate-900 select-none text-left block',
        onClick && 'cursor-pointer focus:outline-none focus-visible:ring-4 focus-visible:ring-sky-400',
        className
      )}
    >
      {/* Layer 1: Branded Visual Backdrop (always visible behind or as fallback) */}
      <div className="absolute inset-0 bg-gradient-to-br from-slate-900 via-indigo-950 to-sky-900 flex flex-col items-center justify-center p-4 text-center">
        <MonitorPlay
          className={cn(
            'text-sky-300/35',
            size === 'sm' ? 'w-6 h-6' : 'w-12 h-12'
          )}
        />
        {size !== 'sm' && !imgSrc && !canShowDirectVideoFrame && (
          <p className="mt-2 text-[11px] sm:text-xs font-black uppercase tracking-wider text-sky-100/80 line-clamp-2 max-w-[85%]">
            {title}
          </p>
        )}
      </div>

      {/* Layer 2: Explicit Thumbnail Image or YouTube Auto-Thumbnail */}
      {imgSrc && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={imgSrc}
          alt={title}
          referrerPolicy="no-referrer"
          onError={handleImageError}
          className="relative z-[1] w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
        />
      )}

      {/* Layer 3: Direct MP4 / Cloud Video Live First-Frame Preview when no thumbnailUrl was uploaded */}
      {canShowDirectVideoFrame && videoPreviewSrc && (
        <video
          src={videoPreviewSrc}
          preload="metadata"
          muted
          playsInline
          onError={() => setVideoPreviewFailed(true)}
          className="relative z-[1] w-full h-full object-cover pointer-events-none transition-transform duration-300 group-hover:scale-105"
        />
      )}

      {/* Subtle Dark Vignette so Play Button & Badges pop cleanly */}
      <div className="absolute inset-0 z-[2] bg-gradient-to-t from-slate-950/75 via-slate-950/20 to-slate-950/30 transition-opacity duration-200 group-hover:from-slate-950/60 group-hover:via-slate-950/15" />

      {/* Top Left Badge */}
      {size !== 'sm' && (badgeText || category || isCompleted) && (
        <div className="absolute top-2.5 left-2.5 z-[3] flex items-center gap-1.5 flex-wrap pointer-events-none">
          {badgeText && (
            <span className="px-2.5 py-0.5 rounded-lg bg-white/95 text-sky-900 font-black uppercase text-[10px] tracking-wider shadow-sm">
              {badgeText}
            </span>
          )}
          {category && (
            <span className="px-2.5 py-0.5 rounded-lg bg-sky-600/95 text-white font-black uppercase text-[10px] tracking-wider shadow-sm">
              {category}
            </span>
          )}
          {isCompleted && (
            <span className="px-2.5 py-0.5 rounded-lg bg-emerald-600 text-white font-black uppercase text-[10px] tracking-wider shadow-sm">
              Watched ✓
            </span>
          )}
        </div>
      )}

      {/* Center Prominent Click-to-Play Button Overlay */}
      <div className="absolute inset-0 z-[3] flex flex-col items-center justify-center gap-2 pointer-events-none">
        <span
          className={cn(
            'rounded-full flex items-center justify-center text-white border-2 border-white shadow-[0_8px_24px_rgba(2,132,199,0.55)] transition-transform duration-200 group-hover:scale-110',
            isCompleted
              ? 'bg-gradient-to-br from-emerald-500 to-teal-600'
              : 'bg-gradient-to-br from-sky-500 via-blue-600 to-indigo-600',
            buttonSizeClass
          )}
        >
          <Play className={cn('fill-current', iconSizeClass)} />
        </span>

        {showPlayHint && size !== 'sm' && (
          <span className="px-3 py-1 rounded-full bg-slate-950/80 border border-white/25 text-white text-[10px] sm:text-[11px] font-black uppercase tracking-wider shadow-md backdrop-blur-xs">
            {isCompleted ? 'Click to Replay' : 'Click to Play Video'}
          </span>
        )}
      </div>

      {/* Bottom Duration / Source Pill */}
      {size !== 'sm' && durationLabel && (
        <span className="absolute bottom-2.5 right-2.5 z-[3] px-2 py-0.5 rounded-md bg-slate-950/85 text-white font-mono font-black text-[10px] border border-white/20 pointer-events-none">
          {durationLabel}
        </span>
      )}
    </WrapperTag>
  );
}
