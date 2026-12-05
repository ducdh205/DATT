/**
 * A guest's name as shown on public reviews: the last word (the given name) whole, earlier words as
 * initials — "Hoàng Phương Thảo" → "H. P. Thảo". Empty names become "Khách".
 */
export function shortName(full: string): string {
  const words = full.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'Khách';
  const last = words.pop()!;
  return [...words.map((w) => `${w.charAt(0).toUpperCase()}.`), last].join(' ');
}
