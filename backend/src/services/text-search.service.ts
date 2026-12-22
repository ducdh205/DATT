import { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { foldVi } from '../utils/fold-vi';

/** Các cột tìm được bằng chữ không dấu. */
const SEARCH_COLUMNS = {
  users: Prisma.sql`name`,
  homestays: Prisma.sql`name`,
  reviews: Prisma.sql`comment`,
};

/** % và _ có nghĩa riêng trong LIKE, thêm \ để tìm đúng ký tự đó. */
const escapeLike = (text: string) => text.replace(/[\\%_]/g, '\\$&');

/**
 * Id các dòng có chứa `text`, không phân biệt dấu và hoa thường: "do thi binh" ra "Đỗ Thị Bình".
 * MySQL tự bỏ qua dấu của ô, ă, ệ... nhưng coi "đ" và "d" là hai chữ khác nhau, nên phải tự đổi "đ" thành "d".
 */
export async function idsContaining(table: keyof typeof SEARCH_COLUMNS, text: string): Promise<number[]> {
  const pattern = `%${escapeLike(foldVi(text))}%`;
  const rows = await prisma.$queryRaw<{ id: number }[]>`
    SELECT id FROM ${Prisma.raw(table)}
    WHERE REPLACE(LOWER(${SEARCH_COLUMNS[table]}), 'đ', 'd') LIKE ${pattern}`;
  return rows.map((row) => row.id);
}
