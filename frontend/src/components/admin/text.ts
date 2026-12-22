/** Plain-text preview of markdown: headings, emphasis and list marks stripped. */
export const plainText = (md: string) => md.replace(/[#*_>`|]+/g, ' ').replace(/(^|\s)-{1,3}(?=\s)/g, ' ').replace(/\s+/g, ' ').trim()
