/** Các loại tài liệu trong kho tìm kiếm của trợ lý AI. */
export type DocType =
  | 'homestay_overview'
  | 'house_rules'
  | 'cancellation_policy'
  | 'reviews'
  | 'room'
  | 'faq'
  | 'local_guide'
  | 'platform_policy';

/** Các loại admin tự soạn được. Những loại còn lại tạo tự động từ homestay. */
export const KNOWLEDGE_DOC_TYPES = ['faq', 'local_guide', 'platform_policy'] as const;

/**
 * Một tài liệu gửi sang ai-service. ai-service cắt nhỏ `content` để tìm kiếm, và lọc theo `metadata`.
 * Đổi kiểu này thì phải đổi cả bên ai-service.
 */
export type SourceDoc = {
  docId: string; // ví dụ 'homestay:3:rules', 'room:12', 'kb:5'
  docType: DocType;
  title: string;
  content: string;
  metadata: {
    province?: string;
    homestayId?: number;
    roomId?: number;
    updatedAt: string; // dạng ISO
    source: string;
  };
};
