import { createRootRoute, Link, Outlet, useRouterState } from '@tanstack/react-router';
import { BookOpen, Lock, LogIn } from 'lucide-react';
import { useCallback, useEffect, useRef } from 'react';
import { applyPwaUpdate } from '@/app/pwa';
import { type AuthUserInfo, useAppStore } from '@/app/store';
import { getUnitMeta } from '@/content/registry';
import { testAndResetVoice } from '@/services/speech';
import { useOnlineStatus } from '@/shared/hooks/useOnlineStatus';
import { WorkbookShell } from '@/shared/ui/WorkbookShell';

const NAV_ITEMS = [
  { to: '/', label: 'สารบัญ' },
  { to: '/learn', label: 'บทเรียน' },
  { to: '/dictation', label: 'เขียนตามคำบอก' },
  {
    to: '/tests',
    label: 'แบบทดสอบ',
    matchPrefixes: ['/tests', '/game', '/special', '/exam'],
  },
  {
    to: '/parent',
    label: 'ผู้ปกครอง',
    matchPrefixes: ['/parent', '/dashboard', '/rewards', '/vocab', '/profiles'],
  },
] as const;

function getFirebaseErrorCode(err: unknown): string | null {
  if (typeof err === 'object' && err !== null && 'code' in err) {
    const code = (err as { code?: unknown }).code;
    return typeof code === 'string' ? code : null;
  }
  return null;
}

export const Route = createRootRoute({
  component: RootLayout,
});

