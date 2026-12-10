import {
  Firestore,
  collection,
  doc,
  addDoc,
  updateDoc,
  deleteDoc,
  getDocs,
  writeBatch,
  CollectionReference,
} from 'firebase/firestore';
import {
  Transaction,
  Budget,
  FinancialGoal,
  Investment,
  DebtItem,
  MonthlyReport,
  ReceiptRecord,
} from '@/lib/types/finance';
import {
  DEMO_TRANSACTIONS,
  DEMO_BUDGETS,
  DEMO_GOALS,
  DEMO_INVESTMENTS,
  DEMO_DEBTS,
  DEMO_ALERTS,
} from './demo-data';
import {
  FallbackCollection,
  addLocalRecord,
  updateLocalRecord,
  deleteLocalRecord,
  clearAllLocalUserRecords,
  isFirestorePermissionError,
} from './local-fallback-store';

export const collections = {
  transactions: (firestore: Firestore, userId: string) =>
    collection(firestore, 'users', userId, 'transactions'),
  budgets: (firestore: Firestore, userId: string) =>
    collection(firestore, 'users', userId, 'budgets'),
  goals: (firestore: Firestore, userId: string) =>
    collection(firestore, 'users', userId, 'goals'),
  investments: (firestore: Firestore, userId: string) =>
    collection(firestore, 'users', userId, 'investments'),
  debts: (firestore: Firestore, userId: string) =>
    collection(firestore, 'users', userId, 'debts'),
  alerts: (firestore: Firestore, userId: string) =>
    collection(firestore, 'users', userId, 'alerts'),
  reports: (firestore: Firestore, userId: string) =>
    collection(firestore, 'users', userId, 'reports'),
  receipts: (firestore: Firestore, userId: string) =>
    collection(firestore, 'users', userId, 'receipts'),
  subscriptions: (firestore: Firestore, userId: string) =>
    collection(firestore, 'users', userId, 'subscriptions'),
  audit: (firestore: Firestore, userId: string) =>
    collection(firestore, 'users', userId, 'audit'),
  settings: (firestore: Firestore, userId: string) =>
    collection(firestore, 'users', userId, 'settings'),
};

/**
 * Recursively strip `undefined` properties because Firestore rejects undefined values in addDoc/updateDoc.
 */
export function sanitizeFirestorePayload<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeFirestorePayload(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const cleaned: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        cleaned[k] = sanitizeFirestorePayload(v);
      }
    }
    return cleaned as T;
  }
  return value;
}

export interface WriteOutcome {
  id: string;
  isLocalFallback: boolean;
}

async function addWithFallback<T extends Record<string, unknown>>(
  colRef: CollectionReference,
  userId: string,
  colName: FallbackCollection,
  payload: T
): Promise<WriteOutcome> {
  const clean = sanitizeFirestorePayload(payload);
  try {
    const docRef = await addDoc(colRef, clean);
    return { id: docRef.id, isLocalFallback: false };
  } catch (err) {
    if (!isFirestorePermissionError(err)) throw err;
    const saved = addLocalRecord(userId, colName, clean);
    return { id: saved.id, isLocalFallback: true };
  }
}

async function updateWithFallback<T extends Record<string, unknown>>(
  firestore: Firestore,
  userId: string,
  colName: FallbackCollection,
  docId: string,
  updates: T
): Promise<WriteOutcome> {
  const clean = sanitizeFirestorePayload(updates);
  if (docId.startsWith('local-')) {
    updateLocalRecord(userId, colName, docId, clean);
    return { id: docId, isLocalFallback: true };
  }
  try {
    await updateDoc(doc(firestore, 'users', userId, colName, docId), clean);
    return { id: docId, isLocalFallback: false };
  } catch (err) {
    if (!isFirestorePermissionError(err)) throw err;
    updateLocalRecord(userId, colName, docId, clean);
    return { id: docId, isLocalFallback: true };
  }
}

async function deleteWithFallback(
  firestore: Firestore,
  userId: string,
  colName: FallbackCollection,
  docId: string
): Promise<WriteOutcome> {
  if (docId.startsWith('local-')) {
    deleteLocalRecord(userId, colName, docId);
    return { id: docId, isLocalFallback: true };
  }
  try {
    await deleteDoc(doc(firestore, 'users', userId, colName, docId));
    return { id: docId, isLocalFallback: false };
  } catch (err) {
    if (!isFirestorePermissionError(err)) throw err;
    deleteLocalRecord(userId, colName, docId);
    return { id: docId, isLocalFallback: true };
  }
}

/**
 * Load complete Fintech demo data for a user in batch
 */
