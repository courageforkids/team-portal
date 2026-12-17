/**
 * Secret Santa draw. Everyone gives exactly one gift and gets exactly one, nobody draws themselves,
 * and any pre-set matches (giver → recipient) are kept. Returns giver → recipient, or null if impossible.
 */
export function drawSanta(
  people: string[],
  locks: Record<string, string> = {},
  rand: () => number = Math.random,
): Record<string, string> | null {
  const ids = [...new Set(people)];
  if (ids.length < 2) return null;
  const set = new Set(ids);
  const taken = new Set<string>();
  for (const [g, r] of Object.entries(locks)) {
    if (!set.has(g) || !set.has(r) || g === r || taken.has(r)) return null;
    taken.add(r);
  }
  const givers = ids.filter((g) => !(g in locks));
  const pool = ids.filter((r) => !taken.has(r));
  for (let attempt = 0; attempt < 500; attempt++) {
    const shuffled = [...pool];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    if (givers.every((g, i) => g !== shuffled[i])) {
      const out: Record<string, string> = { ...locks };
      givers.forEach((g, i) => { out[g] = shuffled[i]; });
      return out;
    }
  }
  return null;
}
