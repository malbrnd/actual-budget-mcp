import * as api from '@actual-app/api';
import { DEFAULT_LIMIT } from '../tools/get-transactions/schema.js';

export function toAmountCents(amount: number): number {
  return Math.round(amount * 100);
}

export async function getAccounts(): Promise<{ id: string; name: string; type: 'budget' | 'tracking'; balance: number }[]> {
  const accounts = await api.getAccounts();
  const open = accounts.filter((account) => !(account.closed ?? false));

  const balances = await Promise.all(
    open.map((account) => api.getAccountBalance(account.id))
  );

  return open.map((account, i) => ({
    id: account.id,
    name: account.name,
    type: (account.offbudget ?? false) ? 'tracking' as const : 'budget' as const,
    balance: balances[i] / 100,
  }));
}

export async function getPayees(): Promise<{ id: string; name: string }[]> {
  const payees = await api.getPayees();
  return payees
    .filter((p) => !p.transfer_acct)
    .map((p) => ({ id: p.id, name: p.name }));
}

export async function getCategories(): Promise<
  { id: string; name: string; is_income: boolean; categories: { id: string; name: string }[] }[]
> {
  const groups = await api.getCategoryGroups();
  return groups
    .filter((g) => !g.hidden)
    .map((g) => ({
      id: g.id,
      name: g.name,
      is_income: g.is_income ?? false,
      categories: (g.categories ?? [])
        .filter((c) => !c.hidden)
        .map((c) => ({ id: c.id, name: c.name })),
    }));
}

async function getTransferPayee(accountId: string): Promise<string> {
  const payees = await api.getPayees();
  const payee = payees.find((p) => p.transfer_acct === accountId);
  if (!payee) {
    throw new Error(`No transfer payee found for account: ${accountId}`);
  }
  return payee.id;
}

export async function addTransaction(
  accountId: string,
  transaction: {
    date: string;
    amount: number;
    payee?: string;
    notes?: string;
    category?: string;
    transferToAccountId?: string;
  }
): Promise<{ warnings?: string[] }> {
  if (!transaction.transferToAccountId && !transaction.payee) {
    throw new Error('Either payee or transferToAccountId must be provided');
  }

  if (transaction.transferToAccountId) {
    const transferPayeeId = await getTransferPayee(transaction.transferToAccountId);
    await api.addTransactions(
      accountId,
      [{
        date: transaction.date,
        amount: transaction.amount,
        payee: transferPayeeId,
        notes: transaction.notes,
        cleared: false,
      }],
      { runTransfers: true }
    );
    await api.sync();
    return {};
  }

  // Regular transaction path
  const payees = await api.getPayees();
  const payee = payees.find((p) => p.id === transaction.payee);
  if (!payee) {
    throw new Error(`Payee not found: "${transaction.payee}"`);
  }

  if (transaction.category) {
    const groups = await api.getCategoryGroups();
    const categoryExists = groups.some((g) =>
      (g.categories ?? []).some((c) => c.id === transaction.category)
    );
    if (!categoryExists) {
      throw new Error(`Category not found: "${transaction.category}"`);
    }
  }

  await api.addTransactions(accountId, [
    {
      date: transaction.date,
      amount: transaction.amount,
      payee: transaction.payee,
      notes: transaction.notes,
      category: transaction.category,
      cleared: false,
    },
  ]);
  await api.sync();

  const warnings: string[] = [];
  if (!transaction.category && !payee.transfer_acct) {
    warnings.push('Transaction created without a category');
  }

  return warnings.length > 0 ? { warnings } : {};
}

interface GetTransactionsParams {
  startDate: string;
  endDate: string;
  accountId?: string;
  categoryId?: string;
  payeeId?: string;
  limit?: number;
}

interface TransactionResult {
  id: string;
  date: string;
  amount: number;
  payee: string | null;
  category: string | null;
  category_group: string | null;
  account: string;
  notes: string | null;
  cleared: boolean;
}

interface GetSpendingSummaryParams {
  startDate: string;
  endDate: string;
  groupBy: 'category' | 'category_group' | 'payee' | 'month';
  accountId?: string;
  categoryId?: string;
  payeeId?: string;
  includeIncome?: boolean;
  includeTransfers?: boolean;
}

interface SummaryEntry {
  group: string;
  category: string | null;
  category_group: string | null;
  total: number;
  count: number;
}

interface SpendingSummaryResult {
  summary: SummaryEntry[];
  total: number;
  transaction_count: number;
  start_date: string;
  end_date: string;
}

