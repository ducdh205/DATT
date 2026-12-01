import type { Notifier } from '../src/services/notifier.service';

export type NotifierCall =
  | { method: 'syncHomestay'; homestayId: number }
  | { method: 'syncDocs'; docIds: string[]; deleted: boolean };

/** Records re-index webhook calls instead of sending them. */
export class FakeNotifier implements Notifier {
  calls: NotifierCall[] = [];
  syncHomestay(homestayId: number): void {
    this.calls.push({ method: 'syncHomestay', homestayId });
  }
  syncDocs(docIds: string[], deleted = false): void {
    this.calls.push({ method: 'syncDocs', docIds, deleted });
  }
  reset(): void {
    this.calls = [];
  }
}
