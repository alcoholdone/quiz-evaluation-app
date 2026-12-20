import { createFileRoute } from '@tanstack/react-router';
import { VocabManagerPage } from '@/features/vocab/VocabManagerPage';

export const Route = createFileRoute('/vocab')({
  component: VocabManagerPage,
});
