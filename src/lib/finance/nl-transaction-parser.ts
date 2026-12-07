import { TransactionCategory, TransactionType } from '@/lib/types/finance';
import { autoCategorizeTransaction } from '@/lib/finance/intelligence';

export type ParsedPaymentMethod =
  | 'UPI'
  | 'Credit Card'
  | 'Debit Card'
  | 'Net Banking'
  | 'Cash'
  | 'Other';

export interface ParsedNaturalTransaction {
  rawInput: string;
  amount: number | null;
  type: TransactionType;
  merchant: string;
  category: TransactionCategory;
  date: string; // YYYY-MM-DD
  paymentMethod: ParsedPaymentMethod;
  isRecurring: boolean;
  confidence: number; // 0-100
  signals: string[];
  isValid: boolean;
}

const INCOME_KEYWORDS = [
  'salary',
  'credited',
  'received',
  'earned',
  'freelance',
  'stipend',
  'bonus',
  'dividend',
  'refund',
  'cashback',
  'income',
  'payout',
  'reimbursement',
];

const PAYMENT_PATTERNS: Array<{ method: ParsedPaymentMethod; regex: RegExp }> = [
  { method: 'UPI', regex: /\b(upi|gpay|google\s*pay|phonepe|paytm|bhim|cred\s*upi)\b/i },
  { method: 'Credit Card', regex: /\b(credit\s*card|cc|amex|visa\s*credit|mastercard\s*credit)\b/i },
  { method: 'Debit Card', regex: /\b(debit\s*card|dc|atm\s*card)\b/i },
  { method: 'Net Banking', regex: /\b(net\s*banking|neft|imps|rtgs|bank\s*transfer|wire)\b/i },
  { method: 'Cash', regex: /\b(cash|cod|notes)\b/i },
];

const RECURRING_PATTERN = /\b(monthly|every\s*month|subscription|emi|rent|sip|recurring)\b/i;

function formatLocalDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Extracts monetary amount supporting formats like:
 * "₹480", "Rs. 1,250.50", "1.5k", "2.5L", "2 lakh", "450"
 */
function extractAmount(input: string): { amount: number | null; matchedText: string | null } {
  // 1. Explicit currency or shorthand multiplier (k / l / lakh / cr)
  const shorthandRegex =
    /(?:₹|rs\.?|inr)?\s*(\d+(?:,\d+)*(?:\.\d+)?)\s*(k|thousand|l|lac|lakh|lakhs|cr|crore)?\b/gi;

  const candidates: Array<{ value: number; raw: string; score: number }> = [];
  let match: RegExpExecArray | null;

  while ((match = shorthandRegex.exec(input)) !== null) {
    const full = match[0];
    const numStr = match[1].replace(/,/g, '');
    const suffix = (match[2] || '').toLowerCase();
    const base = parseFloat(numStr);
    if (!Number.isFinite(base) || base <= 0) continue;

    // Avoid matching ISO years like 2026 inside dates 2026-09-24
    const startIdx = match.index;
    const prevChar = startIdx > 0 ? input[startIdx - 1] : '';
    const nextChar = input[startIdx + full.length] || '';
    if (prevChar === '-' || nextChar === '-') continue;

    let multiplier = 1;
    if (suffix === 'k' || suffix === 'thousand') multiplier = 1_000;
    else if (suffix === 'l' || suffix === 'lac' || suffix === 'lakh' || suffix === 'lakhs')
      multiplier = 100_000;
    else if (suffix === 'cr' || suffix === 'crore') multiplier = 10_000_000;

    const value = Math.round(base * multiplier * 100) / 100;

    // Score prefers currency-prefixed or multiplier-suffixed numbers
    let score = 1;
    if (/^(?:₹|rs|inr)/i.test(full.trim())) score += 5;
    if (suffix) score += 4;
    if (base >= 10 && base <= 10_000_000) score += 1;

    candidates.push({ value, raw: full, score });
  }

  if (candidates.length === 0) return { amount: null, matchedText: null };
  candidates.sort((a, b) => b.score - a.score);
  return { amount: candidates[0].value, matchedText: candidates[0].raw };
}

/**
 * Extracts relative or explicit ISO dates from text.
 */
function extractDate(
  input: string,
  referenceDate: Date
): { date: string; matchedText: string | null; explicit: boolean } {
  const isoMatch = input.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (isoMatch) {
    return { date: isoMatch[1], matchedText: isoMatch[1], explicit: true };
  }

  const daysAgoMatch = input.match(/\b(\d+)\s+days?\s+ago\b/i);
  if (daysAgoMatch) {
    const d = new Date(referenceDate);
    d.setDate(d.getDate() - parseInt(daysAgoMatch[1], 10));
    return { date: formatLocalDate(d), matchedText: daysAgoMatch[0], explicit: true };
  }

  if (/\byesterday\b/i.test(input)) {
    const d = new Date(referenceDate);
    d.setDate(d.getDate() - 1);
    return { date: formatLocalDate(d), matchedText: 'yesterday', explicit: true };
  }

  if (/\btoday\b/i.test(input)) {
    return { date: formatLocalDate(referenceDate), matchedText: 'today', explicit: true };
  }

  return { date: formatLocalDate(referenceDate), matchedText: null, explicit: false };
}

