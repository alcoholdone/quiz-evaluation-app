import { createFileRoute } from '@tanstack/react-router';
import { TestsHubPage } from '@/features/game/TestsHubPage';

interface TestsSearch {
  tab?: 'unit' | 'term';
}

export const Route = createFileRoute('/tests')({
  validateSearch: (search: Record<string, unknown>): TestsSearch => ({
    tab: search.tab === 'term' ? 'term' : 'unit',
  }),
  component: TestsRoute,
});

function TestsRoute() {
  const { tab } = Route.useSearch();
  return <TestsHubPage tab={tab ?? 'unit'} />;
}
