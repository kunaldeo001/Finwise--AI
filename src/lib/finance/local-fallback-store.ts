/**
 * Strictly per-UID localStorage fallback store used transparently when
 * deployed Firestore Security Rules reject writes (permission-denied).
 * Never shares records across UIDs and never touches Demo Mode data.
 */

export type FallbackCollection =
  | 'transactions'
  | 'budgets'
  | 'goals'
  | 'investments'
  | 'debts'
  | 'receipts'
  | 'reports';

export const LOCAL_STORE_EVENT = 'finwise-local-store-updated';

export function isFirestorePermissionError(err: unknown): boolean {
  if (!err) return false;
  const code = String((err as { code?: string })?.code || '').toLowerCase();
  const msg = String((err as { message?: string })?.message || err).toLowerCase();
  return (
    code === 'permission-denied' ||
    code === 'firestore/permission-denied' ||
    code === 'unauthenticated' ||
    msg.includes('permission') ||
    msg.includes('insufficient')
  );
}

function getStorageKey(userId: string, collection: FallbackCollection): string {
  return `finwise_fb_${userId}_${collection}`;
}

function notifyUpdated() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(LOCAL_STORE_EVENT));
  }
}

export function getLocalRecords<T>(
  userId: string | undefined | null,
  collection: FallbackCollection
): T[] {
  if (!userId || typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(getStorageKey(userId, collection));
    return raw ? (JSON.parse(raw) as T[]) : [];
  } catch {
    return [];
  }
}

export function addLocalRecord<T extends Record<string, unknown>>(
  userId: string,
  collection: FallbackCollection,
  data: T
): T & { id: string } {
  const existing = getLocalRecords<T & { id: string }>(userId, collection);
  const id = `local-${collection}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const record = { ...data, id, userId };
  const updated = [record, ...existing];
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(getStorageKey(userId, collection), JSON.stringify(updated));
    } catch {}
  }
  notifyUpdated();
  return record;
}

export function updateLocalRecord<T extends { id: string }>(
  userId: string,
  collection: FallbackCollection,
  id: string,
  updates: Partial<T>
): boolean {
  const existing = getLocalRecords<T>(userId, collection);
  let found = false;
  const updated = existing.map((item) => {
    if (item.id === id) {
      found = true;
      return { ...item, ...updates };
    }
    return item;
  });
  if (found && typeof window !== 'undefined') {
    try {
      localStorage.setItem(getStorageKey(userId, collection), JSON.stringify(updated));
    } catch {}
    notifyUpdated();
  }
  return found;
}

export function deleteLocalRecord(
  userId: string,
  collection: FallbackCollection,
  id: string
): boolean {
  const existing = getLocalRecords<{ id: string }>(userId, collection);
  const updated = existing.filter((item) => item.id !== id);
  const changed = updated.length !== existing.length;
  if (changed && typeof window !== 'undefined') {
    try {
      localStorage.setItem(getStorageKey(userId, collection), JSON.stringify(updated));
    } catch {}
    notifyUpdated();
  }
  return changed;
}

export function clearAllLocalUserRecords(userId: string): void {
  if (!userId || typeof window === 'undefined') return;
  const cols: FallbackCollection[] = [
    'transactions',
    'budgets',
    'goals',
    'investments',
    'debts',
    'receipts',
    'reports',
  ];
  for (const col of cols) {
    try {
      localStorage.removeItem(getStorageKey(userId, col));
    } catch {}
  }
  notifyUpdated();
}