export async function getTransactions(params: GetTransactionsParams): Promise<TransactionResult[]> {
  const { startDate, endDate, accountId, categoryId, payeeId, limit = DEFAULT_LIMIT } = params;

  let query = api.q('transactions')
    .filter({ date: { $gte: startDate, $lte: endDate } })
    .select(['*']);

  if (accountId) {
    query = query.filter({ account: accountId });
  }
  if (categoryId) {
    query = query.filter({ category: categoryId });
  }
  if (payeeId) {
    query = query.filter({ payee: payeeId });
  }

  query = query.orderBy({ date: 'desc' }).limit(limit);

  // aqlQuery returns Promise<unknown> by design — the API is loosely typed.
  // This narrowing reflects the documented { data: [...] } return shape.
  const result = await api.aqlQuery(query);
  const transactions = (result as { data: Array<Record<string, unknown>> }).data;

  if (transactions.length === 0) {
    return [];
  }

  const [payees, categoryGroups, accounts] = await Promise.all([
    api.getPayees(),
    api.getCategoryGroups(),
    api.getAccounts(),
  ]);

  const payeeMap = new Map(payees.map((p) => [p.id, p.name]));
  const accountMap = new Map(accounts.map((a) => [a.id, a.name]));

  const categoryMap = new Map<string, { name: string; groupName: string }>();
  for (const group of categoryGroups) {
    for (const cat of group.categories ?? []) {
      categoryMap.set(cat.id, { name: cat.name, groupName: group.name });
    }
  }

  return transactions.map((tx) => {
    const catInfo = tx.category ? categoryMap.get(tx.category as string) : undefined;
    return {
      id: tx.id as string,
      date: tx.date as string,
      amount: (tx.amount as number) / 100,
      payee: tx.payee ? payeeMap.get(tx.payee as string) ?? null : null,
      category: catInfo?.name ?? null,
      category_group: catInfo?.groupName ?? null,
      account: accountMap.get(tx.account as string) ?? (tx.account as string),
      notes: (tx.notes as string) ?? null,
      cleared: (tx.cleared as boolean) ?? false,
    };
  });
}

export async function getSpendingSummary(params: GetSpendingSummaryParams): Promise<SpendingSummaryResult> {
  const { startDate, endDate, groupBy, accountId, categoryId, payeeId, includeIncome = false, includeTransfers = false } = params;

  let query = api.q('transactions')
    .filter({ date: { $gte: startDate, $lte: endDate } })
    .select(['*']);

  if (accountId) {
    query = query.filter({ account: accountId });
  }
  if (categoryId) {
    query = query.filter({ category: categoryId });
  }
  if (payeeId) {
    query = query.filter({ payee: payeeId });
  }

  const result = await api.aqlQuery(query);
  const transactions = (result as { data: Array<Record<string, unknown>> }).data;

  if (transactions.length === 0) {
    return { summary: [], total: 0, transaction_count: 0, start_date: startDate, end_date: endDate };
  }

  const [payees, categoryGroups] = await Promise.all([
    api.getPayees(),
    api.getCategoryGroups(),
  ]);

  const payeeMap = new Map(payees.map((p) => [p.id, p.name]));
  const transferPayeeIds = new Set(payees.filter((p) => p.transfer_acct).map((p) => p.id));

  const categoryMap = new Map<string, { name: string; groupName: string; isIncome: boolean }>();
  const incomeCategoryIds = new Set<string>();

  for (const group of categoryGroups) {
    const isIncome = group.is_income ?? false;
    for (const cat of group.categories ?? []) {
      categoryMap.set(cat.id, { name: cat.name, groupName: group.name, isIncome });
      if (isIncome) {
        incomeCategoryIds.add(cat.id);
      }
    }
  }

  const filtered = transactions.filter((tx) => {
    const txCategoryId = tx.category as string | null;
    const txPayeeId = tx.payee as string | null;

    if (!includeIncome && txCategoryId && incomeCategoryIds.has(txCategoryId)) {
      return false;
    }
    if (!includeTransfers && txPayeeId && transferPayeeIds.has(txPayeeId)) {
      return false;
    }
    return true;
  });

  const groups = new Map<string, { total: number; count: number; category: string | null; category_group: string | null }>();

  for (const tx of filtered) {
    const txCategoryId = tx.category as string | null;
    const txPayeeId = tx.payee as string | null;
    const amount = (tx.amount as number) / 100;
    let groupKey: string;
    let catField: string | null = null;
    let catGroupField: string | null = null;

    if (groupBy === 'category') {
      const catInfo = txCategoryId ? categoryMap.get(txCategoryId) : undefined;
      groupKey = catInfo?.name ?? 'Uncategorized';
      catField = groupKey;
      catGroupField = catInfo?.groupName ?? 'Uncategorized';
    } else if (groupBy === 'category_group') {
      const catInfo = txCategoryId ? categoryMap.get(txCategoryId) : undefined;
      groupKey = catInfo?.groupName ?? 'Uncategorized';
      catField = null;
      catGroupField = null;
    } else if (groupBy === 'payee') {
      groupKey = txPayeeId ? payeeMap.get(txPayeeId) ?? 'Unknown' : 'Unknown';
      catField = null;
      catGroupField = null;
    } else {
      // month
      groupKey = (tx.date as string).substring(0, 7);
      catField = null;
      catGroupField = null;
    }

    const existing = groups.get(groupKey);
    if (existing) {
      existing.total += amount;
      existing.count += 1;
    } else {
      groups.set(groupKey, { total: amount, count: 1, category: catField, category_group: catGroupField });
    }
  }

  const summary: SummaryEntry[] = Array.from(groups.entries())
    .map(([group, data]) => ({
      group,
      category: data.category,
      category_group: data.category_group,
      total: Math.round(data.total * 100) / 100,
      count: data.count,
    }))
    .sort((a, b) => a.total - b.total);

  const total = Math.round(summary.reduce((sum, s) => sum + s.total, 0) * 100) / 100;
  const transaction_count = filtered.length;

  return { summary, total, transaction_count, start_date: startDate, end_date: endDate };
}

