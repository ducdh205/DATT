/** Báo cho ai-service biết dữ liệu đã đổi để nó cập nhật kho tìm kiếm. Gửi rồi thôi, không chờ kết quả. */
export interface Notifier {
  syncHomestay(homestayId: number): void;
  syncDocs(docIds: string[], deleted?: boolean): void;
}

/** Không làm gì. Dùng mặc định khi chạy test. */
export class NoopNotifier implements Notifier {
  syncHomestay(): void {}
  syncDocs(): void {}
}

/** Gọi POST {AI_SERVICE_URL}/ingest/sync. Nếu lỗi chỉ ghi log, không làm hỏng request của người dùng. */
export class HttpNotifier implements Notifier {
  constructor(
    private readonly baseUrl: string,
    private readonly serviceKey: string,
    private readonly timeoutMs = 3000,
  ) {}

  syncHomestay(homestayId: number): void {
    void this.send({ homestayId });
  }

  syncDocs(docIds: string[], deleted = false): void {
    void this.send(deleted ? { docIds, deleted: true } : { docIds });
  }

  private async send(body: Record<string, unknown>): Promise<void> {
    const label = `[notifier] ingest/sync ${JSON.stringify(body)}`;
    try {
      const res = await fetch(`${this.baseUrl.replace(/\/$/, '')}/ingest/sync`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Service-Key': this.serviceKey },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
      if (!res.ok) console.warn(`${label} → HTTP ${res.status}`);
    } catch (err) {
      console.warn(`${label} failed: ${(err as Error).message}`);
    }
  }
}

let notifier: Notifier = new NoopNotifier();

/** createApp() gọi một lần: server thật dùng HttpNotifier, test dùng bản giả. */
export function setNotifier(newNotifier: Notifier): void {
  notifier = newNotifier;
}

export function syncHomestay(homestayId: number): void {
  notifier.syncHomestay(homestayId);
}

export function syncDocs(docIds: string[], deleted = false): void {
  notifier.syncDocs(docIds, deleted);
}
