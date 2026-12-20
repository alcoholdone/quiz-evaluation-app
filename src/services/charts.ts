import type { Chart } from 'chart.js';
import type { SkillScore } from '@/engine';
import type { QuizHistoryEntry } from '@/services/storage';

const INK = '#3D332C';
const INK_MUTED = '#736459';
const RULE = '#CFC3AE';
const SAGE = '#3A6351';
const SAGE_TINT = 'rgba(58, 99, 81, 0.16)';
const MARIGOLD = '#B88424';
const CORAL = '#B85A3A';

export async function renderScoreTrendChart(
  canvas: HTMLCanvasElement,
  entries: readonly QuizHistoryEntry[],
): Promise<Chart> {
  const { Chart: ChartCtor } = await import('chart.js/auto');
  const recent = entries.slice(-12);

  return new ChartCtor(canvas, {
    type: 'line',
    data: {
      labels: recent.map((e, i) => `#${i + 1} ${e.dateLabel}`),
      datasets: [
        {
          label: 'คะแนน (เต็ม 500)',
          data: recent.map((e) => e.score),
          borderColor: SAGE,
          backgroundColor: SAGE_TINT,
          pointBackgroundColor: '#FFFDF8',
          pointBorderColor: SAGE,
          pointBorderWidth: 2,
          pointRadius: 5,
          borderWidth: 2.5,
          tension: 0.25,
          fill: true,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        y: {
          min: 0,
          max: 500,
          ticks: { color: INK_MUTED, stepSize: 100 },
          grid: { color: RULE },
        },
        x: {
          ticks: { color: INK_MUTED },
          grid: { display: false },
        },
      },
      plugins: {
        legend: {
          labels: { color: INK },
        },
      },
    },
  });
}

export async function renderSkillBarChart(
  canvas: HTMLCanvasElement,
  skills: Readonly<Record<string, SkillScore>>,
): Promise<Chart> {
  const { Chart: ChartCtor } = await import('chart.js/auto');
  const rows = Object.entries(skills).filter(([, s]) => s.total > 0);
  const labels = rows.map(([name]) => name);
  const values = rows.map(([, s]) => Math.round((s.correct / s.total) * 100));
  const colors = values.map((pct) => (pct >= 80 ? SAGE : pct >= 60 ? MARIGOLD : CORAL));

  return new ChartCtor(canvas, {
    type: 'bar',
    data: {
      labels,
      datasets: [
        {
          label: 'ความแม่นยำ (%)',
          data: values,
          backgroundColor: colors,
          borderColor: INK,
          borderWidth: 1.5,
          borderRadius: 4,
        },
      ],
    },
    options: {
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        x: {
          min: 0,
          max: 100,
          ticks: { color: INK_MUTED, callback: (v) => `${v}%` },
          grid: { color: RULE },
        },
        y: {
          ticks: { color: INK },
          grid: { display: false },
        },
      },
      plugins: {
        legend: { display: false },
      },
    },
  });
}