function cleanMerchantText(raw: string, removals: Array<string | null>): string {
  let cleaned = raw;
  for (const r of removals) {
    if (r) {
      cleaned = cleaned.replace(r, ' ');
    }
  }

  // Remove filler verbs, prepositions, and payment phrases
  cleaned = cleaned
    .replace(
      /\b(paid|spent|bought|ordered|got|received|credited|earned|transfer(?:red)?|sent|for|to|at|from|via|using|by|with|on|in|my|the|a|an|rs\.?|inr|₹)\b/gi,
      ' '
    )
    .replace(/\b(upi|gpay|google\s*pay|phonepe|paytm|bhim|credit\s*card|debit\s*card|net\s*banking|neft|imps|cash)\b/gi, ' ')
    .replace(/\b(today|yesterday|\d+\s+days?\s+ago)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return '';

  // Title-case nicely while preserving short acronyms
  return cleaned
    .split(' ')
    .filter(Boolean)
    .map((word) => (word.length <= 3 && word === word.toUpperCase() ? word : word[0].toUpperCase() + word.slice(1)))
    .join(' ');
}

/**
 * Deterministic Natural Language Transaction Parser.
 * Converts phrases like "Paid ₹480 to Swiggy via UPI yesterday" into a structured ledger draft.
 */
export function parseNaturalLanguageTransaction(
  rawInput: string,
  referenceDate: Date = new Date()
): ParsedNaturalTransaction {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      rawInput,
      amount: null,
      type: 'expense',
      merchant: '',
      category: 'Other',
      date: formatLocalDate(referenceDate),
      paymentMethod: 'UPI',
      isRecurring: false,
      confidence: 0,
      signals: [],
      isValid: false,
    };
  }

  const signals: string[] = [];
  const lower = trimmed.toLowerCase();

  // 1. Amount
  const { amount, matchedText: amountToken } = extractAmount(trimmed);
  if (amount !== null) signals.push(`Amount: ₹${amount.toLocaleString('en-IN')}`);

  // 2. Date
  const { date, matchedText: dateToken, explicit: hasExplicitDate } = extractDate(
    trimmed,
    referenceDate
  );
  if (hasExplicitDate) signals.push(`Date: ${date}`);

  // 3. Payment Method
  let paymentMethod: ParsedPaymentMethod = 'UPI';
  let paymentExplicit = false;
  for (const p of PAYMENT_PATTERNS) {
    if (p.regex.test(trimmed)) {
      paymentMethod = p.method;
      paymentExplicit = true;
      signals.push(`Mode: ${p.method}`);
      break;
    }
  }

  // 4. Recurring
  const isRecurring = RECURRING_PATTERN.test(trimmed);
  if (isRecurring) signals.push('Recurring flag detected');

  // 5. Type (income vs expense)
  const isIncome = INCOME_KEYWORDS.some((kw) => new RegExp(`\\b${kw}\\b`, 'i').test(lower));
  const type: TransactionType = isIncome ? 'income' : 'expense';

  // 6. Merchant & Category
  const extractedMerchant = cleanMerchantText(trimmed, [amountToken, dateToken]);
  const categorization = autoCategorizeTransaction(extractedMerchant || trimmed);

  let category: TransactionCategory = categorization.category;
  if (type === 'income' && category !== 'Investments' && category !== 'Salary' && category !== 'Freelance') {
    category = lower.includes('freelance') ? 'Freelance' : lower.includes('dividend') ? 'Investments' : 'Salary';
  }

  const merchant =
    extractedMerchant ||
    (type === 'income' ? (category === 'Salary' ? 'Monthly Salary' : 'Income Credit') : categorization.cleanMerchant);

  if (merchant) signals.push(`Category: ${category}`);

  // 7. Confidence score
  let confidence = 25;
  if (amount !== null && amount > 0) confidence += 40;
  if (extractedMerchant.length >= 2) confidence += 20;
  if (paymentExplicit) confidence += 8;
  if (hasExplicitDate) confidence += 7;
  confidence = Math.min(99, confidence);

  return {
    rawInput,
    amount,
    type,
    merchant,
    category,
    date,
    paymentMethod,
    isRecurring,
    confidence,
    signals,
    isValid: Boolean(amount !== null && amount > 0 && merchant.length >= 2),
  };
}

