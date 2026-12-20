import { Link } from '@tanstack/react-router';

export interface PhaseStubProps {
  title: string;
  description: string;
}

export function PhaseStub({ title, description }: PhaseStubProps) {
  return (
    <div className="wb-card mx-auto max-w-lg space-y-3 rounded-lg p-6 text-center">
      <p className="text-xs font-semibold text-sage">Phase 3B</p>
      <h1 className="text-xl font-bold text-ink-strong">{title}</h1>
      <p className="text-sm text-ink-muted">{description}</p>
      <div className="pt-2">
        <Link
          to="/"
          className="wb-btn inline-flex min-h-10 items-center rounded-md bg-desk px-4 py-2 text-xs font-semibold text-ink-strong"
        >
          ← กลับสารบัญ
        </Link>
      </div>
    </div>
  );
}
