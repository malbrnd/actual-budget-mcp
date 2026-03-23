# Transfer Support + Account Balance Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Extend `create_transaction` to support account-to-account transfers, and add a `balance` field to `list_accounts`.

**Architecture:** Add an optional `transfer_to_account_id` field to `create_transaction` (mutually exclusive with `payee_id`). When present, resolve the system transfer payee via a new internal helper in `budget.ts` and call `api.addTransactions` with `runTransfers: true`. Separately, fetch account balances in parallel during `getAccounts`.

**Tech Stack:** TypeScript (strict), `@actual-app/api`, `@sinclair/typebox`, `vitest`

**Spec:** `docs/specs/2026-03-22-transfer-and-account-balance-design.md`

---

## File Map

| File | Change |
|---|---|
| `src/core/budget.ts` | Add `getTransferPayee` helper; update `addTransaction` for transfers; update `getAccounts` to fetch balances |
| `src/tools/create-transaction/schema.ts` | Make `payee_id` optional; add `transfer_to_account_id` optional field |
| `src/tools/create-transaction/index.ts` | Add mutual-exclusion validation; add transfer path |
| `src/__tests__/budget.test.ts` | Add `getAccountBalance` to API mock; update `getAccounts` tests; add transfer tests |
| `src/__tests__/list-accounts.test.ts` | Update mock data and assertions to include `balance` field |
| `src/__tests__/create-transaction.test.ts` | Add tests for transfer path and mutual-exclusion validation |

---

## Task 1: Add balance to `getAccounts`

**Files:**
- Modify: `src/core/budget.ts`
- Modify: `src/__tests__/budget.test.ts`
- Modify: `src/__tests__/list-accounts.test.ts`

### Step 1.1: Add `getAccountBalance` to the API mock in `budget.test.ts`

In `src/__tests__/budget.test.ts`, the `vi.mock('@actual-app/api', ...)` block needs `getAccountBalance` added:

```typescript
// In the vi.mock('@actual-app/api', ...) factory (around line 4), add to the returned object:
getAccountBalance: vi.fn(),
```

Also add `getAccountBalance` to the import line (around line 24):
```typescript
import * as api from '@actual-app/api';
// (no change needed — `api` is already imported as a namespace)
```

- [ ] Add `getAccountBalance: vi.fn()` to the mock factory in `budget.test.ts`

### Step 1.2: Write failing tests for `getAccounts` balance

In `src/__tests__/budget.test.ts`, replace the existing `getAccounts` describe block tests with updated ones that include `balance`. The existing tests assert `toEqual` without `balance` — they'll fail once we add the field. Update them and add a new balance test:

```typescript
describe('getAccounts', () => {
  it('returns open accounts with mapped type and balance', async () => {
    vi.mocked(api.getAccounts).mockResolvedValue([
      { id: 'acc-1', name: 'Checking', offbudget: false, closed: false },
      { id: 'acc-2', name: 'Investment', offbudget: true, closed: false },
      { id: 'acc-3', name: 'Old Account', offbudget: false, closed: true },
    ]);
    vi.mocked(api.getAccountBalance)
      .mockResolvedValueOnce(150000)  // acc-1: $1500.00
      .mockResolvedValueOnce(-5000);  // acc-2: -$50.00

    const accounts = await getAccounts();

    expect(accounts).toEqual([
      { id: 'acc-1', name: 'Checking', type: 'budget', balance: 1500 },
      { id: 'acc-2', name: 'Investment', type: 'tracking', balance: -50 },
    ]);
  });

  it('treats undefined offbudget as budget', async () => {
    vi.mocked(api.getAccounts).mockResolvedValue([
      { id: 'acc-1', name: 'Checking' },
    ]);
    vi.mocked(api.getAccountBalance).mockResolvedValueOnce(0);

    const accounts = await getAccounts();

    expect(accounts).toEqual([
      { id: 'acc-1', name: 'Checking', type: 'budget', balance: 0 },
    ]);
  });

  it('treats undefined closed as open', async () => {
    vi.mocked(api.getAccounts).mockResolvedValue([
      { id: 'acc-1', name: 'Savings' },
    ]);
    vi.mocked(api.getAccountBalance).mockResolvedValueOnce(1000);

    const accounts = await getAccounts();

    expect(accounts).toHaveLength(1);
  });

  it('returns empty array when all accounts are closed', async () => {
    vi.mocked(api.getAccounts).mockResolvedValue([
      { id: 'acc-1', name: 'Old', offbudget: false, closed: true },
      { id: 'acc-2', name: 'Older', offbudget: true, closed: true },
    ]);
    // No getAccountBalance mock needed — all accounts are filtered out before
    // getAccountBalance is called, so Promise.all([]) short-circuits cleanly.

    const accounts = await getAccounts();

    expect(accounts).toEqual([]);
  });

  it('returns empty array when no accounts exist', async () => {
    vi.mocked(api.getAccounts).mockResolvedValue([]);

    const accounts = await getAccounts();

    expect(accounts).toEqual([]);
  });
});
```

