import { getWordSvgUrl } from '@/content/registry';
import type { WordMedia } from '@/content/schemas';
import { cn } from '@/shared/lib/cn';

export interface WordMediaViewProps {
  media: WordMedia;
  unitSlug?: string;
  alt?: string;
  className?: string;
  emojiClassName?: string;
}

export function WordMediaView({
  media,
  unitSlug,
  alt = '',
  className,
  emojiClassName,
}: WordMediaViewProps) {
  if (media.kind === 'svg') {
    const src = unitSlug ? getWordSvgUrl(unitSlug, media.file) : undefined;
    if (!src) {
      return (
        <span
          className={cn(
            'inline-flex items-center justify-center text-xs text-ink-muted',
            className,
          )}
        >
          [SVG]
        </span>
      );
    }
    return (
      <img
        src={src}
        alt={alt}
        loading="lazy"
        decoding="async"
        className={cn('h-full w-full object-contain', className)}
      />
    );
  }

  if (alt) {
    return (
      <span
        role="img"
        aria-label={alt}
        className={cn(
          'inline-flex select-none items-center justify-center leading-none',
          emojiClassName,
        )}
      >
        {media.value}
      </span>
    );
  }

  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-flex select-none items-center justify-center leading-none',
        emojiClassName,
      )}
    >
      {media.value}
    </span>
  );
}
