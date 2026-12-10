'use client';

import { useState, useMemo } from 'react';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  PlusCircle,
  Upload,
  Download,
  ScanLine,
  Search,
  Filter,
  Trash2,
  Sparkles,
  AlertTriangle,
  Repeat,
  ArrowUpRight,
  ArrowDownRight,
  Wand2,
  CheckCircle2,
} from 'lucide-react';
import { useFinwiseData } from '@/hooks/use-finwise-data';
import { Transaction, TransactionType, TransactionCategory } from '@/lib/types/finance';
import { autoCategorizeTransaction } from '@/lib/finance/intelligence';
import { parseNaturalLanguageTransaction } from '@/lib/finance/nl-transaction-parser';
import { addTransaction, deleteTransaction } from '@/lib/finance/firestore-service';
import { exportTransactionsCSV } from '@/lib/finance/export';
import { useToast } from '@/hooks/use-toast';
import { CSVImportDialog } from './csv-import-dialog';
import { ScanBill } from '@/components/expenses/scan-bill';
import { cn } from '@/lib/utils';

const CATEGORIES: TransactionCategory[] = [
  'Salary',
  'Freelance',
  'Food & Dining',
  'Transportation',
  'Housing & Rent',
  'Utilities',
  'Shopping',
  'Entertainment',
  'Healthcare',
  'Education',
  'Travel',
  'Debt & EMI',
  'Subscriptions',
  'Investments',
  'Other',
];

