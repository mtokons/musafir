export interface KioskQueuedTx {
  idempotencyKey: string;
  payload: unknown;
  createdAt: string;
  status: "QUEUED" | "SYNCED" | "DUPLICATE_SKIPPED";
}

export function deduplicateByIdempotencyKey<T extends { idempotencyKey?: string }>(
  existing: T[],
  incoming: T,
): { accepted: boolean; next: T[] } {
  if (incoming.idempotencyKey && existing.some(x => x.idempotencyKey === incoming.idempotencyKey)) {
    return { accepted: false, next: existing };
  }
  return { accepted: true, next: [incoming, ...existing] };
}
