import { Lock } from 'lucide-react';
import { type FormEvent, useEffect, useId, useState } from 'react';
import { ModalDialog } from './ModalDialog';

export interface ParentalLockDialogProps {
  open: boolean;
  reason: string;
  onApproved: () => void;
  onClose: () => void;
}

interface MathChallenge {
  prompt: string;
  answer: number;
}

function makeChallenge(): MathChallenge {
  const isMul = Math.random() < 0.5;
  if (isMul) {
    const a = 2 + Math.floor(Math.random() * 8);
    const b = 3 + Math.floor(Math.random() * 7);
    return { prompt: `${a} × ${b} = ?`, answer: a * b };
  }
  const a = 11 + Math.floor(Math.random() * 30);
  const b = 12 + Math.floor(Math.random() * 30);
  return { prompt: `${a} + ${b} = ?`, answer: a + b };
}

export function ParentalLockDialog({ open, reason, onApproved, onClose }: ParentalLockDialogProps) {
  const [challenge, setChallenge] = useState<MathChallenge>(() => makeChallenge());
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const inputId = useId();
  const errorId = useId();

  useEffect(() => {
    if (open) {
      setChallenge(makeChallenge());
      setValue('');
      setError('');
    }
  }, [open]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const num = Number.parseInt(value.trim(), 10);
    if (!Number.isFinite(num) || num !== challenge.answer) {
      setError('คำตอบยังไม่ถูกต้อง กรุณาให้ผู้ปกครองลองตอบอีกครั้ง');
      return;
    }
    onApproved();
    onClose();
  };

  return (
    <ModalDialog open={open} onClose={onClose} title="ยืนยันผู้ปกครอง">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex items-start gap-2.5 rounded-md border border-rule bg-desk px-3.5 py-2.5 text-xs text-ink">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-coral" aria-hidden="true" />
          <p>{reason}</p>
        </div>

        <div className="rounded-md border-[1.5px] border-ink bg-card py-4 text-center">
          <div className="text-xs text-ink-muted">กรุณาตอบโจทย์เลขเพื่อยืนยัน</div>
          <div className="font-display mt-1 text-3xl font-bold text-ink-strong">
            {challenge.prompt}
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor={inputId} className="block text-xs font-semibold text-ink-strong">
            คำตอบ
          </label>
          <input
            id={inputId}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              if (error) setError('');
            }}
            aria-invalid={error ? 'true' : undefined}
            aria-describedby={error ? errorId : undefined}
            className="w-full rounded-md border-[1.5px] border-ink bg-card px-3 py-2.5 text-base font-semibold text-ink-strong"
          />
          {error && (
            <p id={errorId} role="alert" className="text-xs font-semibold text-stamp-err">
              {error}
            </p>
          )}
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="wb-btn min-h-10 rounded-md bg-desk px-4 py-2 text-xs font-semibold text-ink-strong"
          >
            ยกเลิก
          </button>
          <button
            type="submit"
            className="wb-btn min-h-10 rounded-md bg-sage px-4 py-2 text-xs font-semibold text-paper"
          >
            ยืนยัน
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
