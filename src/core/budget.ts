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

export async function resolvePayeeId(name: string): Promise<string> {
  const payees = await api.getPayees();
  const payee = payees.find(
    (p: { id: string; name: string }) => p.name === name
  );
  if (payee) return payee.id;
  // createPayee returns the new payee's ID as a string
  const id = await api.createPayee({ name }) as string;
  return id;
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
    payeeId: string;
    notes?: string;
  }
): Promise<void> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await api.addTransactions(accountId, [
    {
      date: transaction.date,
      amount: transaction.amount,
      payee_id: transaction.payeeId,
      notes: transaction.notes,
      cleared: true,
    } as any,
  ]);
}
