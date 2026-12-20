import { Keyboard, Turtle, Volume2 } from 'lucide-react';
import { useState } from 'react';
import type { WordEntry } from '@/content/schemas';
import { getSentenceQA, isSeparatorChar } from '@/engine';
import {
  IDLE_SPEECH_STATE,
  type SpeechHighlightState,
  speakEN,
  spellAndSpeak,
} from '@/services/speech';
import { cn } from '@/shared/lib/cn';
import { WordMediaView } from '@/shared/ui/WordMediaView';

export interface VocabCardProps {
  word: WordEntry;
  unitSlug: string;
  isWeak: boolean;
  onPracticeSpelling: (word: WordEntry) => void;
}

const POS_BADGE_MAP: Readonly<Record<string, string>> = {
  n: 'border-sage bg-sage-tint text-sage',
  v: 'border-cobalt bg-cobalt-tint text-cobalt',
  'v.i': 'border-cobalt bg-cobalt-tint text-cobalt',
  'v.t': 'border-cobalt bg-cobalt-tint text-cobalt',
  adj: 'border-marigold bg-marigold-tint text-[#7A5616]',
  prep: 'border-plum bg-plum-tint text-plum',
  phrase: 'border-coral bg-coral-tint text-coral',
};

export function VocabCard({ word, unitSlug, isWeak, onPracticeSpelling }: VocabCardProps) {
  const [speechState, setSpeechState] = useState<SpeechHighlightState>(IDLE_SPEECH_STATE);
  const [tappedLetterIdx, setTappedLetterIdx] = useState<number | null>(null);

  const isCommand = word.type === 'command';
  const chars = word.word.split('');
  const spellableChars = chars.filter((ch) => !isSeparatorChar(ch));
  const qa = getSentenceQA(word);

  const handlePlay = (rate: number) => {
    spellAndSpeak(word, {
      rate,
      onStateChange: setSpeechState,
    });
  };

  const handleLetterClick = (index: number, letter: string) => {
    speakEN(letter.toLowerCase(), 0.55);
    setTappedLetterIdx(index);
    setTimeout(() => {
      setTappedLetterIdx((prev) => (prev === index ? null : prev));
    }, 600);
  };

  const isSpeaking = speechState.phase !== 'idle';

  return (
    <article
      className={cn(
        'wb-card flex flex-col overflow-hidden rounded-lg transition-colors',
        isSpeaking && 'ring-2 ring-sage ring-offset-1 ring-offset-paper',
      )}
    >
      <div className="flex items-center justify-between gap-2 border-b border-rule bg-desk px-3.5 py-2 text-xs text-[#5C4F45]">
        <div className="flex items-center gap-1.5">
          {word.label ? (
            <span
              className={cn(
                'rounded border px-1.5 py-0.5 font-semibold',
                POS_BADGE_MAP[word.label] ?? 'border-rule bg-card text-ink',
              )}
            >
              {word.label}.
            </span>
          ) : (
            <span className="rounded border border-coral bg-coral-tint px-1.5 py-0.5 font-semibold text-coral">
              คำสั่ง
            </span>
          )}
          {isWeak && (
            <span className="rounded border border-stamp-err bg-stamp-err-bg px-1.5 py-0.5 font-semibold text-stamp-err">
              ทบทวน
            </span>
          )}
        </div>
        {word.syllable && (
          <span className="font-display text-xs text-ink-muted">{word.syllable}</span>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-3.5 p-4">
        <div className="flex items-center gap-3.5">
          <button
            type="button"
            onClick={() => handlePlay(0.8)}
            aria-label={`ฟังคำว่า ${word.word} และสะกดทีละตัว`}
            className="wb-btn flex h-20 w-20 shrink-0 items-center justify-center rounded-md bg-[#F7F3EA] p-2"
          >
            <WordMediaView
              media={word.media}
              unitSlug={unitSlug}
              alt={word.meaning}
              emojiClassName="text-4xl"
            />
          </button>

          <div className="min-w-0 flex-1">
            {isCommand ? (
              <button
                type="button"
                lang="en"
                onClick={() => handlePlay(0.8)}
                className={cn(
                  'font-display text-left text-xl font-semibold leading-snug text-ink-strong',
                  speechState.phase === 'word' && 'underline decoration-sage decoration-2',
                )}
              >
                {word.word}
              </button>
            ) : (
              <div className="flex flex-wrap items-center gap-0.5" lang="en">
                {chars
                  .map((ch, idx) => ({ ch, pos: idx, key: `${word.id}-p${idx}-${ch}` }))
                  .map(({ ch, pos, key }) => {
                    if (ch === ' ') {
                      return <span key={key} className="inline-block w-2" aria-hidden="true" />;
                    }
                    if (ch === '-') {
                      return (
                        <span
                          key={key}
                          className="px-0.5 font-display text-xl font-semibold text-ink-muted"
                          aria-hidden="true"
                        >
                          -
                        </span>
                      );
                    }
                    const isActive =
                      speechState.activeLetterIndex === pos || tappedLetterIdx === pos;
                    const isDone = speechState.doneLetterIndices.includes(pos);

                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleLetterClick(pos, ch);
                        }}
                        aria-label={`ฟังเสียงตัวอักษร ${ch}`}
                        className={cn(
                          'font-display inline-flex min-h-8 min-w-6 items-center justify-center rounded px-0.5 text-2xl font-semibold transition-colors',
                          isActive
                            ? 'bg-sage text-paper'
                            : isDone
                              ? 'bg-sage-tint text-sage'
                              : speechState.phase === 'word'
                                ? 'bg-marigold-tint text-ink-strong'
                                : 'text-ink-strong hover:bg-desk',
                        )}
                      >
                        {ch}
                      </button>
                    );
                  })}
              </div>
            )}

            {!isCommand && (
              <p className="mt-0.5 font-display text-xs text-ink-muted">
                ({spellableChars.join(' - ')})
              </p>
            )}

            <p
              className={cn(
                'mt-1 inline-block rounded px-1 text-base font-semibold text-sage transition-colors',
                speechState.phase === 'meaning' && 'bg-sage-tint',
              )}
            >
              {word.meaning}
            </p>
          </div>
        </div>

        <div className="ruled-line border-t border-b border-[#D5C9B4] px-2 py-0.5 text-xs text-ink">
          <div>
            <span className="font-bold text-sage">Q:</span> <span lang="en">{qa.question}</span>
          </div>
          <div>
            <span className="font-bold text-sage">A:</span> <span lang="en">{qa.answer}</span>{' '}
            <span className="text-ink-muted">({qa.thaiAnswer})</span>
          </div>
        </div>

        <div className="mt-auto grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => handlePlay(0.8)}
            className="wb-btn inline-flex min-h-10 items-center justify-center gap-1.5 rounded-md bg-sage px-2.5 py-2 text-xs font-semibold text-paper"
          >
            <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
            ฟัง+สะกด
          </button>
          <button
            type="button"
            onClick={() => handlePlay(0.4)}
            className="wb-btn inline-flex min-h-10 items-center justify-center gap-1.5 rounded-md bg-desk px-2.5 py-2 text-xs font-semibold text-ink-strong"
          >
            <Turtle className="h-3.5 w-3.5" aria-hidden="true" />
            {isCommand ? 'อ่านช้าๆ' : 'สะกดช้าๆ'}
          </button>
          {!isCommand && (
            <button
              type="button"
              onClick={() => onPracticeSpelling(word)}
              className="wb-btn col-span-2 inline-flex min-h-10 items-center justify-center gap-1.5 rounded-md bg-card px-2.5 py-2 text-xs font-semibold text-ink-strong"
            >
              <Keyboard className="h-3.5 w-3.5" aria-hidden="true" />
              ฝึกสะกดคำ
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
