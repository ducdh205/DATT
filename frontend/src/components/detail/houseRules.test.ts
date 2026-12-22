import { describe, expect, it } from 'vitest'
import { parseHouseRules } from './houseRules'

describe('parseHouseRules', () => {
  it('cuts the times and free-cancel days that have their own fields, and the dashes', () => {
    const text = '- Nhận phòng từ 14 giờ, trả phòng trước 12 giờ.\n- Không hút thuốc.\n\n- Hủy miễn phí nếu báo trước ít nhất 1 ngày so với ngày nhận phòng.'
    expect(parseHouseRules(text)).toEqual({ rules: ['Không hút thuốc.'], cancelNote: '' })
  })

  it('keeps whatever else those lines say', () => {
    const text =
      'Nhận phòng từ 14:00, trả phòng trước 12:00; khách đến muộn vui lòng nhắn trước.\n- Hủy miễn phí nếu báo trước ít nhất 14 ngày so với ngày nhận phòng; sau thời hạn này tiền không được hoàn.'
    expect(parseHouseRules(text)).toEqual({ rules: ['Khách đến muộn vui lòng nhắn trước.'], cancelNote: 'Sau thời hạn này tiền không được hoàn.' })
  })

  it('leaves other wordings alone', () => {
    expect(parseHouseRules('Nhận phòng sau 22 giờ phải báo trước').rules).toEqual(['Nhận phòng sau 22 giờ phải báo trước'])
    expect(parseHouseRules('')).toEqual({ rules: [], cancelNote: '' })
  })
})
