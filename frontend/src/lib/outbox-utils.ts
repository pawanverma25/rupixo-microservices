import type { EventAggregateType, OutboxEventResponse, OutboxStatus } from "./types.ts";

export function mergeOutboxEvents(lists: OutboxEventResponse[][]): OutboxEventResponse[] {
  const seen = new Set<string>();
  const merged: OutboxEventResponse[] = [];
  for (const list of lists) {
    for (const item of list) {
      const key = `${item.sourceService}:${item.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push(item);
    }
  }
  merged.sort((a, b) => {
    const ta = new Date(a.createdAt).getTime();
    const tb = new Date(b.createdAt).getTime();
    return (Number.isFinite(tb) ? tb : 0) - (Number.isFinite(ta) ? ta : 0);
  });
  return merged;
}

export function filterOutboxEvents(
  events: OutboxEventResponse[],
  status: "ALL" | OutboxStatus,
  aggregateType: "ALL" | EventAggregateType
): OutboxEventResponse[] {
  return events.filter((ev) => {
    if (status !== "ALL" && ev.status !== status) return false;
    if (aggregateType !== "ALL" && ev.aggregateType !== aggregateType) return false;
    return true;
  });
}
