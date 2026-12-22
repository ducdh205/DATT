import path from 'path';
import dotenv from 'dotenv';

// Cả dự án dùng chung một file .env ở thư mục gốc. Biến môi trường có sẵn (Docker, test) được ưu tiên hơn.
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required env var ${name}`);
  return value;
}

// Dùng getter (get ...) để đọc biến môi trường lúc cần, nhờ vậy test đổi được giá trị.
export const config = {
  get port(): number {
    return Number(process.env.PORT || 4000);
  },
  get jwtSecret(): string {
    return required('JWT_SECRET');
  },
  get serviceKey(): string {
    return required('SERVICE_KEY');
  },
  get aiServiceUrl(): string {
    return process.env.AI_SERVICE_URL || 'http://localhost:8000';
  },
  /** Thư mục lưu ảnh phòng do chủ nhà tải lên, xem qua đường dẫn /uploads. */
  get uploadDir(): string {
    return path.resolve(process.env.UPLOAD_DIR || path.join(__dirname, '../../uploads'));
  },
  jwtExpiresIn: '7d' as const,
};
