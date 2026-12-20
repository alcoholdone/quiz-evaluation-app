import { createFileRoute } from '@tanstack/react-router';
import { PhaseStub } from '@/shared/ui/PhaseStub';

export const Route = createFileRoute('/dictation')({
  component: () => (
    <PhaseStub
      title="เขียนตามคำบอก (Dictation)"
      description="กำลังย้ายทั้ง 7 รอบ (r1–r7), โหมดทบทวนก่อนสอบ และประวัติคะแนนใน Phase 3B"
    />
  ),
});
