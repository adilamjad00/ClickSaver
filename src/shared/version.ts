/** True when dotted version `a` is later than `b`. Anything that is not a version is never newer. */
export function newer(a: string, b: string): boolean {
  if (![a, b].every((version) => /^\d+(\.\d+){0,3}$/.test(version))) return false;
  const [left, right] = [a, b].map((version) => version.split('.').map(Number));
  for (let index = 0; index < Math.max(left.length, right.length); index += 1) {
    const difference = (left[index] ?? 0) - (right[index] ?? 0);
    if (difference) return difference > 0;
  }
  return false;
}
