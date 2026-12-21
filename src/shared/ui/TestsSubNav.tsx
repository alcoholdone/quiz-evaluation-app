import { Link } from '@tanstack/react-router';
import { ClipboardCheck, PencilLine } from 'lucide-react';
import { cn } from '@/shared/lib/cn';

export type TestsSubNavKey = 'practice' | 'unit-exams';

export interface TestsSubNavProps {
  active: TestsSubNavKey;
}

const ITEM_BASE =
  'inline-flex min-h-10 items-center gap-1.5 rounded-md border-[1.5px] px-3 py-1.5 text-xs font-semibold transition-colors';
const ITEM_ACTIVE = 'border-ink bg-ink text-paper';
const ITEM_IDLE = 'border-rule bg-card text-[#5C4F45] hover:border-ink hover:text-ink-strong';

export function TestsSubNav({ active }: TestsSubNavProps) {
  return (
    <nav
      aria-label="หมวดแบบทดสอบ"
      className="flex flex-wrap gap-1.5 border-b border-dashed border-[#D5C9B4] pb-3"
    >
      <Link
        to="/game"
        aria-current={active === 'practice' ? 'page' : undefined}
        className={cn(ITEM_BASE, active === 'practice' ? ITEM_ACTIVE : ITEM_IDLE)}
      >
        <PencilLine className="h-3.5 w-3.5" aria-hidden="true" />
        ฝึกผสมจำคำ
      </Link>
      <Link
        to="/tests"
        aria-current={active === 'unit-exams' ? 'page' : undefined}
        className={cn(ITEM_BASE, active === 'unit-exams' ? ITEM_ACTIVE : ITEM_IDLE)}
      >
        <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" />
        สอบท้ายบท
      </Link>
    </nav>
  );
}
