import { buildHomestayDocs, buildKnowledgeDoc, type HomestayForDocs } from '../src/services/doc-builder.service';

const updatedAt = new Date('2026-11-30T10:00:00Z');

function homestay(overrides: Partial<HomestayForDocs> = {}): HomestayForDocs {
  return {
    id: 7,
    hostId: 1,
    name: 'Mây Homestay',
    province: 'Đà Lạt',
    district: 'Phường 3',
    address: '12 Hoa Hồng',
    description: 'Nhà gỗ view đồi thông.',
    houseRules: 'Giữ yên lặng sau 22h.',
    cancellationPolicy: 'strict',
    checkInTime: '14:00',
    checkOutTime: '12:00',
    lat: null,
    lng: null,
    status: 'published',
    adminHiddenAt: null,
    adminHiddenReason: null,
    createdAt: updatedAt,
    updatedAt,
    rooms: [
      {
        id: 21,
        homestayId: 7,
        name: 'Phòng Thông',
        roomType: 'double',
        capacity: 2,
        pricePerNight: 600_000,
        weekendPrice: 800_000,
        areaM2: 20,
        description: 'Phòng đôi có ban công.',
        status: 'active',
        deletedAt: null,
        createdAt: updatedAt,
        updatedAt,
        amenities: [{ roomId: 21, amenityId: 1, amenity: { id: 1, code: 'wifi', name: 'Wi-Fi' } }],
      },
      {
        id: 22,
        homestayId: 7,
        name: 'Phòng cũ',
        roomType: 'single',
        capacity: 1,
        pricePerNight: 300_000,
        weekendPrice: null,
        areaM2: null,
        description: 'Đã ngưng.',
        status: 'active',
        deletedAt: updatedAt,
        createdAt: updatedAt,
        updatedAt,
        amenities: [],
      },
    ],
    reviews: [{ rating: 5, comment: 'Chủ nhà rất thân thiện', createdAt: updatedAt }],
    ...overrides,
  };
}

describe('buildHomestayDocs', () => {
  it('overview, rules, policy, reviews + one doc per non-deleted room', () => {
    const docs = buildHomestayDocs(homestay());
    expect(docs.map((d) => d.docId)).toEqual([
      'homestay:7:overview',
      'homestay:7:rules',
      'homestay:7:policy',
      'homestay:7:reviews',
      'room:21',
    ]);
    expect(docs.map((d) => d.docType)).toEqual(['homestay_overview', 'house_rules', 'cancellation_policy', 'reviews', 'room']);
  });

  it('no reviews → no reviews doc', () => {
    expect(buildHomestayDocs(homestay({ reviews: [] })).map((d) => d.docId)).not.toContain('homestay:7:reviews');
  });

  it('policy text states the free-cancellation days matching isFreeCancellation', () => {
    const policy = (p: 'flexible' | 'moderate' | 'strict') =>
      buildHomestayDocs(homestay({ cancellationPolicy: p })).find((d) => d.docType === 'cancellation_policy')!.content;
    expect(policy('strict')).toContain('14 ngày');
    expect(policy('moderate')).toContain('5 ngày');
    expect(policy('flexible')).toContain('1 ngày');
  });

  it('metadata carries province, homestayId, roomId, ISO updatedAt and source', () => {
    const room = buildHomestayDocs(homestay()).find((d) => d.docId === 'room:21')!;
    expect(room.metadata).toEqual({
      province: 'Đà Lạt',
      homestayId: 7,
      roomId: 21,
      updatedAt: '2026-11-30T10:00:00.000Z',
      source: 'homestay',
    });
    expect(room.content).toContain('Wi-Fi');
    expect(room.title).toContain('Phòng Thông');
    expect(room.title).toContain('Mây Homestay');
  });
});

describe('buildKnowledgeDoc', () => {
  it('maps a knowledge doc to kb:{id}', () => {
    const d = buildKnowledgeDoc({
      id: 3,
      title: 'Cẩm nang Đà Lạt',
      docType: 'local_guide',
      source: 'datagen',
      content: 'Chợ đêm mở từ 17h.',
      province: 'Đà Lạt',
      metadata: null,
      indexedAt: null,
      createdAt: updatedAt,
      updatedAt,
    });
    expect(d).toEqual({
      docId: 'kb:3',
      docType: 'local_guide',
      title: 'Cẩm nang Đà Lạt',
      content: 'Chợ đêm mở từ 17h.',
      metadata: { province: 'Đà Lạt', updatedAt: '2026-11-30T10:00:00.000Z', source: 'datagen' },
    });
  });
});
