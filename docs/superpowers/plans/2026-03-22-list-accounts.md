# List Accounts Tool + Account ID Migration

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a `list_accounts` MCP tool and migrate `create_transaction` to use account IDs instead of names.

**Architecture:** New `list_accounts` tool follows the same pattern as `list_payees` — TypeBox schema, `Value.Decode` validation, JSON response. A new `getAccounts()` function in `budget.ts` wraps the API call with filtering and type mapping. `create_transaction` switches from name-based to ID-based account lookup.

**Tech Stack:** TypeScript, `@actual-app/api`, `@modelcontextprotocol/sdk`, `@sinclair/typebox`, `vitest`

**Spec:** `docs/superpowers/specs/2026-03-22-list-accounts-design.md`

---

### Task 1: Add `getAccounts()` to `budget.ts`

**Files:**
- Modify: `src/core/budget.ts`
- Test: `src/__tests__/budget.test.ts`

- [ ] **Step 1: Write the failing test for `getAccounts`**

Add to `src/__tests__/budget.test.ts`. The existing file already mocks `@actual-app/api` and imports from `budget.js`. Add a new `describe` block and import `getAccounts`:

Update the import at line 11-13 to include `getAccounts`:

```ts
import {
  toAmountCents,
  resolveAccountId,
  getAccounts,
} from '../core/budget.js';
```

Then add:

```ts
describe('getAccounts', () => {
  it('returns open accounts with mapped type', async () => {
    vi.mocked(api.getAccounts).mockResolvedValue([
      { id: 'acc-1', name: 'Checking', offbudget: false, closed: false },
      { id: 'acc-2', name: 'Investment', offbudget: true, closed: false },
      { id: 'acc-3', name: 'Old Account', offbudget: false, closed: true },
    ]);

    const accounts = await getAccounts();

    expect(accounts).toEqual([
      { id: 'acc-1', name: 'Checking', type: 'budget' },
      { id: 'acc-2', name: 'Investment', type: 'tracking' },
    ]);
  });

  it('treats undefined offbudget as budget', async () => {
    vi.mocked(api.getAccounts).mockResolvedValue([
      { id: 'acc-1', name: 'Checking' },
    ]);

    const accounts = await getAccounts();

    expect(accounts).toEqual([
      { id: 'acc-1', name: 'Checking', type: 'budget' },
    ]);
  });

  it('treats undefined closed as open', async () => {
    vi.mocked(api.getAccounts).mockResolvedValue([
      { id: 'acc-1', name: 'Savings' },
    ]);

    const accounts = await getAccounts();

    expect(accounts).toHaveLength(1);
  });

  it('returns empty array when all accounts are closed', async () => {
    vi.mocked(api.getAccounts).mockResolvedValue([
      { id: 'acc-1', name: 'Old', offbudget: false, closed: true },
      { id: 'acc-2', name: 'Older', offbudget: true, closed: true },
    ]);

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

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- src/__tests__/budget.test.ts`
Expected: FAIL — `getAccounts` is not exported from `budget.js`

- [ ] **Step 3: Implement `getAccounts` in `budget.ts`**

Add to `src/core/budget.ts`:

```ts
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
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- src/__tests__/budget.test.ts`
Expected: All tests PASS

- [ ] **Step 5: Commit**

```bash
git add src/core/budget.ts src/__tests__/budget.test.ts
git commit -m "feat: add getAccounts to budget core"
```

---

### Task 2: Create `list_accounts` tool

**Files:**
- Create: `src/tools/list-accounts/schema.ts`
- Create: `src/tools/list-accounts/index.ts`
- Test: `src/__tests__/list-accounts.test.ts`

- [ ] **Step 1: Write the failing test**

Create `src/__tests__/list-accounts.test.ts`:

```ts
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../core/budget.js', () => ({
  getAccounts: vi.fn(),
}));

import * as budget from '../core/budget.js';
import { handleListAccounts } from '../tools/list-accounts/index.js';

beforeEach(() => {
  vi.clearAllMocks();
});

describe('handleListAccounts', () => {
  it('returns all open accounts', async () => {
    vi.mocked(budget.getAccounts).mockResolvedValue([
      { id: 'acc-1', name: 'Checking', type: 'budget' },
      { id: 'acc-2', name: 'Investment', type: 'tracking' },
    ]);

    const result = await handleListAccounts({});

    expect(result.content[0]).toEqual({
      type: 'text',
      text: JSON.stringify({
        accounts: [
          { id: 'acc-1', name: 'Checking', type: 'budget' },
          { id: 'acc-2', name: 'Investment', type: 'tracking' },
        ],
      }),
    });
  });

  it('returns empty array when no accounts exist', async () => {
    vi.mocked(budget.getAccounts).mockResolvedValue([]);

    const result = await handleListAccounts({});

    expect(result.content[0]).toEqual({
      type: 'text',
      text: JSON.stringify({ accounts: [] }),
    });
  });

  it('returns structured error on unexpected failure', async () => {
    vi.mocked(budget.getAccounts).mockRejectedValue(
      new Error('Connection refused')
    );

    const result = await handleListAccounts({});

    expect(result.isError).toBe(true);
    expect(
      JSON.parse((result.content[0] as { type: 'text'; text: string }).text).error
    ).toBe('Connection refused');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- src/__tests__/list-accounts.test.ts`
