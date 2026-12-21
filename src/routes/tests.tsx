import { createFileRoute } from '@tanstack/react-router';
import { TestsHubPage } from '@/features/game/TestsHubPage';

export const Route = createFileRoute('/tests')({
  component: TestsHubPage,
});