- [ ] Replace the `getAccounts` describe block in `budget.test.ts` with the above

### Step 1.3: Run tests to confirm they fail

```bash
npm test -- --reporter=verbose src/__tests__/budget.test.ts
```

Expected: `getAccounts` tests fail with type/assertion errors.

- [ ] Confirm tests fail as expected

### Step 1.4: Implement balance in `getAccounts` in `budget.ts`

Replace the existing `getAccounts` function (lines 8–17 in `budget.ts`):

```typescript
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
    balance: Math.round(balances[i]) / 100,
  }));
}
```

- [ ] Update `getAccounts` in `src/core/budget.ts`

### Step 1.5: Run tests — `budget.test.ts` should pass

```bash
npm test -- --reporter=verbose src/__tests__/budget.test.ts
```

Expected: all `getAccounts` tests PASS.

- [ ] Confirm `budget.test.ts` passes

### Step 1.6: Update `list-accounts.test.ts` mock data

The `list-accounts.test.ts` mocks `getAccounts` directly (not the API), so its mock return values need `balance` added. Only the first test needs changes — the "empty array" test returns `[]` so no `balance` field is needed, and the error test never reaches the content assertion.

```typescript
// Replace the first test's mock:
vi.mocked(budget.getAccounts).mockResolvedValue([
  { id: 'acc-1', name: 'Checking', type: 'budget', balance: 1500 },
  { id: 'acc-2', name: 'Investment', type: 'tracking', balance: -50 },
]);

// Update the assertion:
expect(result.content[0]).toEqual({
  type: 'text',
  text: JSON.stringify({
    accounts: [
      { id: 'acc-1', name: 'Checking', type: 'budget', balance: 1500 },
      { id: 'acc-2', name: 'Investment', type: 'tracking', balance: -50 },
    ],
  }),
});
```

- [ ] Update `src/__tests__/list-accounts.test.ts` mock data and assertions

### Step 1.7: Run all tests

```bash
npm test
```

Expected: all tests PASS.

- [ ] Confirm all tests pass

### Step 1.8: Build

```bash
npm run build
```

Expected: no TypeScript errors.

- [ ] Confirm build passes

### Step 1.9: Commit

```bash
git add src/core/budget.ts src/__tests__/budget.test.ts src/__tests__/list-accounts.test.ts
git commit -m "feat: add balance field to list_accounts"
```

- [ ] Commit

---

## Task 2: Add transfer support to `budget.ts`

**Files:**
- Modify: `src/core/budget.ts`
- Modify: `src/__tests__/budget.test.ts`

### Step 2.1: Write failing tests for `getTransferPayee` and `addTransaction` with transfer

