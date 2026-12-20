import { createFileRoute } from '@tanstack/react-router';
import { PhaseStub } from '@/shared/ui/PhaseStub';

export const Route = createFileRoute('/rewards')({
  component: () => (
    <PhaseStub
      title="ร้านแลกรางวัล & ดาวสะสม"
      description="กำลังย้ายระบบแลกดาว, Parental Lock และประวัติการจ่ายรางวัลใน Phase 3B"
    />
  ),
});
