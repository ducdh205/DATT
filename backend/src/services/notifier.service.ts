/** Tells ai-service that indexed source data changed (re-index webhook). Fire-and-forget. */
export interface Notifier {
  syncHomestay(homestayId: number): void;
  syncDocs(docIds: string[], deleted?: boolean): void;
}

export class NoopNotifier implements Notifier {
  syncHomestay(): void {}
  syncDocs(): void {}
}

/** POST {AI_SERVICE_URL}/ingest/sync; never awaited by callers, failures only logged. */
export class HttpNotifier implements Notifier {
  constructor(
    private readonly baseUrl: string,
    private readonly serviceKey: string,
    private readonly timeoutMs = 3000,
  ) {}

  syncHomestay(homestayId: number): void {
    this.send({ homestayId });
  }

  syncDocs(docIds: string[], deleted = false): void {
    this.send(deleted ? { docIds, deleted: true } : { docIds });
  }

  private send(body: Record<string, unknown>): void {
    fetch(`${this.baseUrl.replace(/\/$/, '')}/ingest/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Service-Key': this.serviceKey },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(this.timeoutMs),
    })
      .then((res) => {
        if (!res.ok) console.warn(`[notifier] ingest/sync ${JSON.stringify(body)} → HTTP ${res.status}`);
      })
      .catch((err: unknown) => {
        console.warn(`[notifier] ingest/sync ${JSON.stringify(body)} failed: ${(err as Error).message}`);
      });
  }
}
