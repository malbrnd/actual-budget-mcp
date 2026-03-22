import * as api from '@actual-app/api';
import { DEFAULT_LIMIT } from '../tools/get-transactions/schema.js';

export function toAmountCents(amount: number): number {
  return Math.round(amount * 100);
}

export async function getAccounts(): Promise<{ id: string; name: string; type: 'budget' | 'tracking' }[]> {
  const accounts = await api.getAccounts();
  return accounts
    .filter((account) => !(account.closed ?? false))
    .map((account) => ({
      id: account.id,
      name: account.name,
      type: (account.offbudget ?? false) ? 'tracking' as const : 'budget' as const,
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

export async function addTransaction(
  accountId: string,
  transaction: {
    date: string;
    amount: number;
    payee: string;
    notes?: string;
    category?: string;
  }
): Promise<{ warnings?: string[] }> {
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
      cleared: true,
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
