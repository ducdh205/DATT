/** Lower-case Vietnamese text without diacritics, đ → d: "Phòng Đôi" → "phong doi". For forgiving name search. */
export function foldVi(s: string): string {
  return s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}