Expected: FAIL — module not found

- [ ] **Step 3: Create the schema**

Create `src/tools/list-accounts/schema.ts`:

```ts
import { Type, Static } from '@sinclair/typebox';

export const ListAccountsInput = Type.Object({});

export type ListAccountsInput = Static<typeof ListAccountsInput>;
```

- [ ] **Step 4: Create the handler**

Create `src/tools/list-accounts/index.ts`:

```ts
import { Value } from '@sinclair/typebox/value';
import { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { getAccounts } from '../../core/budget.js';
import { ListAccountsInput } from './schema.js';

export const listAccountsToolDefinition = {
  name: 'list_accounts',
  description: 'List all open accounts in Actual Budget. Use to find account IDs for create_transaction.',
  inputSchema: ListAccountsInput,
};

export async function handleListAccounts(
  args: unknown
): Promise<CallToolResult> {
  try {
    Value.Decode(ListAccountsInput, args);

    const accounts = await getAccounts();

    return {
      content: [{ type: 'text', text: JSON.stringify({ accounts }) }],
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

- [ ] **Step 5: Run test to verify it passes**

Run: `npm test -- src/__tests__/list-accounts.test.ts`
Expected: All tests PASS

- [ ] **Step 6: Commit**

```bash
git add src/tools/list-accounts/schema.ts src/tools/list-accounts/index.ts src/__tests__/list-accounts.test.ts
git commit -m "feat: add list_accounts MCP tool"
```

---

### Task 3: Migrate `create_transaction` to use `account_id`

**Files:**
- Modify: `src/tools/create-transaction/schema.ts`
- Modify: `src/tools/create-transaction/index.ts`
- Modify: `src/__tests__/create-transaction.test.ts`

- [ ] **Step 1: Update the test to use `account_id`**

In `src/__tests__/create-transaction.test.ts`:

Update the mock at line 3-7 — remove `resolveAccountId`:

```ts
vi.mock('../core/budget.js', () => ({
  toAmountCents: vi.fn((n: number) => Math.round(n * 100)),
  addTransaction: vi.fn(),
}));
```

Update **every** test that passes `account: 'Checking'` to pass `account_id: 'acc-1'` instead. Remove all `resolveAccountId` mock setup and assertions. Remove the test for "returns structured error when account is not found" (that error path no longer exists — invalid IDs will be caught by `addTransaction`).

Full replacement test file:

```ts
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../core/budget.js', () => ({
  toAmountCents: vi.fn((n: number) => Math.round(n * 100)),
  addTransaction: vi.fn(),
}));

import * as budget from '../core/budget.js';
import { handleCreateTransaction } from '../tools/create-transaction/index.js';

beforeEach(() => {
  vi.clearAllMocks();
});

