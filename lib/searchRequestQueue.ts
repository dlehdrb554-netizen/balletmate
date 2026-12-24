type QueuedSearchRequest = { id: number; query: string };

let nextRequestId = 0;
let pendingRequest: QueuedSearchRequest | null = null;

/** Keep a search request in memory while /search navigates back to the mounted Explore screen. */
export function queueSearchRequest(query: string): number {
  const normalized = query.trim().replace(/\\s+/g, " ").normalize("NFC");
  if (!normalized) return 0;
  const id = ++nextRequestId;
  pendingRequest = { id, query: normalized };
  return id;
}

/** Consume exactly once after Explore regains navigation focus. */
export function consumeQueuedSearchRequest(): QueuedSearchRequest | null {
  const request = pendingRequest;
  pendingRequest = null;
  return request;
}
