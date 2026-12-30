import type { Report } from '../../services/adminReview';

// Report charts use calendar months in the Philippines (UTC+8).
export function monthIndex(ms: number) {
  const local = new Date(ms + 8 * 3600000);
  return local.getUTCFullYear() * 12 + local.getUTCMonth();
}
export function summarize(
  reports: ReadonlyArray<Pick<Report, 'status' | 'created' | 'problem'>>,
  current: number,
  statuses: readonly Report['status'][],
) {
  const byStatus = new Map<Report['status'], number>();
  const types = new Map<string, number>();
  const first = current - 5;
  const names = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
  const months = Array.from({ length: 6 }, (_, i) => {
    const m = first + i;
    return { label: names[m % 12] + ' ' + String(Math.floor(m / 12)).slice(-2), count: 0 };
  });
  for (const r of reports) {
    byStatus.set(r.status, (byStatus.get(r.status) ?? 0) + 1);
    types.set(r.problem, (types.get(r.problem) ?? 0) + 1);
    if (r.created > 0) {
      const slot = monthIndex(r.created) - first;
      if (slot >= 0 && slot < 6) months[slot].count++;
    }
  }
  return {
    total: reports.length,
    counts: statuses.map((k) => byStatus.get(k) ?? 0),
    months,
    max: Math.max(1, ...months.map((m) => m.count)),
    ranked: [...types.entries()].sort((a, b) => b[1] - a[1]),
  };
}
