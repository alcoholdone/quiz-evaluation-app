import { Gift, Lock, Sparkles, Star } from 'lucide-react';
import { type FormEvent, useId, useState } from 'react';
import { useAppStore } from '@/app/store';
import { makeUtterance, playFeedbackSounds } from '@/services/speech';
import { cn } from '@/shared/lib/cn';
import { ParentalLockDialog } from '@/shared/ui/ParentalLockDialog';
import { ParentSubNav } from '@/shared/ui/ParentSubNav';

const RATE_OPTIONS = [1, 2, 5, 10] as const;

export function RewardsPage() {
  const totalStars = useAppStore((s) => s.totalStars);
  const exchangeRate = useAppStore((s) => s.exchangeRate);
  const redeemLog = useAppStore((s) => s.redeemLog);
  const setExchangeRate = useAppStore((s) => s.setExchangeRate);
  const redeemStars = useAppStore((s) => s.redeemStars);
  const toggleRedeemPaid = useAppStore((s) => s.toggleRedeemPaid);
  const pushToast = useAppStore((s) => s.pushToast);

  const [starsInput, setStarsInput] = useState('');
  const [itemInput, setItemInput] = useState('แลกเงินรางวัล');
  const [lockState, setLockState] = useState<{
    open: boolean;
    reason: string;
    action: () => void;
  }>({ open: false, reason: '', action: () => undefined });

  const starsId = useId();
  const itemId = useId();

  const parsedStars = Number.parseInt(starsInput, 10);
  const isValidAmount = Number.isFinite(parsedStars) && parsedStars > 0;
  const isInsufficient = isValidAmount && parsedStars > totalStars;

  const openLock = (reason: string, action: () => void) => {
    setLockState({ open: true, reason, action });
  };

  const handleCheer = () => {
    playFeedbackSounds([
      makeUtterance(`เก่งมากเลย มีดาวสะสมทั้งหมด ${totalStars} ดวงแล้วจ้า`, 'th-TH', 1),
    ]);
    pushToast(`มีดาวสะสม ${totalStars} ดวง (มูลค่า ${totalStars * exchangeRate} บาท)`, 'ok');
  };

  const handleRedeemForm = (e: FormEvent) => {
    e.preventDefault();
    if (!isValidAmount) {
      pushToast('กรุณากรอกจำนวนดาวที่จะแลกให้ถูกต้อง', 'warn');
      return;
    }
    if (isInsufficient) {
      pushToast(`ดาวสะสมไม่เพียงพอ (มีอยู่ ${totalStars} ดวง)`, 'warn');
      return;
    }
    const label = itemInput.trim() || 'แลกเงินรางวัล';
    openLock(
      `ยืนยันการแลก ${parsedStars} ดาว เป็น "${label}" (มูลค่า ${parsedStars * exchangeRate} บาท)`,
      () => {
        if (redeemStars(parsedStars, label)) {
          setStarsInput('');
          pushToast(`แลก ${parsedStars} ดาวสำเร็จ`, 'ok');
          playFeedbackSounds([makeUtterance('แลกรางวัลสำเร็จแล้วจ้า เก่งมาก', 'th-TH', 1)]);
        }
      },
    );
  };

  return (
    <div className="space-y-5">
      <ParentSubNav active="rewards" />
      <div className="border-b border-dashed border-[#CBBFA9] pb-3">
        <p className="text-xs text-ink-muted">คลังดาว &amp; รางวัล · Rewards</p>
        <h1 className="mt-0.5 text-xl font-bold text-ink-strong">ดาวสะสมและร้านแลกรางวัล</h1>
      </div>

      {/* Star Bank Card */}
      <div className="wb-card flex flex-wrap items-center justify-between gap-4 rounded-lg bg-marigold-tint p-5">
        <div className="flex items-center gap-4">
          <div className="flex h-16 w-16 items-center justify-center rounded-md border-[1.5px] border-ink bg-card">
            <Star className="h-9 w-9 fill-marigold text-marigold" aria-hidden="true" />
          </div>
          <div>
            <div className="text-xs font-semibold text-[#7A5616]">ดาวสะสมปัจจุบัน</div>
            <div className="font-display text-4xl font-bold text-ink-strong tabular-nums">
              {totalStars} <span className="text-lg font-medium">ดวง</span>
            </div>
            <div className="text-xs text-[#7A5616]">
              อัตราปัจจุบัน 1 ดาว = {exchangeRate} บาท (รวมมูลค่า {totalStars * exchangeRate} บาท)
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={handleCheer}
          className="wb-btn inline-flex min-h-11 items-center gap-1.5 rounded-md bg-card px-4 py-2 text-xs font-semibold text-ink-strong"
        >
          <Sparkles className="h-4 w-4 text-marigold" aria-hidden="true" />
          ฉลองดาว
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {/* Exchange rate setting */}
        <section className="wb-card space-y-3 rounded-lg p-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-ink-strong">อัตราการแลกดาว</h2>
            <span className="inline-flex items-center gap-1 text-xs text-ink-muted">
              <Lock className="h-3 w-3" aria-hidden="true" />
              ล็อกผู้ปกครอง
            </span>
          </div>
          <div className="grid grid-cols-4 gap-2">
            {RATE_OPTIONS.map((rate) => {
              const active = rate === exchangeRate;
              return (
                <button
                  key={rate}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    if (rate === exchangeRate) return;
                    openLock(`เปลี่ยนอัตราแลกดาวเป็น 1 ดาว = ${rate} บาท`, () => {
                      setExchangeRate(rate);
                      pushToast(`เปลี่ยนอัตราเป็น 1 ดาว = ${rate} บาทแล้ว`, 'ok');
                    });
                  }}
                  className={cn(
                    'wb-btn min-h-11 rounded-md py-2 text-xs font-bold',
                    active ? 'border-sage bg-sage text-paper' : 'bg-card text-ink-strong',
                  )}
                >
                  {rate} บ.
                </button>
              );
            })}
          </div>
        </section>

        {/* Redeem form */}
        <section className="wb-card space-y-3 rounded-lg p-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-ink-strong">ขอแลกรางวัล</h2>
            <Gift className="h-4 w-4 text-coral" aria-hidden="true" />
          </div>
          <form onSubmit={handleRedeemForm} className="space-y-3">
            <div className="space-y-1">
              <label htmlFor={starsId} className="block text-xs font-semibold text-ink-strong">
                จำนวนดาวที่จะแลก
              </label>
              <input
                id={starsId}
                type="number"
                min={1}
                max={Math.max(1, totalStars)}
                value={starsInput}
                onChange={(e) => setStarsInput(e.target.value)}
                className="w-full rounded-md border-[1.5px] border-ink bg-card px-3 py-2 text-sm font-semibold text-ink-strong"
              />
              {isValidAmount && (
                <p
                  className={cn(
                    'text-xs font-semibold',
                    isInsufficient ? 'text-stamp-err' : 'text-stamp-ok',
                  )}
                >
                  {isInsufficient
                    ? `ดาวไม่พอ (มีอยู่ ${totalStars} ดวง)`
                    : `แลกได้มูลค่า ${parsedStars * exchangeRate} บาท`}
                </p>
              )}
            </div>

            <div className="space-y-1">
              <label htmlFor={itemId} className="block text-xs font-semibold text-ink-strong">
                รายการรางวัล / หมายเหตุ
              </label>
              <input
                id={itemId}
                type="text"
                value={itemInput}
                onChange={(e) => setItemInput(e.target.value)}
                className="w-full rounded-md border-[1.5px] border-ink bg-card px-3 py-2 text-sm text-ink-strong"
              />
            </div>

            <button
              type="submit"
              className="wb-btn inline-flex min-h-11 w-full items-center justify-center rounded-md bg-sage px-4 py-2 text-sm font-semibold text-paper"
            >
              ยืนยันการแลกดาว (ผู้ปกครอง)
            </button>
          </form>
        </section>
      </div>

      {/* History Table */}
      <section className="wb-card-flat overflow-x-auto rounded-lg">
        <table className="w-full min-w-[520px] border-collapse text-left text-xs">
          <caption className="border-b border-dashed border-[#D5C9B4] px-4 py-3 text-left text-sm font-bold text-ink-strong">
            ประวัติการแลกรางวัล
          </caption>
          <thead className="bg-desk text-[#5C4F45]">
            <tr>
              <th scope="col" className="px-4 py-2.5 font-semibold">
                วันที่
              </th>
              <th scope="col" className="px-4 py-2.5 font-semibold">
                รายการ
              </th>
              <th scope="col" className="px-4 py-2.5 font-semibold">
                ดาวที่ใช้
              </th>
              <th scope="col" className="px-4 py-2.5 font-semibold">
                มูลค่า
              </th>
              <th scope="col" className="px-4 py-2.5 font-semibold">
                สถานะ
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-dashed divide-[#D5C9B4]">
            {redeemLog.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-ink-muted">
                  ยังไม่มีประวัติการแลกรางวัล
                </td>
              </tr>
            ) : (
              redeemLog.map((entry) => (
                <tr key={entry.id}>
                  <td className="px-4 py-2.5 tabular-nums">{entry.dateLabel}</td>
                  <td className="px-4 py-2.5 font-medium text-ink-strong">{entry.item}</td>
                  <td className="px-4 py-2.5 tabular-nums">{entry.stars} ดาว</td>
                  <td className="px-4 py-2.5 tabular-nums">{entry.baht} บาท</td>
                  <td className="px-4 py-2.5">
                    <button
                      type="button"
                      onClick={() =>
                        openLock(
                          `เปลี่ยนสถานะรายการ "${entry.item}" เป็น ${entry.paid ? 'รอจ่าย' : 'จ่ายแล้ว'}`,
                          () => toggleRedeemPaid(entry.id),
                        )
                      }
                      className={cn(
                        'rounded border px-2 py-0.5 font-semibold',
                        entry.paid
                          ? 'border-stamp-ok bg-stamp-ok-bg text-stamp-ok'
                          : 'border-marigold bg-marigold-tint text-[#7A5616]',
                      )}
                    >
                      {entry.paid ? 'จ่ายแล้ว' : 'รอจ่าย'}
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>

      <ParentalLockDialog
        open={lockState.open}
        reason={lockState.reason}
        onApproved={lockState.action}
        onClose={() => setLockState((prev) => ({ ...prev, open: false }))}
      />
    </div>
  );
}
