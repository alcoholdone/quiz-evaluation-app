import { createFileRoute } from '@tanstack/react-router';
import { DictationPage } from '@/features/dictation/DictationPage';

export const Route = createFileRoute('/dictation')({
  component: DictationPage,
});