export async function seedUserDemoData(firestore: Firestore, userId: string): Promise<void> {
  try {
    const batch = writeBatch(firestore);

    DEMO_TRANSACTIONS.forEach((tx) => {
      const ref = doc(collections.transactions(firestore, userId));
      batch.set(ref, sanitizeFirestorePayload({ ...tx, userId, createdAt: new Date().toISOString() }));
    });
    DEMO_BUDGETS.forEach((b) => {
      const ref = doc(collections.budgets(firestore, userId));
      batch.set(ref, sanitizeFirestorePayload({ ...b, userId }));
    });
    DEMO_GOALS.forEach((g) => {
      const ref = doc(collections.goals(firestore, userId));
      batch.set(ref, sanitizeFirestorePayload({ ...g, userId, createdAt: new Date().toISOString() }));
    });
    DEMO_INVESTMENTS.forEach((inv) => {
      const ref = doc(collections.investments(firestore, userId));
      batch.set(ref, sanitizeFirestorePayload({ ...inv, userId, lastUpdated: new Date().toISOString() }));
    });
    DEMO_DEBTS.forEach((debt) => {
      const ref = doc(collections.debts(firestore, userId));
      batch.set(ref, sanitizeFirestorePayload({ ...debt, userId }));
    });
    DEMO_ALERTS.forEach((alert) => {
      const ref = doc(collections.alerts(firestore, userId));
      batch.set(ref, sanitizeFirestorePayload({ ...alert, userId }));
    });

    await batch.commit();
  } catch (err) {
    if (!isFirestorePermissionError(err)) throw err;
    const now = new Date().toISOString();
    DEMO_TRANSACTIONS.forEach((tx) =>
      addLocalRecord(userId, 'transactions', sanitizeFirestorePayload({ ...tx, createdAt: now }))
    );
    DEMO_BUDGETS.forEach((b) =>
      addLocalRecord(userId, 'budgets', sanitizeFirestorePayload({ ...b }))
    );
    DEMO_GOALS.forEach((g) =>
      addLocalRecord(userId, 'goals', sanitizeFirestorePayload({ ...g, createdAt: now }))
    );
    DEMO_INVESTMENTS.forEach((inv) =>
      addLocalRecord(userId, 'investments', sanitizeFirestorePayload({ ...inv, lastUpdated: now }))
    );
    DEMO_DEBTS.forEach((d) =>
      addLocalRecord(userId, 'debts', sanitizeFirestorePayload({ ...d }))
    );
  }
}

/**
 * Clear all demo/user data from Firestore and local fallback for testing/reset
 */
