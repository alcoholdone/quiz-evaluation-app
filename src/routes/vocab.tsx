import { createFileRoute } from '@tanstack/react-router';
import { PhaseStub } from '@/shared/ui/PhaseStub';

export const Route = createFileRoute('/vocab')({
  component: () => (
    <PhaseStub
      title="จัดการคำศัพท์เพิ่มเติม"
      description="กำลังย้ายฟอร์มเพิ่ม/ลบคำศัพท์เองต่อ Unit ใน Phase 3B"
    />
  ),
});
