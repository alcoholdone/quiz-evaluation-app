import { Delete, RotateCcw, Volume2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { WordEntry } from '@/content/schemas';
import { createRng, isSeparatorChar } from '@/engine';
import { makeUtterance, playFeedbackSounds, speakEN, stopAllSpeech } from '@/services/speech';
import { cn } from '@/shared/lib/cn';
import { ModalDialog } from '@/shared/ui/ModalDialog';
import { WordMediaView } from '@/shared/ui/WordMediaView';

export interface SpellingPracticeDialogProps {
  word: WordEntry | null;
  unitSlug: string;
  onClose: () => void;
}

interface Tile {
  id: string;
  char: string;
  used: boolean;
}

function buildTiles(wordText: string, attemptKey: number): Tile[] {
  const letters = wordText
    .split('')
    .filter((ch) => !isSeparatorChar(ch))
    .map((ch) => ch.toUpperCase());
  const rng = createRng(`${wordText}-${attemptKey}`);
  let shuffled = rng.shuffle(letters);
  if (letters.length > 2 && shuffled.join('') === letters.join('')) {
    shuffled = [...shuffled.slice(1), shuffled[0] as string];
  }
  return shuffled.map((char, idx) => ({ id: `${idx}-${char}`, char, used: false }));
}

export function SpellingPracticeDialog({ word, unitSlug, onClose }: SpellingPracticeDialogProps) {
  const [attemptKey, setAttemptKey] = useState(0);
  const [tiles, setTiles] = useState<Tile[]>([]);
  const [pickedIds, setPickedIds] = useState<string[]>([]);
  const [status, setStatus] = useState<'playing' | 'correct' | 'wrong'>('playing');

  const slots = useMemo(() => {
    if (!word) return [];
    let letterCursor = 0;
    return word.word.split('').map((ch, idx) => {
      if (isSeparatorChar(ch)) {
        return { idx, ch, isSep: true, letterPos: -1 };
      }
      const pos = letterCursor;
      letterCursor += 1;
      return { idx, ch, isSep: false, letterPos: pos };
    });
  }, [word]);

  const totalLetters = useMemo(() => slots.filter((s) => !s.isSep).length, [slots]);

  const expectedNormalized = useMemo(
    () =>
      word
        ? word.word
            .split('')
            .filter((ch) => !isSeparatorChar(ch))
            .join('')
            .toUpperCase()
        : '',
    [word],
  );

  const reset = useCallback((target: WordEntry, nextKey: number) => {
    setAttemptKey(nextKey);
    setTiles(buildTiles(target.word, nextKey));
    setPickedIds([]);
    setStatus('playing');
  }, []);

  useEffect(() => {
    if (word) {
      reset(word, 1);
      speakEN(word.word, 0.8);
    } else {
      stopAllSpeech();
    }
  }, [word, reset]);

  const handleClose = () => {
    stopAllSpeech();
    onClose();
  };

  const handleTapTile = (tile: Tile) => {
    if (!word || tile.used || status === 'correct') return;

    speakEN(tile.char.toLowerCase(), 0.7);
    const nextPicked = [...pickedIds, tile.id];
    const nextTiles = tiles.map((t) => (t.id === tile.id ? { ...t, used: true } : t));
    setTiles(nextTiles);
    setPickedIds(nextPicked);
    setStatus('playing');

    if (nextPicked.length === totalLetters) {
      const assembled = nextPicked
        .map((id) => nextTiles.find((t) => t.id === id)?.char ?? '')
        .join('');
      if (assembled === expectedNormalized) {
        setStatus('correct');
        playFeedbackSounds([
          makeUtterance(word.word, 'en-US', 0.85),
          makeUtterance('เก่งมากจ้า สะกดถูกต้องแล้ว', 'th-TH', 1),
        ]);
      } else {
        setStatus('wrong');
        playFeedbackSounds([makeUtterance('ลองดูอีกครั้งนะจ๊ะ', 'th-TH', 1)]);
      }
    }
  };

  const handleUndo = () => {
    if (pickedIds.length === 0 || status === 'correct') return;
    const removedId = pickedIds[pickedIds.length - 1];
    setPickedIds((prev) => prev.slice(0, -1));
    setTiles((prev) => prev.map((t) => (t.id === removedId ? { ...t, used: false } : t)));
    setStatus('playing');
  };

  const handleRetry = () => {
    if (!word) return;
    reset(word, attemptKey + 1);
    speakEN(word.word, 0.75);
  };

  return (
    <ModalDialog open={word !== null} onClose={handleClose} title="ฝึกสะกดคำ">
      {word && (
        <div className={cn('space-y-4', status === 'wrong' && 'animate-wb-shake')}>
          <div className="flex items-center gap-4 border-b border-dashed border-[#D5C9B4] pb-4">
            <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-md border border-[#C6B89E] bg-[#F7F3EA] p-2">
              <WordMediaView
                media={word.media}
                unitSlug={unitSlug}
                alt={word.meaning}
                emojiClassName="text-5xl"
              />
            </div>
            <div className="min-w-0 flex-1 space-y-2">
              <div className="text-lg font-bold text-ink-strong">{word.meaning}</div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => speakEN(word.word, 0.8)}
                  className="wb-btn inline-flex min-h-9 items-center gap-1 rounded bg-sage px-3 py-1 text-xs font-semibold text-paper"
                >
                  <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                  ฟังคำศัพท์
                </button>
                <button
                  type="button"
                  onClick={() => speakEN(word.word, 0.45)}
                  className="wb-btn inline-flex min-h-9 items-center gap-1 rounded bg-desk px-3 py-1 text-xs font-semibold text-ink-strong"
                >
                  ฟังช้าๆ
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-1.5 py-2" lang="en">
            {slots.map((slot) => {
              if (slot.isSep) {
                return (
                  <span
                    key={slot.idx}
                    className="inline-flex h-11 w-4 items-center justify-center font-display text-xl text-ink-muted"
                  >
                    {slot.ch === '-' ? '-' : ''}
                  </span>
                );
              }
              const pickedId = pickedIds[slot.letterPos];
              const pickedTile = pickedId ? tiles.find((t) => t.id === pickedId) : undefined;
              return (
                <div
                  key={slot.idx}
                  className={cn(
                    'font-display flex h-12 w-10 items-center justify-center rounded-md border-[1.5px] text-xl font-bold',
                    status === 'correct'
                      ? 'border-stamp-ok bg-stamp-ok-bg text-stamp-ok'
                      : status === 'wrong'
                        ? 'border-stamp-err bg-stamp-err-bg text-stamp-err'
                        : pickedTile
                          ? 'border-ink bg-card text-ink-strong'
                          : 'border-dashed border-ink-muted bg-[#F7F3EA] text-transparent',
                  )}
                >
                  {pickedTile?.char ?? '_'}
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap justify-center gap-2" lang="en">
            {tiles.map((tile) => (
              <button
                key={tile.id}
                type="button"
                disabled={tile.used || status === 'correct'}
                onClick={() => handleTapTile(tile)}
                className="wb-btn font-display flex h-12 min-w-11 items-center justify-center rounded-md bg-card px-3 text-xl font-bold text-ink-strong"
              >
                {tile.char}
              </button>
            ))}
          </div>

          {status === 'correct' && (
            <div className="rubber-stamp-ok flex items-center justify-between rounded-md px-4 py-2.5 text-sm font-bold">
              <span lang="en">{word.word} — สะกดถูกต้อง!</span>
              <span className="rounded border border-current px-2 py-0.5 text-xs">ผ่าน</span>
            </div>
          )}

          {status === 'wrong' && (
            <div className="rubber-stamp-err flex items-center justify-between rounded-md px-4 py-2.5 text-sm font-bold">
              <span>ยังไม่ถูก ลองเรียงใหม่อีกครั้งนะ</span>
              <span className="rounded border border-current px-2 py-0.5 text-xs">ลองใหม่</span>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={handleUndo}
              disabled={pickedIds.length === 0 || status === 'correct'}
              className="wb-btn inline-flex min-h-10 items-center gap-1.5 rounded-md bg-card px-3 py-2 text-xs font-semibold text-ink-strong"
            >
              <Delete className="h-3.5 w-3.5" aria-hidden="true" />
              ลบตัวล่าสุด
            </button>
            <button
              type="button"
              onClick={handleRetry}
              className="wb-btn inline-flex min-h-10 items-center gap-1.5 rounded-md bg-desk px-3 py-2 text-xs font-semibold text-ink-strong"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              {status === 'correct' ? 'ฝึกอีกครั้ง' : 'เริ่มใหม่'}
            </button>
          </div>
        </div>
      )}
    </ModalDialog>
  );
}
