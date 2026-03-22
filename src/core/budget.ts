import * as api from '@actual-app/api';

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
