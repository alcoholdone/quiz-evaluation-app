import { createFileRoute } from '@tanstack/react-router';
import { PhaseStub } from '@/shared/ui/PhaseStub';

export const Route = createFileRoute('/special')({
  component: () => (
    <PhaseStub
      title="แบบฝึกพิเศษ Unit 3"
      description="กำลังย้ายกิจกรรมพิเศษทั้ง 4 แบบ (What's this?, What are these?, How many?, Fill in the blank) ใน Phase 3B"
    />
  ),
});
