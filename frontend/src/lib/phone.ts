/** Số điện thoại gọi được: 9 tới 16 ký tự, chỉ gồm số, dấu cách, chấm, gạch và dấu + ở đầu. Phải giống backend. */
export const isPhone = (text: string) => /^\+?[\d\s.-]{9,16}$/.test(text.trim())
