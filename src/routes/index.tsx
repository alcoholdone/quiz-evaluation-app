import { createFileRoute } from '@tanstack/react-router';
import { LessonShelfPage } from '@/features/shelf/LessonShelfPage';

export const Route = createFileRoute('/')({
  component: LessonShelfPage,
});
