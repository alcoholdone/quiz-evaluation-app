import { Link } from '@tanstack/react-router';
import { BarChart3, BookPlus, Gift, Users } from 'lucide-react';
import { cn } from '@/shared/lib/cn';

export type ParentSubNavKey = 'dashboard' | 'rewards' | 'vocab' | 'profiles';

export interface ParentSubNavProps {
  active: ParentSubNavKey;
}

const ITEM_BASE =
  'inline-flex min-h-10 items-center gap-1.5 rounded-md border-[1.5px] px-3 py-1.5 text-xs font-semibold transition-colors';
const ITEM_ACTIVE = 'border-ink bg-ink text-paper';
const ITEM_IDLE = 'border-rule bg-card text-[#5C4F45] hover:border-ink hover:text-ink-strong';

export function ParentSubNav({ active }: ParentSubNavProps) {
  return (
    <nav
      aria-label="เมนูผู้ปกครอง"
      className="flex flex-wrap gap-1.5 border-b border-dashed border-[#D5C9B4] pb-3"
    >
      <Link
        to="/dashboard"
        aria-current={active === 'dashboard' ? 'page' : undefined}
        className={cn(ITEM_BASE, active === 'dashboard' ? ITEM_ACTIVE : ITEM_IDLE)}
      >
        <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
        รายงานผล
      </Link>
      <Link
        to="/rewards"
        aria-current={active === 'rewards' ? 'page' : undefined}
        className={cn(ITEM_BASE, active === 'rewards' ? ITEM_ACTIVE : ITEM_IDLE)}
      >
        <Gift className="h-3.5 w-3.5" aria-hidden="true" />
        แลกรางวัล
      </Link>
      <Link
        to="/vocab"
        aria-current={active === 'vocab' ? 'page' : undefined}
        className={cn(ITEM_BASE, active === 'vocab' ? ITEM_ACTIVE : ITEM_IDLE)}
      >
        <BookPlus className="h-3.5 w-3.5" aria-hidden="true" />
        เพิ่มคำศัพท์
      </Link>
      <Link
        to="/profiles"
        aria-current={active === 'profiles' ? 'page' : undefined}
        className={cn(ITEM_BASE, active === 'profiles' ? ITEM_ACTIVE : ITEM_IDLE)}
      >
        <Users className="h-3.5 w-3.5" aria-hidden="true" />
        โปรไฟล์ & ซิงค์
      </Link>
    </nav>
  );
}
