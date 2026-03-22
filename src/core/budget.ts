import * as api from '@actual-app/api';

export function toAmountCents(amount: number): number {
  return Math.round(amount * 100);
}

export async function resolveAccountId(name: string): Promise<string> {
  const accounts = await api.getAccounts();
  const account = accounts.find(
    (a: { id: string; name: string }) => a.name === name
  );
  if (!account) throw new Error(`Account not found: "${name}"`);
  return account.id;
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

export async function addTransaction(
  accountId: string,
  transaction: {
    date: string;
    amount: number;
    payee: string;
    notes?: string;
  }
): Promise<void> {
  const payees = await api.getPayees();
  const payeeExists = payees.some((p) => p.id === transaction.payee);
  if (!payeeExists) {
    throw new Error(`Payee not found: "${transaction.payee}"`);
  }

  await api.addTransactions(accountId, [
    {
      date: transaction.date,
      amount: transaction.amount,
      payee: transaction.payee,
      notes: transaction.notes,
      cleared: true,
    },
  ]);
  await api.sync();
}