// The getBudgetMonth API returns categoryGroups as Record<string, unknown>[].
// This interface reflects the actual runtime shape, which is not typed upstream.
interface BudgetMonthCategory {
  id: string;
  name: string;
  hidden: boolean;
  budgeted: number;
  spent: number;
  balance: number;
}

interface BudgetMonthGroup {
  id: string;
  name: string;
  is_income: boolean;
  hidden: boolean;
  budgeted: number;
  spent: number;
  balance: number;
  categories: BudgetMonthCategory[];
}

interface GetBudgetMonthDataParams {
  month: string;
  categoryId?: string;
  categoryGroupId?: string;
}

export interface BudgetMonthResult {
  month: string;
  to_budget: number;
  category_groups: {
    id: string;
    name: string;
    budgeted: number;
    spent: number;
    remaining: number;
    categories: {
      id: string;
      name: string;
      budgeted: number;
      spent: number;
      remaining: number;
    }[];
  }[];
}

export async function getBudgetMonthData(params: GetBudgetMonthDataParams): Promise<BudgetMonthResult> {
  const { month, categoryId, categoryGroupId } = params;

  const data = await api.getBudgetMonth(month);
  const rawGroups = data.categoryGroups as unknown as BudgetMonthGroup[];

  const toAmount = (cents: number) => Math.round(cents) / 100;

  let groups = rawGroups
    .filter((g) => !g.hidden)
    .map((g) => ({
      id: g.id,
      name: g.name,
      budgeted: toAmount(g.budgeted),
      spent: toAmount(g.spent),
      remaining: toAmount(g.balance),
      // Note: group-level budgeted/spent/remaining totals come from the API and
      // include hidden categories. We filter hidden categories from the list but
      // do not recompute group totals to stay consistent with the API's view.
      categories: (g.categories ?? [])
        .filter((c) => !c.hidden)
        .map((c) => ({
          id: c.id,
          name: c.name,
          budgeted: toAmount(c.budgeted),
          spent: toAmount(c.spent),
          remaining: toAmount(c.balance),
        })),
    }));

  if (categoryId) {
    groups = groups
      .map((g) => {
        const categories = g.categories.filter((c) => c.id === categoryId);
        if (categories.length === 0) return { ...g, categories };
        // Recompute group totals from visible categories so they match what's shown
        return {
          ...g,
          budgeted: categories.reduce((sum, c) => sum + c.budgeted, 0),
          spent: categories.reduce((sum, c) => sum + c.spent, 0),
          remaining: categories.reduce((sum, c) => sum + c.remaining, 0),
          categories,
        };
      })
      .filter((g) => g.categories.length > 0);
  } else if (categoryGroupId) {
    groups = groups.filter((g) => g.id === categoryGroupId);
  }

  return {
    month: data.month,
    to_budget: toAmount(data.toBudget),
    category_groups: groups,
  };
}
