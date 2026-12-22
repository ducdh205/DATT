/** 'wifi, pool' → ['wifi', 'pool'] */
export function splitCommas(text: string): string[] {
  return text
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}
