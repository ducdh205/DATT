/** Bỏ dấu tiếng Việt và viết thường, để tìm tên không cần gõ đúng dấu: "Phòng Đôi" → "phong doi". */
export function foldVi(text: string): string {
  return text
    .normalize('NFD') // tách chữ và dấu: "ô" → "o" + dấu mũ
    .replace(/\p{M}/gu, '') // xóa các dấu vừa tách
    .toLowerCase()
    .replace(/đ/g, 'd'); // "đ" là một chữ riêng, không tách được
}