describe('handleCreateTransaction', () => {
  it('creates a transaction with valid inputs', async () => {
    vi.mocked(budget.addTransaction).mockResolvedValue(undefined);

    const result = await handleCreateTransaction({
      account_id: 'acc-1',
      amount: -42.5,
      date: '2026-03-21',
      payee_id: 'pay-1',
    });

    expect(budget.toAmountCents).toHaveBeenCalledWith(-42.5);
    expect(budget.addTransaction).toHaveBeenCalledWith('acc-1', {
      date: '2026-03-21',
      amount: -4250,
      payee: 'pay-1',
    });
    expect(result).toEqual({ content: [{ type: 'text', text: '{"success":true}' }] });
  });

  it('passes notes when provided', async () => {
    vi.mocked(budget.addTransaction).mockResolvedValue(undefined);

    await handleCreateTransaction({
      account_id: 'acc-1',
      amount: -10,
      date: '2026-03-21',
      payee_id: 'pay-1',
      notes: 'Team lunch',
    });

    expect(budget.addTransaction).toHaveBeenCalledWith('acc-1', {
      date: '2026-03-21',
      amount: -1000,
      payee: 'pay-1',
      notes: 'Team lunch',
    });
  });

  it('returns structured error when payee ID is invalid', async () => {
    vi.mocked(budget.addTransaction).mockRejectedValue(
      new Error('Payee not found: "bad-id"')
    );

    const result = await handleCreateTransaction({
      account_id: 'acc-1',
      amount: -10,
      date: '2026-03-21',
      payee_id: 'bad-id',
    });

    expect(result.isError).toBe(true);
    const content = result.content[0] as { type: 'text'; text: string };
    expect(JSON.parse(content.text).error).toContain('Payee not found');
  });

  it('returns structured error on unexpected failure', async () => {
    vi.mocked(budget.addTransaction).mockRejectedValue(
      new Error('Connection refused')
    );

    const result = await handleCreateTransaction({
      account_id: 'acc-1',
      amount: -10,
      date: '2026-03-21',
      payee_id: 'pay-1',
    });

    expect(result.isError).toBe(true);
  });

  it('returns structured error when args are null or missing', async () => {
    const result = await handleCreateTransaction(null);
    expect(result.isError).toBe(true);
  });

  it('returns structured error when required fields are missing', async () => {
    const result = await handleCreateTransaction({});
    expect(result.isError).toBe(true);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- src/__tests__/create-transaction.test.ts`
Expected: FAIL — schema still expects `account`, handler still calls `resolveAccountId`

- [ ] **Step 3: Update the schema**

In `src/tools/create-transaction/schema.ts`, replace `account` with `account_id`:

```ts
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
  payee_id: Type.String({
    description:
      'Required. Payee UUID from list_payees. If the payee doesn\'t exist, the user must create it in Actual Budget first.',
  }),
  notes: Type.Optional(
    Type.String({ description: 'Optional memo or note for the transaction.' })
  ),
});

export type CreateTransactionInput = Static<typeof CreateTransactionInput>;
```

- [ ] **Step 4: Update the handler**

Replace `src/tools/create-transaction/index.ts`:

```ts
import { Value } from '@sinclair/typebox/value';
import { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import {
  toAmountCents,
  addTransaction,
} from '../../core/budget.js';
import { CreateTransactionInput } from './schema.js';

export const createTransactionToolDefinition = {
  name: 'create_transaction',
  description:
    'Create a new transaction in Actual Budget. Use negative amounts for expenses, positive for income.',
  inputSchema: CreateTransactionInput,
};

export async function handleCreateTransaction(
  args: unknown
): Promise<CallToolResult> {
  try {
    const input = Value.Decode(CreateTransactionInput, args);

    const amount = toAmountCents(input.amount);

    await addTransaction(input.account_id, {
      date: input.date,
      amount,
      payee: input.payee_id,
      notes: input.notes,
    });

    return {
      content: [{ type: 'text', text: JSON.stringify({ success: true }) }],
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

- [ ] **Step 5: Run test to verify it passes**

Run: `npm test -- src/__tests__/create-transaction.test.ts`
Expected: All tests PASS

- [ ] **Step 6: Commit**

```bash
git add src/tools/create-transaction/schema.ts src/tools/create-transaction/index.ts src/__tests__/create-transaction.test.ts
git commit -m "refactor: migrate create_transaction to use account_id"
```

---

### Task 4: Remove `resolveAccountId` and wire up `list_accounts`

**Files:**
- Modify: `src/core/budget.ts` — remove `resolveAccountId`
- Modify: `src/__tests__/budget.test.ts` — remove `resolveAccountId` tests and import
- Modify: `src/index.ts` — register `list_accounts`

- [ ] **Step 1: Remove `resolveAccountId` tests from `budget.test.ts`**

In `src/__tests__/budget.test.ts`:

Remove the `resolveAccountId` import (keep `toAmountCents` and `getAccounts`):

```ts
import {
  toAmountCents,
  getAccounts,
} from '../core/budget.js';
```

Delete the entire `describe('resolveAccountId', ...)` block.

- [ ] **Step 2: Remove `resolveAccountId` from `budget.ts`**

In `src/core/budget.ts`, delete the `resolveAccountId` function.

- [ ] **Step 3: Run tests to verify nothing broke**

Run: `npm test`
Expected: All tests PASS

- [ ] **Step 4: Wire up `list_accounts` in `index.ts`**

In `src/index.ts`, add the import:

```ts
import {
  listAccountsToolDefinition,
  handleListAccounts,
} from './tools/list-accounts/index.js';
```

Add to the tools array in the `ListToolsRequestSchema` handler:

```ts
tools: [createTransactionToolDefinition, listPayeesToolDefinition, listAccountsToolDefinition],
```

Add the handler case in the `CallToolRequestSchema` handler, before the `throw`:

```ts
if (request.params.name === 'list_accounts') {
  return await handleListAccounts(request.params.arguments);
}
```

- [ ] **Step 5: Run all tests and build**

Run: `npm test && npm run build`
Expected: All tests PASS, build succeeds with no errors

- [ ] **Step 6: Commit**

```bash
git add src/core/budget.ts src/__tests__/budget.test.ts src/index.ts
git commit -m "feat: wire up list_accounts tool, remove resolveAccountId"
```
