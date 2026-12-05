import { shortName } from '../src/utils/short-name';

describe('shortName', () => {
  it('keeps the last word and turns the earlier ones into initials', () => {
    expect(shortName('Hoàng Phương Thảo')).toBe('H. P. Thảo');
  });

  it('leaves a one-word name as it is', () => {
    expect(shortName('An')).toBe('An');
  });

  it('ignores extra spaces', () => {
    expect(shortName('  Lê   Văn  Tám ')).toBe('L. V. Tám');
  });

  it('falls back to "Khách" for an empty name', () => {
    expect(shortName('')).toBe('Khách');
  });
});
