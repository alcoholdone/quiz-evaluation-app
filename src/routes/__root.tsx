import { createRootRoute, Outlet } from '@tanstack/react-router';
import { useEffect } from 'react';
import { applyPwaUpdate } from '@/app/pwa';
import { useAppStore } from '@/app/store';
import { getUnitMeta } from '@/content/registry';
import { testAndResetVoice } from '@/services/speech';
import { STORAGE_KEYS } from '@/services/storage';
import { useOnlineStatus } from '@/shared/hooks/useOnlineStatus';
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
  { to: '/profiles', label: 'โปรไฟล์' },
] as const;

export const Route = createRootRoute({
  component: RootLayout,
});

function RootLayout() {
  const isOnline = useOnlineStatus();
  const activeUnitId = useAppStore((s) => s.activeUnitId);
  const activeProfileId = useAppStore((s) => s.activeProfileId);
  const profiles = useAppStore((s) => s.profiles);
  const syncStatus = useAppStore((s) => s.syncStatus);
  const pwaUpdateReady = useAppStore((s) => s.pwaUpdateReady);
  const totalStars = useAppStore((s) => s.totalStars);
  const toasts = useAppStore((s) => s.toasts);
  const setAuthUser = useAppStore((s) => s.setAuthUser);
  const setSyncStatus = useAppStore((s) => s.setSyncStatus);
  const pushToast = useAppStore((s) => s.pushToast);
  const dismissToast = useAppStore((s) => s.dismissToast);

  // Resume Firebase Auth listener lazily ONLY if user previously signed in.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.localStorage.getItem(STORAGE_KEYS.AUTH_HINT) !== '1') return;

    let unsub: (() => void) | undefined;
    let cancelled = false;
    void import('@/services/firebase/sync')
      .then((mod) =>
        mod.subscribeToAuthState((user) => {
          if (cancelled) return;
          setAuthUser(user);
          setSyncStatus(user ? 'synced' : 'offline');
        }),
      )
      .then((fn) => {
        if (cancelled) fn();
        else unsub = fn;
      })
      .catch(() => {
        if (!cancelled) setSyncStatus('offline');
      });

    return () => {
      cancelled = true;
      unsub?.();
    };
  }, [setAuthUser, setSyncStatus]);

  const meta = getUnitMeta(activeUnitId);
  const activeUnitLabel = meta
    ? `${meta.code}: ${meta.titleEn} · ${meta.titleTh}`
    : 'Workbook Vol. 1';

  const activeProfile = profiles[activeProfileId];
  const activeProfileLabel = activeProfile
    ? `${activeProfile.avatar} ${activeProfile.name}`
    : '🎒 โปรไฟล์';

  const handleTestVoice = () => {
    const result = testAndResetVoice();
    pushToast(result.message, result.ok ? 'ok' : 'warn');
  };

  return (
    <WorkbookShell
      activeUnitLabel={activeUnitLabel}
      activeProfileLabel={activeProfileLabel}
      syncStatus={syncStatus}
      isOnline={isOnline}
      pwaUpdateReady={pwaUpdateReady}
      totalStars={totalStars}
      navItems={NAV_ITEMS}
      toasts={toasts}
      onTestVoice={handleTestVoice}
      onApplyPwaUpdate={() => void applyPwaUpdate()}
      onDismissToast={dismissToast}
    >
      <Outlet />
    </WorkbookShell>
  );
}
