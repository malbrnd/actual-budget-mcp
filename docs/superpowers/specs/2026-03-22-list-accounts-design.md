# List Accounts Tool + Account ID Migration

## Summary

Add a `list_accounts` MCP tool that returns all open Actual Budget accounts with their IDs, names, and type. Update `create_transaction` to accept an `account_id` (UUID) instead of an account name string.

## Motivation

Claude currently has to guess account names when creating transactions. If the name doesn't match exactly, the call fails. A `list_accounts` tool lets Claude discover available accounts and use their IDs directly — consistent with how `list_payees` + `payee_id` already works.

## Design

### New tool: `list_accounts`

- **Location:** `src/tools/list-accounts/index.ts` + `schema.ts`
- **Input:** None
- **Output:**
```json
{
  "accounts": [
    { "id": "uuid-here", "name": "Checking", "type": "budget" },
    { "id": "uuid-here", "name": "Investment", "type": "tracking" }
  ]
}
```
- **Behavior:**
  - Calls `api.getAccounts()` from `@actual-app/api`
  - Filters out closed accounts (`closed ?? false`; field is optional in the API type, treat `undefined` as open)
  - Maps `offbudget` to `"tracking"` (off-budget) or `"budget"` (on-budget); field is optional, treat `undefined` as on-budget
- **Tool description:** `"List all open accounts in Actual Budget. Use to find account IDs for create_transaction."`

### New function in `budget.ts`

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

### Update `create_transaction`

- **Schema change:** Rename `account` (string name) to `account_id` (UUID string)
  - New description: `"Account UUID from list_accounts."`
- **Handler change:** Remove `resolveAccountId()` call; pass `account_id` directly to `addTransaction`

### Remove dead code

- Delete `resolveAccountId()` from `budget.ts` — no longer needed after the account ID migration

### Wire up in `index.ts`

- Import `listAccountsToolDefinition` and `handleListAccounts` from `src/tools/list-accounts/index.js`
- Add to `ListToolsRequestSchema` handler array
- Add `list_accounts` case to `CallToolRequestSchema` handler

## Files changed

| File | Change |
|------|--------|
| `src/tools/list-accounts/schema.ts` | New — empty input schema |
| `src/tools/list-accounts/index.ts` | New — tool definition + handler |
| `src/core/budget.ts` | Add `getAccounts()`, remove `resolveAccountId()` |
| `src/tools/create-transaction/schema.ts` | Rename `account` → `account_id` |
| `src/tools/create-transaction/index.ts` | Use `account_id` directly, remove `resolveAccountId` import |
| `src/index.ts` | Register `list_accounts` tool |

## Conventions

- Use meaningful variable names in callbacks (e.g., `account`, not `a`)
- Follow existing tool patterns: TypeBox schema, `Value.Decode` validation, JSON response with error handling