Add these test cases to `src/__tests__/budget.test.ts`. Add `getPayees` mock setup as needed (it's already in the mock factory).

```typescript
describe('getTransferPayee (via addTransaction)', () => {
  it('resolves transfer payee by account id and calls addTransactions with runTransfers', async () => {
    vi.mocked(api.getPayees).mockResolvedValue([
      { id: 'pay-transfer-visa', name: 'Transfer : Visa', transfer_acct: 'acc-visa' },
      { id: 'pay-normal', name: 'Groceries', transfer_acct: null },
    ]);
    vi.mocked(api.addTransactions).mockResolvedValue('ok');
    vi.mocked(api.sync).mockResolvedValue(undefined);

    const result = await addTransaction('acc-checking', {
      date: '2026-03-22',
      amount: -5000,
      transferToAccountId: 'acc-visa',
    });

    expect(api.addTransactions).toHaveBeenCalledWith(
      'acc-checking',
      [expect.objectContaining({ payee: 'pay-transfer-visa', amount: -5000 })],
      { runTransfers: true }
    );
    expect(result).toEqual({});
  });

  it('throws when no transfer payee exists for the target account', async () => {
    vi.mocked(api.getPayees).mockResolvedValue([
      { id: 'pay-normal', name: 'Groceries', transfer_acct: null },
    ]);

    await expect(
      addTransaction('acc-checking', {
        date: '2026-03-22',
        amount: -5000,
        transferToAccountId: 'acc-nonexistent',
      })
    ).rejects.toThrow('No transfer payee found for account: acc-nonexistent');
  });

  it('throws when called with neither payee nor transferToAccountId', async () => {
    await expect(
      addTransaction('acc-checking', {
        date: '2026-03-22',
        amount: -5000,
      })
    ).rejects.toThrow('Either payee or transferToAccountId must be provided');
  });

  it('does not emit category warning for transfers', async () => {
    vi.mocked(api.getPayees).mockResolvedValue([
      { id: 'pay-transfer-visa', name: 'Transfer : Visa', transfer_acct: 'acc-visa' },
    ]);
    vi.mocked(api.addTransactions).mockResolvedValue('ok');
    vi.mocked(api.sync).mockResolvedValue(undefined);

    const result = await addTransaction('acc-checking', {
      date: '2026-03-22',
      amount: -5000,
      transferToAccountId: 'acc-visa',
    });

    expect(result.warnings).toBeUndefined();
  });
});
```

- [ ] Add `getTransferPayee` / transfer tests to `budget.test.ts`

### Step 2.2: Run tests to confirm they fail

```bash
npm test -- --reporter=verbose src/__tests__/budget.test.ts
```

Expected: new transfer tests FAIL (function/param doesn't exist yet).

- [ ] Confirm tests fail

### Step 2.3: Implement `getTransferPayee` helper and update `addTransaction` in `budget.ts`

Add the private helper just before `addTransaction`:

```typescript
async function getTransferPayee(accountId: string): Promise<string> {
  const payees = await api.getPayees();
  const payee = payees.find((p) => p.transfer_acct === accountId);
  if (!payee) {
    throw new Error(`No transfer payee found for account: ${accountId}`);
  }
  return payee.id;
}
```

Update the `addTransaction` signature and body to add the `transferToAccountId` path:

```typescript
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
        cleared: true,
      }],
      { runTransfers: true }
    );
    await api.sync();
    return {};
  }

  // Regular transaction path (existing logic)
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
```

- [ ] Add `getTransferPayee` helper to `src/core/budget.ts`
- [ ] Update `addTransaction` signature and body in `src/core/budget.ts`

### Step 2.4: Run tests

```bash
npm test -- --reporter=verbose src/__tests__/budget.test.ts
```

Expected: all tests PASS.

- [ ] Confirm all `budget.test.ts` tests pass

### Step 2.5: Run full test suite and build

```bash
npm test && npm run build
```

Expected: all tests pass, no TypeScript errors.

- [ ] Confirm all tests pass and build succeeds

### Step 2.6: Commit

```bash
git add src/core/budget.ts src/__tests__/budget.test.ts
git commit -m "feat: add transfer payee resolution and runTransfers support to addTransaction"
```

- [ ] Commit

---

## Task 3: Update `create_transaction` schema and handler

**Files:**
- Modify: `src/tools/create-transaction/schema.ts`
- Modify: `src/tools/create-transaction/index.ts`
- Modify: `src/__tests__/create-transaction.test.ts`

### Step 3.1: Write failing tests for the handler

Add these tests to `src/__tests__/create-transaction.test.ts`. The mock at the top of the file already mocks `budget.addTransaction` — no changes needed to the mock setup.

```typescript
describe('handleCreateTransaction — transfer path', () => {
  it('calls addTransaction with transferToAccountId when transfer_to_account_id is provided', async () => {
    vi.mocked(budget.addTransaction).mockResolvedValue({});

    const result = await handleCreateTransaction({
      account_id: 'acc-checking',
      amount: -50,
      date: '2026-03-22',
      transfer_to_account_id: 'acc-visa',
    });

    expect(budget.addTransaction).toHaveBeenCalledWith('acc-checking', {
      date: '2026-03-22',
      amount: -5000,
      transferToAccountId: 'acc-visa',
    });
    expect(result).toEqual({ content: [{ type: 'text', text: '{"success":true}' }] });
  });

  it('returns error when both payee_id and transfer_to_account_id are provided', async () => {
    const result = await handleCreateTransaction({
      account_id: 'acc-1',
      amount: -50,
      date: '2026-03-22',
      payee_id: 'pay-1',
      transfer_to_account_id: 'acc-visa',
    });

    expect(result.isError).toBe(true);
    const text = JSON.parse((result.content[0] as { type: 'text'; text: string }).text);
    expect(text.error).toContain('not both');
  });

  it('returns error when neither payee_id nor transfer_to_account_id is provided', async () => {
    const result = await handleCreateTransaction({
      account_id: 'acc-1',
      amount: -50,
      date: '2026-03-22',
    });

    expect(result.isError).toBe(true);
    const text = JSON.parse((result.content[0] as { type: 'text'; text: string }).text);
    expect(text.error).toContain('Exactly one');
  });
});
```

- [ ] Add transfer handler tests to `src/__tests__/create-transaction.test.ts`

### Step 3.2: Run tests to confirm they fail

```bash
npm test -- --reporter=verbose src/__tests__/create-transaction.test.ts
```

Expected: new transfer tests FAIL.

- [ ] Confirm tests fail

### Step 3.3: Update the schema

Replace the contents of `src/tools/create-transaction/schema.ts`:

```typescript
import { Type, Static } from '@sinclair/typebox';

export const CreateTransactionInput = Type.Object({
  account_id: Type.String({
    description: 'Account UUID from list_accounts.',
  }),
  amount: Type.Number({
    description:
      'Transaction amount. Negative for expense (e.g. -12.50), positive for income.',
  }),
  date: Type.String({
    description: 'ISO 8601 date (e.g. "2026-03-21")',
    pattern: '^\\d{4}-\\d{2}-\\d{2}$',
  }),
  payee_id: Type.Optional(
    Type.String({
      description:
        'Payee UUID from list_payees. Required for regular transactions. Mutually exclusive with transfer_to_account_id.',
    })
  ),
  transfer_to_account_id: Type.Optional(
    Type.String({
      description:
        'Account UUID from list_accounts to transfer to. Use instead of payee_id for payments between accounts. Mutually exclusive with payee_id.',
    })
  ),
  notes: Type.Optional(
    Type.String({ description: 'Optional memo or note for the transaction.' })
  ),
  category_id: Type.Optional(
    Type.String({
      description:
        'Optional category UUID from list_categories. Not applicable for transfers.',
    })
  ),
});

export type CreateTransactionInput = Static<typeof CreateTransactionInput>;
```

- [ ] Update `src/tools/create-transaction/schema.ts`

### Step 3.4: Update the handler

Replace the `handleCreateTransaction` function body in `src/tools/create-transaction/index.ts`:

```typescript
export async function handleCreateTransaction(
  args: unknown
): Promise<CallToolResult> {
  try {
    const input = Value.Decode(CreateTransactionInput, args);

    const hasPayee = input.payee_id !== undefined;
    const hasTransfer = input.transfer_to_account_id !== undefined;

    if (hasPayee && hasTransfer) {
      return {
        content: [{ type: 'text', text: JSON.stringify({ error: 'Provide either payee_id or transfer_to_account_id, not both' }) }],
        isError: true,
      };
    }

    if (!hasPayee && !hasTransfer) {
      return {
        content: [{ type: 'text', text: JSON.stringify({ error: 'Exactly one of payee_id or transfer_to_account_id must be provided' }) }],
        isError: true,
      };
    }

    const amount = toAmountCents(input.amount);

    const txInput = hasTransfer
      ? {
          date: input.date,
          amount,
          transferToAccountId: input.transfer_to_account_id,
          notes: input.notes,
        }
      : {
          date: input.date,
          amount,
          payee: input.payee_id,
          notes: input.notes,
          category: input.category_id,
        };

    const result = await addTransaction(input.account_id, txInput);

    const response: { success: true; warnings?: string[] } = { success: true };
    if (result.warnings) {
      response.warnings = result.warnings;
    }

    return {
      content: [{ type: 'text', text: JSON.stringify(response) }],
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    return {
      content: [{ type: 'text', text: JSON.stringify({ error: message }) }],
      isError: true,
    };
  }
}
```

- [ ] Update `src/tools/create-transaction/index.ts`

### Step 3.5: Run tests

```bash
npm test -- --reporter=verbose src/__tests__/create-transaction.test.ts
```

Expected: all tests PASS, including the existing ones (which still pass `payee_id`). The existing tests all supply `payee_id` without `transfer_to_account_id`, so they route through the regular path unchanged.

- [ ] Confirm all `create-transaction.test.ts` tests pass

### Step 3.6: Run full test suite and build

```bash
npm test && npm run build
```

Expected: all tests pass, no TypeScript errors.

- [ ] Confirm all tests pass and build succeeds

### Step 3.7: Commit

```bash
git add src/tools/create-transaction/schema.ts src/tools/create-transaction/index.ts src/__tests__/create-transaction.test.ts
git commit -m "feat: add transfer support to create_transaction"
```

- [ ] Commit