export function TransactionsManager() {
  const finwise = useFinwiseData();
  const { toast } = useToast();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedType, setSelectedType] = useState<string>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isCsvOpen, setIsCsvOpen] = useState(false);
  const [isScanOpen, setIsScanOpen] = useState(false);
  const [nlInput, setNlInput] = useState('');
  const [isNlSaving, setIsNlSaving] = useState(false);

  const parsedNl = useMemo(() => parseNaturalLanguageTransaction(nlInput), [nlInput]);

  // Form states for manual transaction addition
  const [formData, setFormData] = useState({
    merchant: '',
    amount: '',
    type: 'expense' as TransactionType,
    category: 'Food & Dining',
    date: new Date().toISOString().substring(0, 10),
    isRecurring: false,
    paymentMethod: 'UPI' as const,
  });

  const handleMerchantChange = (val: string) => {
    const { category, cleanMerchant } = autoCategorizeTransaction(val);
    setFormData((prev) => ({
      ...prev,
      merchant: val,
      category: prev.category === 'Food & Dining' ? category : prev.category,
    }));
  };

  const handleSaveTransaction = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(formData.amount);
    if (isNaN(amt) || amt <= 0 || !formData.merchant.trim()) {
      toast({ variant: 'destructive', title: 'Invalid Input', description: 'Please enter valid details.' });
      return;
    }

    const txPayload = {
      merchant: formData.merchant.trim(),
      amount: amt,
      type: formData.type,
      category: formData.category,
      date: formData.date,
      isRecurring: formData.isRecurring,
      paymentMethod: formData.paymentMethod,
      description: `Manual transaction - ${formData.merchant}`,
    };

    if (!finwise.isAuthenticated || !finwise.firestore || !finwise.user?.uid) {
      finwise.addDemoTransaction(txPayload);
      toast({
        title: 'Demo Session Updated',
        description: `Added ₹${amt.toLocaleString('en-IN')} to your active demo ledger.`,
      });
      setIsAddOpen(false);
      return;
    }

    try {
      await addTransaction(finwise.firestore, finwise.user.uid, txPayload);
      toast({ title: 'Transaction Saved', description: `Added ₹${amt.toLocaleString('en-IN')}.` });
    } catch (err: any) {
      const msg = (err?.message || '').toLowerCase();
      if (err?.code === 'permission-denied' || msg.includes('permission')) {
        finwise.addLocalTransaction(txPayload);
        toast({
          title: 'Saved Locally (Cloud Rules Pending)',
          description: `Added ₹${amt.toLocaleString('en-IN')}. Deploy firestore.rules in Firebase Console for cloud sync.`,
        });
      } else {
        toast({ variant: 'destructive', title: 'Error', description: err.message || 'Failed to save.' });
        return;
      }
    }
    setIsAddOpen(false);
    setFormData({
      merchant: '',
      amount: '',
      type: 'expense',
      category: 'Food & Dining',
      date: new Date().toISOString().substring(0, 10),
      isRecurring: false,
      paymentMethod: 'UPI',
    });
  };

  const handleDelete = async (id: string) => {
    if (id.startsWith('local-tx-')) {
      finwise.deleteLocalTransaction(id);
      toast({ title: 'Deleted', description: 'Local transaction removed.' });
      return;
    }
    if (!finwise.isAuthenticated || !finwise.firestore || !finwise.user?.uid) {
      toast({ title: 'Notice', description: 'Sample transaction removed from demo view.' });
      return;
    }
    try {
      await deleteTransaction(finwise.firestore, finwise.user.uid, id);
      toast({ title: 'Deleted', description: 'Transaction removed.' });
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Delete Failed', description: err.message });
    }
  };

  const handleQuickNlSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!parsedNl.isValid || !parsedNl.amount) {
      toast({
        variant: 'destructive',
        title: 'Could not parse entry',
        description: 'Include an amount and merchant (e.g. "Paid ₹480 to Swiggy via UPI yesterday").',
      });
      return;
    }

    setIsNlSaving(true);
    try {
      const txPayload = {
        merchant: parsedNl.merchant,
        amount: parsedNl.amount,
        type: parsedNl.type,
        category: parsedNl.category,
        date: parsedNl.date,
        isRecurring: parsedNl.isRecurring,
        paymentMethod: parsedNl.paymentMethod,
        description: `Quick NL Log: "${parsedNl.rawInput.trim()}"`,
      };

      if (!finwise.isAuthenticated || !finwise.firestore || !finwise.user?.uid) {
        finwise.addDemoTransaction(txPayload);
        toast({
          title: 'Logged via Smart NL Parser',
          description: `${parsedNl.type === 'income' ? '+' : '-'}₹${parsedNl.amount.toLocaleString('en-IN')} • ${parsedNl.merchant} (${parsedNl.category})`,
        });
      } else {
        try {
          await addTransaction(finwise.firestore, finwise.user.uid, txPayload);
          toast({
            title: 'Transaction Committed',
            description: `${parsedNl.type === 'income' ? '+' : '-'}₹${parsedNl.amount.toLocaleString('en-IN')} • ${parsedNl.merchant} (${parsedNl.category})`,
          });
        } catch (txErr: any) {
          const msg = (txErr?.message || '').toLowerCase();
          if (txErr?.code === 'permission-denied' || msg.includes('permission')) {
            finwise.addLocalTransaction(txPayload);
            toast({
              title: 'Logged Locally (Cloud Rules Pending)',
              description: `${parsedNl.type === 'income' ? '+' : '-'}₹${parsedNl.amount.toLocaleString('en-IN')} • ${parsedNl.merchant}`,
            });
          } else {
            throw txErr;
          }
        }
      }
      setNlInput('');
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Failed to log', description: err?.message || 'Error saving transaction.' });
    } finally {
      setIsNlSaving(false);
    }
  };

  // Filtered transactions
  const filteredTransactions = finwise.transactions.filter((tx) => {
    const matchesSearch =
      tx.merchant.toLowerCase().includes(searchQuery.toLowerCase()) ||
      tx.category.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesType = selectedType === 'all' || tx.type === selectedType;
    const matchesCategory = selectedCategory === 'all' || tx.category === selectedCategory;
    return matchesSearch && matchesType && matchesCategory;
  });

  return (
    <div className="space-y-6">
      {/* AI Expense Intelligence Cards (Phase 4) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* MoM Spending Intelligence */}
        <Card className="border border-border/70 bg-card/60 shadow-sm">
          <CardHeader className="p-4 pb-2">
            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <Sparkles className="size-3.5 text-accent" />
              AI Spending Intelligence
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-1 space-y-1 text-xs">
            {finwise.spendingMoM.summaryInsights.map((insight, idx) => (
              <p key={idx} className="text-muted-foreground leading-relaxed">
                • {insight}
              </p>
            ))}
          </CardContent>
        </Card>

        {/* Unusual Spending Anomalies */}
        <Card className="border border-border/70 bg-card/60 shadow-sm">
          <CardHeader className="p-4 pb-2">
            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-amber-400 flex items-center gap-1.5">
              <AlertTriangle className="size-3.5" />
              Unusual Spending Detected
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-1 text-xs">
            {finwise.unusualSpending.length > 0 ? (
              <div className="space-y-2">
                {finwise.unusualSpending.slice(0, 2).map((item, idx) => (
                  <div key={idx} className="bg-amber-500/5 p-2 rounded border border-amber-500/20">
                    <span className="font-semibold text-foreground">{item.transaction.merchant}</span>: {item.reason}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-muted-foreground">
                No spending spikes detected. All expenses are within normal statistical ranges.
              </p>
            )}
          </CardContent>
        </Card>

        {/* Recurring Transactions Detected */}
        <Card className="border border-border/70 bg-card/60 shadow-sm">
          <CardHeader className="p-4 pb-2">
            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-sky-400 flex items-center gap-1.5">
              <Repeat className="size-3.5" />
              Recurring Payments ({finwise.recurringTransactions.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-1 text-xs">
            {finwise.recurringTransactions.length > 0 ? (
              <div className="space-y-1.5">
                {finwise.recurringTransactions.slice(0, 3).map((r, idx) => (
                  <div key={idx} className="flex justify-between items-center text-muted-foreground">
                    <span className="truncate">{r.merchant}</span>
                    <span className="font-semibold text-foreground">
                      ₹{r.estimatedAmount.toLocaleString('en-IN')}/mo
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-muted-foreground">No recurring subscription patterns detected yet.</p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Smart Natural-Language Quick-Log Bar */}
      <Card className="border border-accent/35 bg-gradient-to-r from-accent/10 via-card to-card shadow-sm">
        <CardContent className="p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="size-7 rounded-lg bg-accent/15 border border-accent/30 flex items-center justify-center text-accent">
                <Wand2 className="size-3.5" />
              </div>
              <div>
                <h3 className="text-xs font-semibold text-foreground">
                  Natural-Language Quick Log
                </h3>
                <p className="text-[11px] text-muted-foreground">
                  Type naturally — our deterministic entity extractor parses amount, merchant, category, date & payment mode live.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[
                'Paid ₹480 to Swiggy via UPI yesterday',
                'Salary credited 1.2L net banking',
                'Netflix 649 monthly credit card',
              ].map((sample) => (
                <button
                  key={sample}
                  type="button"
                  onClick={() => setNlInput(sample)}
                  className="text-[10px] px-2 py-0.5 rounded-full bg-muted/60 hover:bg-muted text-muted-foreground hover:text-foreground border border-border/60 transition-colors"
                >
                  {sample}
                </button>
              ))}
            </div>
          </div>

          <form onSubmit={handleQuickNlSubmit} className="flex flex-col sm:flex-row gap-2">
            <Input
              value={nlInput}
              onChange={(e) => setNlInput(e.target.value)}
              placeholder='Try: "Spent 1.5k on Uber via Credit Card yesterday" or "Received 15000 freelance"'
              className="h-9 text-xs bg-background/80"
            />
            <Button
              type="submit"
              size="sm"
              disabled={!parsedNl.isValid || isNlSaving}
              className="h-9 text-xs gap-1.5 shrink-0 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold"
            >
              <CheckCircle2 className="size-3.5" />
              {isNlSaving ? 'Logging...' : 'Log Entry'}
            </Button>
          </form>

          {nlInput.trim().length > 0 && (
            <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px]">
              <Badge
                variant="outline"
                className={cn(
                  'text-[10px]',
                  parsedNl.type === 'income'
                    ? 'border-emerald-500/40 text-emerald-400 bg-emerald-500/10'
                    : 'border-rose-500/40 text-rose-400 bg-rose-500/10'
                )}
              >
                {parsedNl.type === 'income' ? 'INCOME' : 'EXPENSE'}
              </Badge>
              <Badge variant="secondary" className="text-[10px] font-semibold">
                {parsedNl.amount !== null ? `₹${parsedNl.amount.toLocaleString('en-IN')}` : 'Amount ?'}
              </Badge>
              <Badge variant="outline" className="text-[10px]">
                Merchant: {parsedNl.merchant || '—'}
              </Badge>
              <Badge variant="outline" className="text-[10px]">
                Category: {parsedNl.category}
              </Badge>
              <Badge variant="outline" className="text-[10px]">
                Mode: {parsedNl.paymentMethod}
              </Badge>
              <Badge variant="outline" className="text-[10px]">
                Date: {parsedNl.date}
              </Badge>
              {parsedNl.isRecurring && (
                <Badge className="text-[10px] bg-sky-500/15 text-sky-400 border border-sky-500/30">
                  Recurring
                </Badge>
              )}
              <span className="ml-auto text-[10px] text-muted-foreground">
                Parser confidence: <span className="font-semibold text-foreground">{parsedNl.confidence}%</span>
              </span>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Main Ledger Header Controls */}
      <Card className="shadow-sm border border-border/70">
        <CardHeader className="p-4 sm:p-6 border-b">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <CardTitle className="text-base font-semibold">Transactions Ledger</CardTitle>
              <CardDescription className="text-xs">
                Manage, filter, and track all incoming & outgoing cash flows
              </CardDescription>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* CSV Import */}
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsCsvOpen(true)}
                className="h-8 text-xs gap-1.5"
              >
                <Upload className="size-3.5" />
                Import CSV
              </Button>

              {/* CSV Export */}
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  exportTransactionsCSV(finwise.transactions);
                  toast({
                    title: 'Transactions Exported',
                    description: `Successfully exported ${finwise.transactions.length} transactions as CSV.`,
                  });
                }}
                className="h-8 text-xs gap-1.5"
              >
                <Download className="size-3.5" />
                Export CSV
              </Button>

              {/* Scan Bill */}
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsScanOpen(true)}
                className="h-8 text-xs gap-1.5 border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/10"
              >
                <ScanLine className="size-3.5" />
                Scan Bill
              </Button>

              {/* Add Transaction Dialog */}
              <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
                <DialogTrigger asChild>
                  <Button size="sm" className="h-8 text-xs gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold shadow-sm">
                    <PlusCircle className="size-3.5" />
                    Add Transaction
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Add Transaction</DialogTitle>
                    <DialogDescription className="text-xs">
                      Record income or expense with automatic category suggestions.
                    </DialogDescription>
                  </DialogHeader>

                  <form onSubmit={handleSaveTransaction} className="space-y-4 py-2">
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-foreground">Merchant / Description</label>
                      <Input
                        placeholder="e.g. Swiggy, Netflix, Salary, Uber"
                        value={formData.merchant}
                        onChange={(e) => handleMerchantChange(e.target.value)}
                        required
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-xs font-medium text-foreground">Amount (₹)</label>
                        <Input
                          type="number"
                          placeholder="e.g. 1500"
                          value={formData.amount}
                          onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
                          required
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs font-medium text-foreground">Type</label>
                        <Select
                          value={formData.type}
                          onValueChange={(val: TransactionType) =>
                            setFormData({ ...formData, type: val })
                          }
                        >
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="expense">Expense</SelectItem>
                            <SelectItem value="income">Income</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-xs font-medium text-foreground">Category</label>
                        <Select
                          value={formData.category}
                          onValueChange={(val) => setFormData({ ...formData, category: val })}
                        >
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {CATEGORIES.map((cat) => (
                              <SelectItem key={cat} value={cat}>
                                {cat}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs font-medium text-foreground">Date</label>
                        <Input
                          type="date"
                          value={formData.date}
                          onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                          required
                        />
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pt-2">
                      <input
                        type="checkbox"
                        id="isRecurring"
                        checked={formData.isRecurring}
                        onChange={(e) =>
                          setFormData({ ...formData, isRecurring: e.target.checked })
                        }
                        className="rounded border-border text-accent focus:ring-accent"
                      />
                      <label htmlFor="isRecurring" className="text-xs text-muted-foreground cursor-pointer">
                        Mark as recurring monthly payment
                      </label>
                    </div>

                    <DialogFooter className="pt-4">
                      <Button type="button" variant="outline" size="sm" onClick={() => setIsAddOpen(false)}>
                        Cancel
                      </Button>
                      <Button type="submit" size="sm">
                        Save Transaction
                      </Button>
                    </DialogFooter>
                  </form>
                </DialogContent>
              </Dialog>
            </div>
          </div>

          {/* Search & Filters */}
          <div className="flex flex-col sm:flex-row gap-3 pt-4">
            <div className="relative flex-1">
              <Search className="size-4 absolute left-2.5 top-2.5 text-muted-foreground" />
              <Input
                placeholder="Search transactions or merchants..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-8 text-xs h-9"
              />
            </div>

            <div className="flex gap-2">
              <Select value={selectedType} onValueChange={setSelectedType}>
                <SelectTrigger className="w-[120px] text-xs h-9">
                  <SelectValue placeholder="All Types" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Types</SelectItem>
                  <SelectItem value="expense">Expenses</SelectItem>
                  <SelectItem value="income">Income</SelectItem>
                </SelectContent>
              </Select>

              <Select value={selectedCategory} onValueChange={setSelectedCategory}>
                <SelectTrigger className="w-[140px] text-xs h-9">
                  <SelectValue placeholder="All Categories" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Categories</SelectItem>
                  {CATEGORIES.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>

        {/* Ledger Table */}
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent text-xs">
                <TableHead>Date</TableHead>
                <TableHead>Merchant / Description</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Method</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead className="w-[50px]"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredTransactions.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-8 text-xs text-muted-foreground">
                    No transactions match your search criteria.
                  </TableCell>
                </TableRow>
              ) : (
                filteredTransactions.map((tx) => {
                  const isIncome = tx.type === 'income';

                  return (
                    <TableRow key={tx.id} className="text-xs hover:bg-secondary/40 transition-colors">
                      <TableCell className="font-mono text-muted-foreground whitespace-nowrap">
                        {tx.date}
                      </TableCell>
                      <TableCell>
                        <div className="font-semibold text-foreground flex items-center gap-1.5">
                          {tx.merchant}
                          {tx.isRecurring && (
                            <Badge variant="outline" className="text-[9px] py-0 px-1 border-violet-500/30 bg-violet-500/10 text-violet-400 font-mono">
                              Recurring
                            </Badge>
                          )}
                        </div>
                        {tx.description && (
                          <div className="text-[11px] text-muted-foreground truncate max-w-xs">
                            {tx.description}
                          </div>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary" className="text-[10px] py-0 font-normal">
                          {tx.category}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-muted-foreground font-mono text-[11px]">{tx.paymentMethod || 'UPI'}</TableCell>
                      <TableCell className="text-right font-bold whitespace-nowrap">
                        <span
                          className={cn(
                            "inline-flex items-center gap-0.5 tabular-nums font-mono",
                            isIncome ? "text-emerald-400" : "text-rose-400"
                          )}
                        >
                          {isIncome ? <ArrowUpRight className="size-3 text-emerald-400" /> : <ArrowDownRight className="size-3 text-rose-400" />}
                          {isIncome ? '+' : '-'}₹{tx.amount.toLocaleString('en-IN')}
                        </span>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleDelete(tx.id)}
                          className="size-7 text-muted-foreground hover:text-rose-400 hover:bg-rose-500/10"
                          title="Delete"
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* CSV Import Dialog Component */}
      <CSVImportDialog
        open={isCsvOpen}
        onOpenChange={setIsCsvOpen}
        existingTransactions={finwise.transactions}
        firestore={finwise.firestore}
        userId={finwise.user?.uid || null}
        onSuccess={() => {}}
      />

      {/* Bill Scanner Dialog Component */}
      <Dialog open={isScanOpen} onOpenChange={setIsScanOpen}>
        <DialogContent className="max-w-xl w-[92vw] max-h-[85vh] overflow-y-auto p-4 sm:p-5">
          <DialogHeader>
            <DialogTitle>AI Receipt & Bill Scanner</DialogTitle>
            <DialogDescription className="text-xs">
              Upload a photo or receipt to automatically extract vendor, amount, date, and line items.
            </DialogDescription>
          </DialogHeader>
          <div className="pt-2">
            <ScanBill
              onSuccess={() => setIsScanOpen(false)}
              onCancel={() => setIsScanOpen(false)}
            />
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
