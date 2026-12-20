import { createFileRoute } from '@tanstack/react-router';
import { SpecialPracticePage } from '@/features/special/SpecialPracticePage';

export const Route = createFileRoute('/special')({
  component: SpecialPracticePage,
});
