/**
 * Contract with ai-service (Plan 2): one indexable document. ai-service chunks `content`,
 * embeds it and keeps `metadata` as Qdrant payload for filtering.
 */
export type DocType =
  | 'homestay_overview'
  | 'house_rules'
  | 'cancellation_policy'
  | 'reviews'
  | 'room'
  | 'faq'
  | 'local_guide'
  | 'platform_policy';

/** Document types an admin can create directly as knowledge docs. */
export const KNOWLEDGE_DOC_TYPES = ['faq', 'local_guide', 'platform_policy'] as const;

export type SourceDoc = {
  docId: string; // homestay:{id}:overview|rules|policy|reviews, room:{id}, kb:{id}
  docType: DocType;
  title: string;
  content: string;
  metadata: {
    province?: string;
    homestayId?: number;
    roomId?: number;
    updatedAt: string; // ISO
    source: string;
  };
};
