/**
 * Repeats the existing demo users until the configured row count is reached.
 * The extra passes use lower values so the example still reads like a ranking.
 */
export function cycleSample(sample, limit, valueKeys = []) {
  if (!Array.isArray(sample) || !sample.length) return [];
  const requested = Number(limit);
  const count = Math.max(1, Math.min(20, Math.round(Number.isFinite(requested) ? requested : sample.length)));
  return Array.from({ length: count }, (_, index) => {
    const base = sample[index % sample.length];
    const pass = Math.floor(index / sample.length);
    const row = { ...base, id: pass ? `${base.id}-${pass}` : base.id };
    for (const key of valueKeys) {
      const value = Number(base[key]);
      if (Number.isFinite(value)) row[key] = Math.max(1, Math.round(value / (pass + 1)));
    }
    return row;
  });
}
