import { getScenarioSvgUrl } from '@/content/registry';
import type { TraitKey } from '@/content/schemas';
import type { QuestionVisual } from '@/engine';
import { cn } from '@/shared/lib/cn';
import { WordMediaView } from './WordMediaView';

const TRAIT_META: Readonly<
  Record<TraitKey, { label: string; frameClass: string; mediaClass: string }>
> = {
  big: {
    label: 'ขนาด: ใหญ่',
    frameClass: 'border-[#3A5A8C] bg-[#ECF0F6] text-[#3A5A8C]',
    mediaClass: 'scale-110',
  },
  little: {
    label: 'ขนาด: เล็ก',
    frameClass: 'border-[#6D4C7D] bg-[#F2EDF5] text-[#6D4C7D]',
    mediaClass: 'scale-70',
  },
  new: {
    label: 'สภาพ: ใหม่',
    frameClass: 'border-[#3A6351] bg-[#EDF3F0] text-[#3A6351]',
    mediaClass: '',
  },
  old: {
    label: 'สภาพ: เก่า',
    frameClass: 'border-[#B88424] bg-[#F8F2E3] text-[#7A5616]',
    mediaClass: 'sepia-[0.55] contrast-[0.92] opacity-85',
  },
  long: {
    label: 'ความยาว: ยาว',
    frameClass: 'border-[#3A5A8C] bg-[#ECF0F6] text-[#3A5A8C]',
    mediaClass: 'scale-x-125',
  },
  short: {
    label: 'ความยาว: สั้น',
    frameClass: 'border-[#B5453A] bg-[#FBF0EE] text-[#B5453A]',
    mediaClass: 'scale-x-75',
  },
  round: {
    label: 'รูปร่าง: กลม',
    frameClass: 'border-[#B88424] bg-[#F8F2E3] text-[#7A5616] border-dashed rounded-full',
    mediaClass: '',
  },
  square: {
    label: 'รูปร่าง: สี่เหลี่ยม',
    frameClass: 'border-[#3A5A8C] bg-[#ECF0F6] text-[#3A5A8C] border-dashed rounded-md',
    mediaClass: '',
  },
};

export interface QuestionVisualViewProps {
  visual: QuestionVisual;
  alt?: string;
  size?: 'sm' | 'md' | 'lg';
}

export function QuestionVisualView({ visual, alt = '', size = 'md' }: QuestionVisualViewProps) {
  const boxSize = size === 'sm' ? 'h-20 w-20' : size === 'lg' ? 'h-36 w-36' : 'h-28 w-28';
  const emojiSize = size === 'sm' ? 'text-4xl' : size === 'lg' ? 'text-7xl' : 'text-6xl';

  if (visual.kind === 'scenario-svg') {
    const src = getScenarioSvgUrl(visual.file);
    return (
      <div
        className={cn(
          'mx-auto flex items-center justify-center rounded-md border border-[#C6B89E] bg-[#F7F3EA] p-2',
          size === 'sm' ? 'h-24 w-24' : 'h-36 w-36',
        )}
      >
        {src ? (
          <img
            src={src}
            alt={alt || 'ภาพสถานการณ์แสดงตำแหน่งสิ่งของ'}
            className="h-full w-full object-contain"
          />
        ) : (
          <span className="text-xs text-ink-muted">[SVG]</span>
        )}
      </div>
    );
  }

  if (visual.kind === 'repeated') {
    const indices = Array.from({ length: visual.count }, (_, idx) => idx);
    return (
      <div
        role="img"
        aria-label={`ภาพสิ่งของจำนวน ${visual.count} ชิ้น`}
        className="mx-auto flex min-h-24 max-w-md flex-wrap items-center justify-center gap-3 rounded-md border border-dashed border-ink bg-[#F7F3EA] px-4 py-3"
      >
        {indices.map((idx) => (
          <div key={idx} className="flex h-16 w-16 items-center justify-center">
            <WordMediaView
              media={visual.media}
              unitSlug={visual.unitSlug}
              emojiClassName="text-5xl"
            />
          </div>
        ))}
      </div>
    );
  }

  if (visual.kind === 'trait') {
    const meta = TRAIT_META[visual.trait];
    return (
      <div className="mx-auto flex flex-col items-center gap-2">
        <div
          className={cn(
            'flex h-36 w-36 items-center justify-center rounded-md border-2 p-3',
            meta.frameClass,
          )}
        >
          <div
            className={cn(
              'flex h-24 w-24 items-center justify-center transition-transform',
              meta.mediaClass,
            )}
          >
            <WordMediaView
              media={visual.media}
              unitSlug={visual.unitSlug}
              alt={alt}
              emojiClassName="text-6xl"
            />
          </div>
        </div>
        <span
          className={cn(
            'inline-flex items-center rounded border px-2.5 py-0.5 text-xs font-semibold',
            meta.frameClass,
          )}
        >
          {meta.label}
        </span>
      </div>
    );
  }

  return (
    <div
      className={cn(
        'mx-auto flex items-center justify-center rounded-md border border-[#C6B89E] bg-[#F7F3EA] p-2.5',
        boxSize,
      )}
    >
      <WordMediaView
        media={visual.media}
        unitSlug={visual.unitSlug}
        alt={alt}
        emojiClassName={emojiSize}
      />
    </div>
  );
}
