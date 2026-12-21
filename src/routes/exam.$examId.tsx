import { createFileRoute } from '@tanstack/react-router';
import { ExamPage } from '@/features/game/ExamPage';

export const Route = createFileRoute('/exam/$examId')({
  component: ExamRoute,
});

function ExamRoute() {
  const { examId } = Route.useParams();
  return <ExamPage examId={examId} />;
}
