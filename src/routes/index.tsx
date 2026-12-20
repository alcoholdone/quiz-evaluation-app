import { createFileRoute } from '@tanstack/react-router';
import { listExams, listUnits } from '@/content/registry';

export const Route = createFileRoute('/')({
  component: HomePage,
});

function HomePage() {
  const units = listUnits();
  const exams = listExams();

  return (
    <section className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">คำศัพท์ ป.1 (v2 Bootstrap)</h1>
        <p className="text-sm text-stone-600">
          ค้นพบบทเรียน {units.length} บท และชุดสอบ {exams.length} ชุดจาก content registry
        </p>
      </header>

      <div className="space-y-2">
        <h2 className="text-sm font-medium text-stone-700">Units</h2>
        <ul className="divide-y divide-stone-200 rounded-lg border border-stone-200 bg-white">
          {units.map((unit) => (
            <li key={unit.id} className="flex items-center justify-between px-4 py-3 text-sm">
              <span>
                {unit.code}: {unit.titleEn} ({unit.titleTh})
              </span>
              <span className="text-xs text-stone-500">Term {unit.term}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="space-y-2">
        <h2 className="text-sm font-medium text-stone-700">Exams</h2>
        <ul className="divide-y divide-stone-200 rounded-lg border border-stone-200 bg-white">
          {exams.map((exam) => (
            <li key={exam.id} className="flex items-center justify-between px-4 py-3 text-sm">
              <span>{exam.title}</span>
              <span className="text-xs text-stone-500">{exam.questionCount} ข้อ</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