function RootLayout() {
  const isOnline = useOnlineStatus();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const activeUnitId = useAppStore((s) => s.activeUnitId);
  const authUser = useAppStore((s) => s.authUser);
  const syncStatus = useAppStore((s) => s.syncStatus);
  const pwaUpdateReady = useAppStore((s) => s.pwaUpdateReady);
  const totalStars = useAppStore((s) => s.totalStars);
  const toasts = useAppStore((s) => s.toasts);
  const setAuthUser = useAppStore((s) => s.setAuthUser);
  const setSyncStatus = useAppStore((s) => s.setSyncStatus);
  const applyRemoteFamilySnapshot = useAppStore((s) => s.applyRemoteFamilySnapshot);
  const pushToast = useAppStore((s) => s.pushToast);
  const dismissToast = useAppStore((s) => s.dismissToast);

  const syncModRef = useRef<typeof import('@/services/firebase/sync') | null>(null);
  const syncedUidRef = useRef<string | null>(null);
  const wasOfflineRef = useRef<boolean>(!isOnline);

  const runInitialSync = useCallback(
    async (mod: typeof import('@/services/firebase/sync'), user: AuthUserInfo) => {
      if (syncedUidRef.current === user.uid) return;
      syncedUidRef.current = user.uid;
      setSyncStatus('syncing');
      try {
        const merged = await mod.pullAndSyncFamily(
          user.uid,
          useAppStore.getState().getPersistedSnapshot(),
        );
        applyRemoteFamilySnapshot(merged);
        setSyncStatus('synced');
        pushToast(`เข้าสู่ระบบและซิงค์ข้อมูลเรียบร้อย (${user.email ?? 'Google'})`, 'ok');
      } catch {
        syncedUidRef.current = null;
        setSyncStatus('error');
        pushToast('ซิงค์ข้อมูลไม่สำเร็จ กรุณาลองกดซิงค์อีกครั้ง', 'warn');
      }
    },
    [applyRemoteFamilySnapshot, pushToast, setSyncStatus],
  );

  // Preload Firebase chunks after mount (keeps initial JS bundle free of Firebase)
  // and listen for both session resume & redirect-based Google sign-in.
  useEffect(() => {
    let unsub: (() => void) | undefined;
    let cancelled = false;

    void import('@/services/firebase/sync')
      .then((mod) => {
        if (cancelled) return undefined;
        syncModRef.current = mod;
        mod.preloadFirebaseSync();
        return mod.subscribeToAuthState((user) => {
          if (cancelled) return;
          if (user) {
            setAuthUser(user);
            if (typeof navigator === 'undefined' || navigator.onLine) {
              void runInitialSync(mod, user);
            } else {
              setSyncStatus('offline');
            }
          } else if (typeof navigator === 'undefined' || navigator.onLine) {
            setAuthUser(null);
            syncedUidRef.current = null;
            setSyncStatus('offline');
          } else {
            // Keep cached offline session intact when device has no network.
            setSyncStatus('offline');
          }
        });
      })
      .then((fn) => {
        if (!fn) return;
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
  }, [runInitialSync, setAuthUser, setSyncStatus]);

  // Automatically re-sync offline progress when internet connection returns.
  useEffect(() => {
    if (!isOnline) {
      wasOfflineRef.current = true;
      return;
    }
    if (wasOfflineRef.current && authUser && syncModRef.current) {
      wasOfflineRef.current = false;
      syncedUidRef.current = null;
      void runInitialSync(syncModRef.current, authUser);
    }
  }, [isOnline, authUser, runInitialSync]);

  const handleSignIn = useCallback(() => {
    setSyncStatus('connecting');
    const cachedMod = syncModRef.current;

    const run = (mod: typeof import('@/services/firebase/sync')) => {
      // Called synchronously when cachedMod is ready so iPad Safari preserves the user gesture.
      void mod
        .signInWithGoogle()
        .then((user) => {
          if (!user) return; // Redirect flow will complete after reload.
          setAuthUser(user);
          void runInitialSync(mod, user);
        })
        .catch((err: unknown) => {
          const code = getFirebaseErrorCode(err);
          if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
            setSyncStatus('offline');
            pushToast('ยกเลิกการเข้าสู่ระบบ', 'info');
            return;
          }
          setSyncStatus('offline');
          pushToast('เข้าสู่ระบบไม่สำเร็จ กรุณาลองอีกครั้ง', 'warn');
        });
    };

    if (cachedMod) {
      run(cachedMod);
      return;
    }

    void import('@/services/firebase/sync')
      .then((mod) => {
        syncModRef.current = mod;
        run(mod);
      })
      .catch(() => {
        setSyncStatus('offline');
        pushToast('ไม่สามารถเชื่อมต่อระบบเข้าสู่ระบบได้', 'warn');
      });
  }, [pushToast, runInitialSync, setAuthUser, setSyncStatus]);

  const meta = getUnitMeta(activeUnitId);
  const activeUnitLabel = meta
    ? `${meta.code}: ${meta.titleEn} · ${meta.titleTh}`
    : 'Workbook Vol. 1';

  const handleTestVoice = () => {
    const result = testAndResetVoice();
    pushToast(result.message, result.ok ? 'ok' : 'warn');
  };

  const isPublicRoute = pathname === '/' || pathname === '/learn' || pathname.startsWith('/learn/');
  const isBlockedByAuth = !authUser && !isPublicRoute;

  return (
    <WorkbookShell
      activeUnitLabel={activeUnitLabel}
      isOnline={isOnline}
      isAuthenticated={Boolean(authUser)}
      syncStatus={syncStatus}
      pwaUpdateReady={pwaUpdateReady}
      totalStars={totalStars}
      navItems={NAV_ITEMS}
      toasts={toasts}
      onSignIn={handleSignIn}
      onTestVoice={handleTestVoice}
      onApplyPwaUpdate={() => void applyPwaUpdate()}
      onDismissToast={dismissToast}
    >
      {isBlockedByAuth ? (
        <section className="mx-auto my-6 max-w-md space-y-4 rounded-lg border-[1.5px] border-ink bg-card p-6 text-center shadow-[3px_3px_0_var(--color-shadow)]">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-md border-[1.5px] border-ink bg-desk text-ink-strong">
            <Lock className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-lg font-bold text-ink-strong">เข้าสู่ระบบเพื่อเริ่มทำแบบฝึกหัด</h1>
            <p className="text-sm text-ink-muted">
              หากยังไม่เข้าสู่ระบบ จะสามารถเปิดดูได้เฉพาะ <strong>สารบัญ</strong> และ <strong>บทเรียน</strong>{' '}
              — เข้าสู่ระบบด้วย Google เพื่อปลดล็อกเขียนตามคำบอก, แบบทดสอบ และบันทึกดาว
            </p>
          </div>
          <div className="flex flex-col gap-2.5 pt-1">
            <button
              type="button"
              onClick={handleSignIn}
              disabled={syncStatus === 'connecting'}
              className="wb-btn inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-md bg-sage px-4 py-2 text-sm font-semibold text-paper disabled:opacity-60"
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              {syncStatus === 'connecting' ? 'กำลังเข้าสู่ระบบ...' : 'เข้าสู่ระบบด้วย Google'}
            </button>
            <Link
              to="/learn"
              className="wb-btn inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-md bg-desk px-4 py-2 text-sm font-semibold text-ink-strong"
            >
              <BookOpen className="h-4 w-4" aria-hidden="true" />
              กลับไปหน้าบทเรียน
            </Link>
          </div>
        </section>
      ) : (
        <Outlet />
      )}
    </WorkbookShell>
  );
}
