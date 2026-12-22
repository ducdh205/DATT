const TIMES = /^(giờ )?nhận (phòng|giường) từ [\d:h]+( giờ)?, trả (phòng|giường) trước [\d:h]+( giờ)?\s*[.;]?\s*/i
const FREE_CANCEL = /^hủy miễn phí nếu báo trước ít nhất \d+ ngày so với ngày nhận phòng\s*[.;]?\s*/i

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/**
 * The host's free-text rules, one per line. Check-in/out times and the free-cancel days have their own fields,
 * which are the ones that apply, so the text's copies are cut; whatever else those lines say is kept.
 */
export function parseHouseRules(text: string): { rules: string[]; cancelNote: string } {
  const rules: string[] = []
  let cancelNote = ''
  for (const raw of text.split('\n')) {
    const line = raw.replace(/^\s*[-•*]\s*/, '').trim()
    if (FREE_CANCEL.test(line)) cancelNote = capitalize(line.replace(FREE_CANCEL, ''))
    else rules.push(capitalize(line.replace(TIMES, '')))
  }
  return { rules: rules.filter(Boolean), cancelNote }
}
