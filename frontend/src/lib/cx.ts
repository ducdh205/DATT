/** Joins class names, skipping falsy ones: cx('a', ok && 'b') → 'a b' or 'a'. */
export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')
