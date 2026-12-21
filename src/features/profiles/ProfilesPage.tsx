import {
  Cloud,
  CloudOff,
  Download,
  LogOut,
  Pencil,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { type FormEvent, useEffect, useId, useRef, useState } from 'react';
import { useAppStore } from '@/app/store';
import { exportBackupJson } from '@/services/storage';
import { cn } from '@/shared/lib/cn';
import { ParentalLockDialog } from '@/shared/ui/ParentalLockDialog';
import { ParentSubNav } from '@/shared/ui/ParentSubNav';

const AVATARS = ['🎒', '🐻', '🦊', '🐱', '🚀', '🌻', '🦖', '⭐'] as const;

export function ProfilesPage() {
  const activeProfileId = useAppStore((s) => s.activeProfileId);
  const profiles = useAppStore((s) => s.profiles);
  const legacyMigratedAt = useAppStore((s) => s.legacyMigratedAt);
  const authUser = useAppStore((s) => s.authUser);
  const syncStatus = useAppStore((s) => s.syncStatus);
  const switchProfile = useAppStore((s) => s.switchProfile);
  const createProfile = useAppStore((s) => s.createProfile);
  const renameProfile = useAppStore((s) => s.renameProfile);
  const deleteProfile = useAppStore((s) => s.deleteProfile);
  const setAuthUser = useAppStore((s) => s.setAuthUser);
  const setSyncStatus = useAppStore((s) => s.setSyncStatus);
  const applyRemoteFamilySnapshot = useAppStore((s) => s.applyRemoteFamilySnapshot);
  const getPersistedSnapshot = useAppStore((s) => s.getPersistedSnapshot);
  const pushToast = useAppStore((s) => s.pushToast);

  const [name, setName] = useState('');
  const [grade, setGrade] = useState('ป.1');
  const [avatar, setAvatar] = useState<string>(AVATARS[1]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editGrade, setEditGrade] = useState('ป.1');
  const [editAvatar, setEditAvatar] = useState<string>(AVATARS[0]);
  const [lockState, setLockState] = useState<{
    open: boolean;
    reason: string;
    action: () => void;
  }>({ open: false, reason: '', action: () => undefined });

  const nameId = useId();
  const gradeId = useId();
  const syncModRef = useRef<typeof import('@/services/firebase/sync') | null>(null);

  useEffect(() => {
    let active = true;
    void import('@/services/firebase/sync').then((mod) => {
      if (!active) return;
      syncModRef.current = mod;
      mod.preloadFirebaseSync();
    });
    return () => {
      active = false;
    };
  }, []);

  const profileList = Object.values(profiles).sort((a, b) => a.createdAt - b.createdAt);

  const handleCreate = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      pushToast('กรุณากรอกชื่อโปรไฟล์ลูก', 'warn');
      return;
    }
    createProfile({ name: trimmed, avatar, grade: grade.trim() || 'ป.1' });
    setName('');
    pushToast(`สร้างและสลับไปโปรไฟล์ "${trimmed}" แล้ว`, 'ok');
  };

  const handleSignIn = () => {
    setSyncStatus('connecting');
    const run = (mod: typeof import('@/services/firebase/sync')) => {
      void mod
        .signInWithGoogle()
        .then(async (user) => {
          if (!user) return; // Redirect login will complete after page reload.
          setAuthUser(user);
          setSyncStatus('syncing');
          const merged = await mod.pullAndSyncFamily(user.uid, getPersistedSnapshot());
          applyRemoteFamilySnapshot(merged);
          setSyncStatus('synced');
          pushToast(`เข้าสู่ระบบและซิงค์ข้อมูลเรียบร้อย (${user.email ?? 'Google'})`, 'ok');
        })
        .catch(() => {
          setSyncStatus('error');
          pushToast('เข้าสู่ระบบหรือซิงค์ไม่สำเร็จ กรุณาลองอีกครั้ง', 'warn');
        });
    };

    if (syncModRef.current) {
      run(syncModRef.current);
      return;
    }
    void import('@/services/firebase/sync')
      .then((mod) => {
        syncModRef.current = mod;
        run(mod);
      })
      .catch(() => {
        setSyncStatus('error');
        pushToast('เข้าสู่ระบบหรือซิงค์ไม่สำเร็จ กรุณาลองอีกครั้ง', 'warn');
      });
  };

  const handleManualSync = async () => {
    if (!authUser) return;
    setSyncStatus('syncing');
    try {
      const mod = await import('@/services/firebase/sync');
      const merged = await mod.pullAndSyncFamily(authUser.uid, getPersistedSnapshot());
      applyRemoteFamilySnapshot(merged);
      setSyncStatus('synced');
      pushToast('ซิงค์ข้อมูลกับ Cloud เรียบร้อยแล้ว', 'ok');
    } catch {
      setSyncStatus('error');
      pushToast('ซิงค์ข้อมูลไม่สำเร็จ ข้อมูลยังเก็บปลอดภัยในเครื่อง', 'warn');
    }
  };

  const handleSignOut = async () => {
    try {
      const mod = await import('@/services/firebase/sync');
      await mod.signOutFromCloud();
      setAuthUser(null);
      setSyncStatus('offline');
      pushToast('ออกจากระบบแล้ว — ใช้งานแบบออฟไลน์ต่อได้ปกติ', 'info');
    } catch {
      pushToast('ออกจากระบบไม่สำเร็จ', 'warn');
    }
  };

  const handleDownloadBackup = () => {
    const json = exportBackupJson(getPersistedSnapshot());
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `quiz-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast('ดาวน์โหลดไฟล์สำรองข้อมูลเรียบร้อยแล้ว', 'ok');
  };

  const statusLabel =
    syncStatus === 'synced'
      ? 'ซิงค์แล้ว'
      : syncStatus === 'syncing' || syncStatus === 'connecting'
        ? 'กำลังซิงค์...'
        : syncStatus === 'error'
          ? 'ซิงค์ไม่สำเร็จ'
          : 'ออฟไลน์ในเครื่อง';

  return (
    <div className="space-y-5">
      <ParentSubNav active="profiles" />
      <div className="border-b border-dashed border-[#CBBFA9] pb-3">
        <p className="text-xs text-ink-muted">โปรไฟล์ครอบครัว &amp; ซิงค์ข้อมูล · Family Sync</p>
        <h1 className="mt-0.5 text-xl font-bold text-ink-strong">จัดการโปรไฟล์และการสำรองข้อมูล</h1>
      </div>

      {/* Profiles Grid */}
      <section className="space-y-3">
        <h2 className="text-sm font-bold text-ink-strong">โปรไฟล์นักเรียน ({profileList.length})</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {profileList.map((profile) => {
            const active = profile.id === activeProfileId;
            const isEditing = editingId === profile.id;
            return (
              <div
                key={profile.id}
                className={cn(
                  'wb-card flex flex-col gap-3 rounded-lg p-4',
                  active && 'ring-2 ring-sage ring-offset-2 ring-offset-paper',
                )}
              >
                {isEditing ? (
                  <form
                    className="space-y-3"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const trimmed = editName.trim();
                      if (!trimmed) {
                        pushToast('กรุณากรอกชื่อโปรไฟล์', 'warn');
                        return;
                      }
                      renameProfile(profile.id, {
                        name: trimmed,
                        avatar: editAvatar,
                        grade: editGrade.trim() || 'ป.1',
                      });
                      setEditingId(null);
                      pushToast('บันทึกการแก้ไขโปรไฟล์แล้ว', 'ok');
                    }}
                  >
                    <div className="space-y-1.5">
                      <label
                        htmlFor={`edit-name-${profile.id}`}
                        className="block text-xs font-semibold text-ink-strong"
                      >
                        ชื่อโปรไฟล์
                      </label>
                      <input
                        id={`edit-name-${profile.id}`}
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        maxLength={40}
                        className="w-full rounded-md border border-ink bg-paper px-2.5 py-1.5 text-sm text-ink-strong focus:outline-none focus:ring-2 focus:ring-sage"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label
                        htmlFor={`edit-grade-${profile.id}`}
                        className="block text-xs font-semibold text-ink-strong"
                      >
                        ระดับชั้น
                      </label>
                      <input
                        id={`edit-grade-${profile.id}`}
                        type="text"
                        value={editGrade}
                        onChange={(e) => setEditGrade(e.target.value)}
                        maxLength={20}
                        className="w-full rounded-md border border-ink bg-paper px-2.5 py-1.5 text-sm text-ink-strong focus:outline-none focus:ring-2 focus:ring-sage"
                      />
                    </div>
                    <fieldset className="space-y-1.5">
                      <legend className="text-xs font-semibold text-ink-strong">รูปประจำตัว</legend>
                      <div className="flex flex-wrap gap-1.5">
                        {AVATARS.map((ico) => (
                          <button
                            key={ico}
                            type="button"
                            aria-pressed={editAvatar === ico}
                            onClick={() => setEditAvatar(ico)}
                            className={cn(
                              'flex h-9 w-9 items-center justify-center rounded-md border text-lg',
                              editAvatar === ico
                                ? 'border-sage bg-sage-tint ring-1 ring-sage'
                                : 'border-rule bg-paper',
                            )}
                          >
                            {ico}
                          </button>
                        ))}
                      </div>
                    </fieldset>
                    <div className="flex gap-2 pt-1">
                      <button
                        type="submit"
                        className="wb-btn min-h-9 flex-1 rounded bg-sage px-3 py-1.5 text-xs font-semibold text-paper"
                      >
                        บันทึก
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="wb-btn min-h-9 rounded bg-desk px-3 py-1.5 text-xs font-semibold text-ink-strong"
                      >
                        ยกเลิก
                      </button>
                    </div>
                  </form>
                ) : (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-3">
                        <span
                          aria-hidden="true"
                          className="flex h-12 w-12 items-center justify-center rounded-md border border-rule bg-[#F7F3EA] text-2xl"
                        >
                          {profile.avatar}
                        </span>
                        <div>
                          <div className="font-bold text-ink-strong">{profile.name}</div>
                          <div className="text-xs text-ink-muted">
                            {profile.grade} · {profile.data.totalStars} ดาว
                          </div>
                        </div>
                      </div>
                      {active && (
                        <span className="rounded border border-sage bg-sage-tint px-2 py-0.5 text-xs font-semibold text-sage">
                          ใช้งานอยู่
                        </span>
                      )}
                    </div>

                    <div className="flex gap-2 border-t border-dashed border-[#E2D8C7] pt-2.5">
                      <button
                        type="button"
                        disabled={active}
                        onClick={() => {
                          switchProfile(profile.id);
                          pushToast(`สลับไปโปรไฟล์ "${profile.name}" แล้ว`, 'ok');
                        }}
                        className="wb-btn min-h-9 flex-1 rounded bg-sage px-3 py-1.5 text-xs font-semibold text-paper disabled:bg-desk disabled:text-ink-muted"
                      >
                        {active ? 'โปรไฟล์ปัจจุบัน' : 'สลับใช้งาน'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(profile.id);
                          setEditName(profile.name);
                          setEditGrade(profile.grade);
                          setEditAvatar(profile.avatar);
                        }}
                        aria-label={`แก้ไขโปรไฟล์ ${profile.name}`}
                        className="wb-btn inline-flex min-h-9 items-center gap-1 rounded bg-card px-2.5 py-1.5 text-xs font-semibold text-ink-strong"
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        แก้ไข
                      </button>
                      {profile.id !== 'default' && (
                        <button
                          type="button"
                          onClick={() =>
                            setLockState({
                              open: true,
                              reason: `ยืนยันการลบโปรไฟล์ "${profile.name}" (ประวัติและดาวในโปรไฟล์นี้จะหายจากเครื่อง)`,
                              action: () => {
                                if (deleteProfile(profile.id)) {
                                  pushToast(`ลบโปรไฟล์ "${profile.name}" แล้ว`, 'ok');
                                }
                              },
                            })
                          }
                          aria-label={`ลบโปรไฟล์ ${profile.name}`}
                          className="wb-btn inline-flex h-9 w-9 items-center justify-center rounded border-stamp-err bg-stamp-err-bg text-stamp-err"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {/* Add Child Profile */}
        <section className="wb-card space-y-3 rounded-lg p-4">
          <h2 className="text-sm font-bold text-ink-strong">เพิ่มโปรไฟล์นักเรียนใหม่</h2>
          <form onSubmit={handleCreate} className="space-y-3">
            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2 space-y-1">
                <label htmlFor={nameId} className="block text-xs font-semibold text-ink-strong">
                  ชื่อเล่นนักเรียน *
                </label>
                <input
                  id={nameId}
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="เช่น น้องมินิ"
                  className="w-full rounded-md border-[1.5px] border-ink bg-card px-3 py-2 text-sm text-ink-strong"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor={gradeId} className="block text-xs font-semibold text-ink-strong">
                  ระดับชั้น
                </label>
                <input
                  id={gradeId}
                  type="text"
                  value={grade}
                  onChange={(e) => setGrade(e.target.value)}
                  className="w-full rounded-md border-[1.5px] border-ink bg-card px-3 py-2 text-sm text-ink-strong"
                />
              </div>
            </div>

            <fieldset className="space-y-1">
              <legend className="text-xs font-semibold text-ink-strong">เลือกสัญลักษณ์</legend>
              <div className="flex flex-wrap gap-1.5">
                {AVATARS.map((icon) => (
                  <button
                    key={icon}
                    type="button"
                    aria-pressed={avatar === icon}
                    onClick={() => setAvatar(icon)}
                    className={cn(
                      'wb-btn flex h-10 w-10 items-center justify-center rounded-md text-xl',
                      avatar === icon ? 'border-sage bg-sage-tint' : 'bg-card',
                    )}
                  >
                    {icon}
                  </button>
                ))}
              </div>
            </fieldset>

            <button
              type="submit"
              className="wb-btn inline-flex min-h-10 w-full items-center justify-center gap-1.5 rounded-md bg-sage px-4 py-2 text-xs font-semibold text-paper"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              สร้างโปรไฟล์ใหม่
            </button>
          </form>
        </section>

        {/* Cloud Sync & Backup */}
        <section className="wb-card space-y-4 rounded-lg p-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-ink-strong">ซิงค์ข้ามเครื่อง (Firebase)</h2>
            <span
              className={cn(
                'inline-flex items-center gap-1 rounded border px-2 py-0.5 text-xs font-semibold',
                syncStatus === 'synced'
                  ? 'border-stamp-ok bg-stamp-ok-bg text-stamp-ok'
                  : syncStatus === 'error'
                    ? 'border-stamp-err bg-stamp-err-bg text-stamp-err'
                    : 'border-rule bg-desk text-ink-muted',
              )}
            >
              {syncStatus === 'synced' ? (
                <Cloud className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <CloudOff className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {statusLabel}
            </span>
          </div>

          {!authUser ? (
            <div className="space-y-3 text-xs text-ink-muted">
              <p>
                แอปเก็บข้อมูลออฟไลน์ในเครื่องได้ทันที หากต้องการซิงค์ดาวและประวัติระหว่าง iPad ↔ คอม
                กรุณาเข้าสู่ระบบด้วยบัญชี Google ที่ได้รับอนุญาต
              </p>
              <button
                type="button"
                onClick={() => void handleSignIn()}
                disabled={syncStatus === 'connecting'}
                className="wb-btn inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-md bg-cobalt px-4 py-2 text-sm font-semibold text-paper"
              >
                <Cloud className="h-4 w-4" aria-hidden="true" />
                เข้าสู่ระบบด้วย Google
              </button>
            </div>
          ) : (
            <div className="space-y-3 text-xs">
              <div className="rounded-md border border-rule bg-[#F7F3EA] px-3 py-2 text-ink">
                ล็อกอินแล้ว: <strong>{authUser.email ?? authUser.displayName ?? authUser.uid}</strong>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => void handleManualSync()}
                  disabled={syncStatus === 'syncing'}
                  className="wb-btn inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-md bg-sage px-3 py-2 font-semibold text-paper"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  ซิงค์ตอนนี้
                </button>
                <button
                  type="button"
                  onClick={() => void handleSignOut()}
                  className="wb-btn inline-flex min-h-10 items-center justify-center gap-1.5 rounded-md bg-desk px-3 py-2 font-semibold text-ink-strong"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  ออก
                </button>
              </div>
            </div>
          )}

          <div className="space-y-2 border-t border-dashed border-[#D5C9B4] pt-3">
            {legacyMigratedAt !== undefined && (
              <div className="flex items-center gap-1.5 text-xs font-semibold text-stamp-ok">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                ย้ายข้อมูลเดิม (v1 → v2) เรียบร้อยแล้วและสำรองข้อมูลเดิมไว้ปลอดภัย
              </div>
            )}
            <button
              type="button"
              onClick={handleDownloadBackup}
              className="wb-btn inline-flex min-h-10 w-full items-center justify-center gap-1.5 rounded-md bg-card px-3 py-2 text-xs font-semibold text-ink-strong"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              ดาวน์โหลดไฟล์สำรองข้อมูล (JSON)
            </button>
          </div>
        </section>
      </div>

      <ParentalLockDialog
        open={lockState.open}
        reason={lockState.reason}
        onApproved={lockState.action}
        onClose={() => setLockState((prev) => ({ ...prev, open: false }))}
      />
    </div>
  );
}
