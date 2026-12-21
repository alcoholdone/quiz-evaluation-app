import { registerSW } from 'virtual:pwa-register';
import { useAppStore } from './store';

let triggerReloadFn: ((reloadPage?: boolean) => Promise<void>) | null = null;
let registered = false;

export function registerPwaUpdates(): void {
  if (registered || typeof window === 'undefined') return;
  registered = true;

  triggerReloadFn = registerSW({
    immediate: true,
    onNeedRefresh() {
      useAppStore.getState().setPwaUpdateReady(true);
    },
    onOfflineReady() {
      useAppStore.getState().pushToast('บันทึกแอปสำหรับใช้งานออฟไลน์เรียบร้อยแล้ว', 'ok');
    },
  });
}

export async function applyPwaUpdate(): Promise<void> {
  if (triggerReloadFn) {
    await triggerReloadFn(true);
  } else {
    window.location.reload();
  }
}
