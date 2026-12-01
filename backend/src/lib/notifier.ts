/** Tells ai-service that indexed source data changed (re-index webhook). Fire-and-forget. */
export interface Notifier {
  syncHomestay(homestayId: number): void;
  syncDocs(docIds: string[], deleted?: boolean): void;
}

export class NoopNotifier implements Notifier {
  syncHomestay(): void {}
  syncDocs(): void {}
}
