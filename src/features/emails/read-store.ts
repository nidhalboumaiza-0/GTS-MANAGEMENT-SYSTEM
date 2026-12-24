/**
 * Read markers changed in this browser tab, applied on top of the data loaded from the server so
 * that a click shows immediately everywhere (list, reading pane, tab counter).
 *
 * An override wins while it is being saved, and afterwards only over data loaded before it was
 * saved: fresher server data always has the last word.
 */

export interface ReadOverride {
  studentId: string;
  read: boolean;
  /** Value the server had, needed to correct counters for emails that are not on screen. */
  wasRead: boolean;
  /** Server time of the save, null while the request is running. */
  savedAt: string | null;
}

export interface UnreadSnapshot {
  unreadCount: number;
  loadedAt: string;
}

type Overrides = ReadonlyMap<string, ReadOverride>;
type Snapshots = ReadonlyMap<string, UnreadSnapshot>;

const EMPTY: Overrides = new Map();
const NO_SNAPSHOTS: Snapshots = new Map();
let overrides: Overrides = EMPTY;
/** Newest counter per student: the list can be reloaded on its own, the tab counter must follow. */
let snapshots: Snapshots = NO_SNAPSHOTS;
const listeners = new Set<() => void>();

function commit(next: Map<string, ReadOverride>) {
  overrides = next;
  listeners.forEach((notify) => notify());
}

export function subscribeReadOverrides(notify: () => void): () => void {
  listeners.add(notify);
  return () => listeners.delete(notify);
}

export function getReadOverrides(): Overrides {
  return overrides;
}

export function getServerReadOverrides(): Overrides {
  return EMPTY;
}

export function getUnreadSnapshots(): Snapshots {
  return snapshots;
}

export function getServerUnreadSnapshots(): Snapshots {
  return NO_SNAPSHOTS;
}

export function publishUnreadSnapshot(studentId: string, snapshot: UnreadSnapshot) {
  const known = snapshots.get(studentId);
  if (known && known.loadedAt >= snapshot.loadedAt) return;
  snapshots = new Map(snapshots).set(studentId, snapshot);
  listeners.forEach((notify) => notify());
}

export function isReadPending(emailId: string): boolean {
  return overrides.get(emailId)?.savedAt === null;
}

export function applyReadOverrides(
  items: ReadonlyArray<{ id: string; wasRead: boolean }>,
  change: Pick<ReadOverride, "studentId" | "read" | "savedAt">,
) {
  const next = new Map(overrides);
  for (const item of items) next.set(item.id, { ...change, wasRead: item.wasRead });
  commit(next);
}

/** Puts back what was there before a request that failed. */
export function restoreReadOverrides(previous: ReadonlyMap<string, ReadOverride | undefined>) {
  const next = new Map(overrides);
  for (const [id, value] of previous) {
    if (value) next.set(id, value);
    else next.delete(id);
  }
  commit(next);
}

function wins(override: ReadOverride | undefined, loadedAt: string): override is ReadOverride {
  return override !== undefined && (override.savedAt === null || override.savedAt > loadedAt);
}

export function resolveIsRead(current: Overrides, email: { id: string; isRead: boolean }, loadedAt: string): boolean {
  const override = current.get(email.id);
  return wins(override, loadedAt) ? override.read : email.isRead;
}

export function resolveUnreadCount(current: Overrides, studentId: string, { unreadCount, loadedAt }: UnreadSnapshot): number {
  let count = unreadCount;
  for (const override of current.values()) {
    if (override.studentId !== studentId || !wins(override, loadedAt)) continue;
    if (override.wasRead && !override.read) count += 1;
    if (!override.wasRead && override.read) count -= 1;
  }
  return Math.max(0, count);
}
