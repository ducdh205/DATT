export type ImageExt = 'jpg' | 'png' | 'webp';

const JPG_START = Buffer.from([0xff, 0xd8, 0xff]);
const PNG_START = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/**
 * Nhận ra loại ảnh từ những byte đầu tiên của file. Không tin tên file hay mimetype vì client có thể gửi sai.
 * Trả về null nếu không phải JPG, PNG hoặc WebP.
 */
export function sniffImageType(file: Buffer): ImageExt | null {
  if (file.subarray(0, 3).equals(JPG_START)) return 'jpg';
  if (file.subarray(0, 8).equals(PNG_START)) return 'png';
  // WebP: "RIFF", 4 byte độ dài, rồi "WEBP".
  if (file.toString('latin1', 0, 4) === 'RIFF' && file.toString('latin1', 8, 12) === 'WEBP') return 'webp';
  return null;
}
