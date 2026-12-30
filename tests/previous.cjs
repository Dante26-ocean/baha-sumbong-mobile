const statuses = ['pending', 'in_progress', 'resolved', 'rejected'];
function monthIndex(ms) {
  const local = new Date(ms + 28800000);
  return local.getUTCFullYear() * 12 + local.getUTCMonth();
}
module.exports = function previous(reports, current) {
  const total = reports.length;
  const counts = statuses.map((k) => reports.filter((r) => r.status === k).length);

  const months = Array.from({ length: 6 }, (_, i) => {
    const m = current - 5 + i;
    const label =
      'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')[m % 12] +
      ' ' +
      String(Math.floor(m / 12)).slice(-2);
    return {
      label,
      count: reports.filter((r) => r.created > 0 && monthIndex(r.created) === m).length,
    };
  });
  const max = Math.max(1, ...months.map((m) => m.count));
  const types = new Map();
  reports.forEach((r) => types.set(r.problem, (types.get(r.problem) ?? 0) + 1));
  const ranked = [...types.entries()].sort((a, b) => b[1] - a[1]);
  return { total, counts, months, max, ranked };
};
