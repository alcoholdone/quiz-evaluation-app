import { Link, useRouterState } from '@tanstack/react-router';
import { RefreshCw, Star, Volume2, WifiOff, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/shared/lib/cn';

export interface NavItem {
  to: string;
  label: string;
  matchPrefixes?: readonly string[];
}

export interface ShellToast {
  id: string;
  message: string;
  tone: 'info' | 'ok' | 'warn';
}

export interface WorkbookShellProps {
  activeUnitLabel: string;
  activeProfileLabel: string;
  syncStatus: 'offline' | 'connecting' | 'syncing' | 'synced' | 'error';
  isOnline: boolean;
  pwaUpdateReady: boolean;
  totalStars: number;
  navItems: readonly NavItem[];
  toasts: readonly ShellToast[];
  onTestVoice: () => void;
  onApplyPwaUpdate: () => void;
  onDismissToast: (id: string) => void;
  children: ReactNode;
}

export function WorkbookShell({
  activeUnitLabel,
  activeProfileLabel,
  syncStatus,
  isOnline,
  pwaUpdateReady,
  totalStars,
  navItems,
  toasts,
  onTestVoice,
  onApplyPwaUpdate,
  onDismissToast,
  children,
}: WorkbookShellProps) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  return (
    <div className="min-h-dvh bg-desk p-2 sm:p-4 md:p-6">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:border-[1.5px] focus:border-ink focus:bg-card focus:px-3 focus:py-2 focus:text-sm focus:font-semibold focus:text-ink-strong focus:shadow-[2px_2px_0_var(--color-shadow)]"
      >
        ข้ามไปเนื้อหาหลัก
      </a>

      <div className="workbook-page mx-auto max-w-5xl overflow-hidden rounded-lg border-[1.5px] border-ink shadow-[3px_3px_0_var(--color-shadow)]">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b-[1.5px] border-ink bg-card px-4 py-3">
          <Link to="/" className="flex items-center gap-3 text-left">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border-[1.5px] border-ink bg-desk text-xs font-bold text-ink-strong">
              ป.1
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold leading-tight text-ink-strong">สมุดฝึกคำศัพท์อังกฤษ</div>
              <div className="truncate text-xs text-ink-muted">{activeUnitLabel}</div>
            </div>
          </Link>

          <div className="flex items-center gap-2">
            <Link
              to="/profiles"
              className="wb-btn inline-flex min-h-10 items-center gap-1.5 rounded-md bg-card px-2.5 py-1.5 text-xs font-semibold text-ink-strong"
              aria-label="จัดการโปรไฟล์และการซิงค์ข้อมูล"
            >
              <span>{activeProfileLabel}</span>
              <span
                aria-hidden="true"
                className={cn(
                  'h-2 w-2 rounded-full',
                  syncStatus === 'synced'
                    ? 'bg-stamp-ok'
                    : syncStatus === 'error'
                      ? 'bg-stamp-err'
                      : syncStatus === 'syncing' || syncStatus === 'connecting'
                        ? 'bg-marigold'
                        : 'bg-rule',
                )}
              />
            </Link>

            <button
              type="button"
              onClick={onTestVoice}
              className="wb-btn inline-flex min-h-10 min-w-10 items-center justify-center gap-1.5 rounded-md bg-card px-2.5 py-1.5 text-xs font-medium text-ink"
              aria-label="ทดสอบและรีเซ็ตเสียงพูด"
            >
              <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">ทดสอบเสียง</span>
            </button>

            <Link
              to="/rewards"
              className="wb-btn inline-flex min-h-10 items-center gap-1.5 rounded-md border-marigold bg-marigold-tint px-2.5 py-1.5 text-xs font-semibold text-[#7A5616]"
            >
              <Star className="h-3.5 w-3.5 fill-marigold text-marigold" aria-hidden="true" />
              <span className="tabular-nums">{totalStars} ดาว</span>
            </Link>
          </div>
        </header>

        <nav
          aria-label="เมนูหลัก"
          className="wb-scroll-strip flex gap-0.5 overflow-x-auto overflow-y-hidden bg-tab px-1.5 pt-2 whitespace-nowrap shadow-[inset_0_-1.5px_0_var(--color-ink)] sm:gap-1.5 sm:px-4"
        >
          {navItems.map((item) => {
            const isActive = item.matchPrefixes
              ? item.matchPrefixes.some((p) => pathname === p || pathname.startsWith(`${p}/`))
              : item.to === '/'
                ? pathname === '/'
                : pathname === item.to || pathname.startsWith(`${item.to}/`);
            return (
              <Link
                key={item.to}
                to={item.to}
                aria-current={isActive ? 'page' : undefined}
                className={cn(
                  'inline-flex min-h-10 shrink-0 items-center rounded-t-md border-[1.5px] border-b-0 px-1.5 py-2 text-[11px] font-semibold transition-colors sm:px-4 sm:text-xs',
                  isActive
                    ? 'border-ink bg-paper text-ink-strong'
                    : 'border-transparent text-[#6A5C51] hover:text-ink-strong',
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {!isOnline && (
          <div
            role="status"
            className="flex items-center gap-2 border-b border-rule bg-marigold-tint px-4 py-2 text-xs font-medium text-[#7A5616]"
          >
            <WifiOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>โหมดออฟไลน์ — เล่นและฝึกได้ตามปกติ ข้อมูลเก็บในเครื่องและจะซิงค์เมื่อต่อเน็ต</span>
          </div>
        )}

        {pwaUpdateReady && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-2 border-b border-sage bg-sage-tint px-4 py-2 text-xs font-semibold text-sage"
          >
            <span className="inline-flex items-center gap-1.5">
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              มีเวอร์ชันใหม่พร้อมใช้งาน
            </span>
            <button
              type="button"
              onClick={onApplyPwaUpdate}
              className="wb-btn rounded bg-sage px-3 py-1 text-xs font-semibold text-paper"
            >
              อัปเดตตอนนี้
            </button>
          </div>
        )}

        <main id="main-content" className="p-4 sm:ml-5 sm:p-6 sm:pl-9 wb-margin-rule">
          {children}
        </main>
      </div>

      {/* Single centralized polite live region for app notifications */}
      <div
        aria-live="polite"
        aria-atomic="false"
        className="pointer-events-none fixed right-4 bottom-4 z-50 flex max-w-sm flex-col gap-2"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={cn(
              'pointer-events-auto flex items-start justify-between gap-3 rounded-md border-[1.5px] px-3.5 py-2.5 text-xs font-medium shadow-[2px_2px_0_var(--color-shadow)]',
              toast.tone === 'ok'
                ? 'border-stamp-ok bg-stamp-ok-bg text-stamp-ok'
                : toast.tone === 'warn'
                  ? 'border-stamp-err bg-stamp-err-bg text-stamp-err'
                  : 'border-ink bg-card text-ink-strong',
            )}
          >
            <span>{toast.message}</span>
            <button
              type="button"
              onClick={() => onDismissToast(toast.id)}
              aria-label="ปิดการแจ้งเตือน"
              className="shrink-0 opacity-70 hover:opacity-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
