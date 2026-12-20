import { createRootRoute, Outlet } from '@tanstack/react-router';
import { useAppStore } from '@/app/store';
import { getUnitMeta } from '@/content/registry';
import { testAndResetVoice } from '@/services/speech';
import { WorkbookShell } from '@/shared/ui/WorkbookShell';

const NAV_ITEMS = [
  { to: '/', label: 'สารบัญ' },
  { to: '/learn', label: 'บัตรคำ' },
  { to: '/game', label: 'แบบฝึกหัด' },
  { to: '/dictation', label: 'เขียนตามคำบอก' },
  { to: '/special', label: 'แบบฝึกพิเศษ' },
  { to: '/dashboard', label: 'รายงานผล' },
  { to: '/rewards', label: 'แลกรางวัล' },
  { to: '/vocab', label: 'เพิ่มคำศัพท์' },
] as const;

export const Route = createRootRoute({
  component: RootLayout,
});

function RootLayout() {
  const activeUnitId = useAppStore((s) => s.activeUnitId);
  const totalStars = useAppStore((s) => s.totalStars);
  const toasts = useAppStore((s) => s.toasts);
  const pushToast = useAppStore((s) => s.pushToast);
  const dismissToast = useAppStore((s) => s.dismissToast);

  const meta = getUnitMeta(activeUnitId);
  const activeUnitLabel = meta
    ? `${meta.code}: ${meta.titleEn} · ${meta.titleTh}`
    : 'Workbook Vol. 1';

  const handleTestVoice = () => {
    const result = testAndResetVoice();
    pushToast(result.message, result.ok ? 'ok' : 'warn');
  };

  return (
    <WorkbookShell
      activeUnitLabel={activeUnitLabel}
      totalStars={totalStars}
      navItems={NAV_ITEMS}
      toasts={toasts}
      onTestVoice={handleTestVoice}
      onDismissToast={dismissToast}
    >
      <Outlet />
    </WorkbookShell>
  );
}
