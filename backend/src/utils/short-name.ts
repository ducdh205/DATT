/** Rút gọn tên khách khi hiện ở đánh giá công khai: "Hoàng Phương Thảo" → "H. P. Thảo". Tên rỗng → "Khách". */
export function shortName(fullName: string): string {
  const words = fullName.trim().split(/\s+/);
  const givenName = words.pop();
  if (!givenName) return 'Khách';
  const initials = words.map((word) => `${word.charAt(0).toUpperCase()}.`);
  return [...initials, givenName].join(' ');
}
