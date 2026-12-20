import { createFileRoute } from '@tanstack/react-router';
import { PhaseStub } from '@/shared/ui/PhaseStub';

export const Route = createFileRoute('/dashboard')({
  component: () => (
    <PhaseStub
      title="รายงานผลสำหรับผู้ปกครอง"
      description="กำลังย้ายกราฟ Chart.js, แยกทักษะ, เฉลยรายข้อ และคำแนะนำผู้ปกครองใน Phase 3B"
    />
  ),
});