export async function clearUserData(firestore: Firestore, userId: string): Promise<void> {
  const subcolls = ['transactions', 'budgets', 'goals', 'investments', 'debts', 'alerts', 'reports', 'receipts'];
  for (const sub of subcolls) {
    try {
      const colRef = collection(firestore, 'users', userId, sub);
      const snap = await getDocs(colRef);
      if (!snap.empty) {
        const batch = writeBatch(firestore);
        snap.docs.forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
    } catch (err) {
      if (!isFirestorePermissionError(err)) throw err;
    }
  }
  clearAllLocalUserRecords(userId);
}

/**
 * Transaction helpers
 */
export async function addTransaction(
  firestore: Firestore,
  userId: string,
  tx: Omit<Transaction, 'id' | 'userId' | 'createdAt'>
) {
  return addWithFallback(collections.transactions(firestore, userId), userId, 'transactions', {
    ...tx,
    userId,
    createdAt: new Date().toISOString(),
  });
}

export async function deleteTransaction(firestore: Firestore, userId: string, txId: string) {
  return deleteWithFallback(firestore, userId, 'transactions', txId);
}

/**
 * Budget helpers
 */
export async function addBudget(
  firestore: Firestore,
  userId: string,
  budget: Omit<Budget, 'id' | 'userId'>
) {
  return addWithFallback(collections.budgets(firestore, userId), userId, 'budgets', {
    ...budget,
    userId,
  });
}

export async function updateBudget(
  firestore: Firestore,
  userId: string,
  budgetId: string,
  updates: Partial<Budget>
) {
  return updateWithFallback(firestore, userId, 'budgets', budgetId, updates);
}

export async function deleteBudget(firestore: Firestore, userId: string, budgetId: string) {
  return deleteWithFallback(firestore, userId, 'budgets', budgetId);
}

/**
 * Goal helpers
 */
export async function addGoal(
  firestore: Firestore,
  userId: string,
  goal: Omit<FinancialGoal, 'id' | 'userId' | 'createdAt'>
) {
  return addWithFallback(collections.goals(firestore, userId), userId, 'goals', {
    ...goal,
    userId,
    createdAt: new Date().toISOString(),
  });
}

export async function updateGoal(
  firestore: Firestore,
  userId: string,
  goalId: string,
  updates: Partial<FinancialGoal>
) {
  return updateWithFallback(firestore, userId, 'goals', goalId, updates);
}

export async function deleteGoal(firestore: Firestore, userId: string, goalId: string) {
  return deleteWithFallback(firestore, userId, 'goals', goalId);
}

/**
 * Investment helpers
 */
export async function addInvestment(
  firestore: Firestore,
  userId: string,
  inv: Omit<Investment, 'id' | 'userId'>
) {
  const investedAmount = inv.quantity * inv.buyPrice;
  const currentValue = inv.quantity * inv.currentPrice;
  const returnAmount = currentValue - investedAmount;
  const returnPercentage = investedAmount > 0 ? (returnAmount / investedAmount) * 100 : 0;

  return addWithFallback(collections.investments(firestore, userId), userId, 'investments', {
    ...inv,
    investedAmount,
    currentValue,
    returnAmount,
    returnPercentage: parseFloat(returnPercentage.toFixed(2)),
    userId,
    lastUpdated: new Date().toISOString(),
  });
}

export async function updateInvestment(
  firestore: Firestore,
  userId: string,
  invId: string,
  updates: Partial<Investment>
) {
  return updateWithFallback(firestore, userId, 'investments', invId, {
    ...updates,
    lastUpdated: new Date().toISOString(),
  });
}

export async function deleteInvestment(firestore: Firestore, userId: string, invId: string) {
  return deleteWithFallback(firestore, userId, 'investments', invId);
}

/**
 * Debt helpers
 */
export async function addDebt(
  firestore: Firestore,
  userId: string,
  debt: Omit<DebtItem, 'id' | 'userId'>
) {
  return addWithFallback(collections.debts(firestore, userId), userId, 'debts', {
    ...debt,
    userId,
  });
}

export async function updateDebt(
  firestore: Firestore,
  userId: string,
  debtId: string,
  updates: Partial<DebtItem>
) {
  return updateWithFallback(firestore, userId, 'debts', debtId, updates);
}

export async function deleteDebt(firestore: Firestore, userId: string, debtId: string) {
  return deleteWithFallback(firestore, userId, 'debts', debtId);
}

/**
 * Alert helpers
 */
export async function markAlertAsRead(firestore: Firestore, userId: string, alertId: string) {
  try {
    return await updateDoc(doc(firestore, 'users', userId, 'alerts', alertId), { read: true });
  } catch (err) {
    if (!isFirestorePermissionError(err)) throw err;
    return undefined;
  }
}

export async function deleteAlert(firestore: Firestore, userId: string, alertId: string) {
  try {
    return await deleteDoc(doc(firestore, 'users', userId, 'alerts', alertId));
  } catch (err) {
    if (!isFirestorePermissionError(err)) throw err;
    return undefined;
  }
}

/**
 * Report helpers
 */
export async function saveMonthlyReport(
  firestore: Firestore,
  userId: string,
  report: Omit<MonthlyReport, 'id' | 'userId'>
) {
  return addWithFallback(collections.reports(firestore, userId), userId, 'reports', {
    ...report,
    userId,
  });
}

/**
 * Receipt helpers
 */
export async function addReceipt(
  firestore: Firestore,
  userId: string,
  receipt: Omit<ReceiptRecord, 'id' | 'userId' | 'createdAt'>
) {
  return addWithFallback(collections.receipts(firestore, userId), userId, 'receipts', {
    ...receipt,
    userId,
    createdAt: new Date().toISOString(),
  });
}

export async function updateReceipt(
  firestore: Firestore,
  userId: string,
  receiptId: string,
  updates: Partial<ReceiptRecord>
) {
  return updateWithFallback(firestore, userId, 'receipts', receiptId, updates);
}

export async function deleteReceipt(
  firestore: Firestore,
  userId: string,
  receiptId: string
) {
  return deleteWithFallback(firestore, userId, 'receipts', receiptId);
}

/**
 * Permanently delete all user financial data across all subcollections (Account Deletion)
 */
export async function deleteUserAllData(firestore: Firestore, userId: string): Promise<void> {
  const subcollectionKeys: Array<keyof typeof collections> = [
    'transactions',
    'budgets',
    'goals',
    'investments',
    'debts',
    'alerts',
    'reports',
    'receipts',
    'subscriptions',
    'audit',
    'settings',
  ];

  for (const key of subcollectionKeys) {
    try {
      const colRef = collections[key](firestore, userId);
      const snapshot = await getDocs(colRef);
      if (!snapshot.empty) {
        const batch = writeBatch(firestore);
        snapshot.docs.forEach((docSnap) => {
          batch.delete(docSnap.ref);
        });
        await batch.commit();
      }
    } catch (err) {
      console.warn(`Failed to clean subcollection ${key} for user ${userId}:`, err);
    }
  }

  try {
    await deleteDoc(doc(firestore, 'users', userId));
  } catch (err) {
    console.warn(`Failed to delete user doc for ${userId}:`, err);
  }
  clearAllLocalUserRecords(userId);
}
