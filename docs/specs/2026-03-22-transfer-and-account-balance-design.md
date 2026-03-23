# Design: Transfer Support + Account Balance

**Date:** 2026-03-22

## Overview

Extend the `create_transaction` MCP tool to support account-to-account transfers (payments), and add a `balance` field to `list_accounts`.

## Scope

1. `create_transaction` — add transfer support via `transfer_to_account_id`
2. `list_accounts` — add `balance` field per account
3. `budget.ts` — add `getTransferPayee` helper and `runTransfers` support in `addTransaction`

---

## 1. Schema Changes (`src/tools/create-transaction/schema.ts`)

- `payee_id` changes from required to optional (`Type.Optional(Type.String(...))`)
- Add new optional field `transfer_to_account_id`: account UUID of the destination account
- Both fields carry description text clarifying they are mutually exclusive
- Runtime validation (not schema-level) enforces that exactly one is provided; see Error Handling section for specific messages

## 2. Handler Changes (`src/tools/create-transaction/index.ts`)

Two paths based on which field is present:

**Regular transaction** (`payee_id` provided):
- Existing behavior unchanged

**Transfer** (`transfer_to_account_id` provided):
- Call `addTransaction` with `transferToAccountId` instead of `payee`
- No "created without a category" warning (transfers don't have categories)

## 3. Core Changes (`src/core/budget.ts`)

### New helper: `getTransferPayee(accountId)` (unexported, internal to `budget.ts`)

```typescript
async function getTransferPayee(accountId: string): Promise<string>
```

- Calls `api.getPayees()` and finds the payee where `payee.transfer_acct === accountId`
- Throws `Error("No transfer payee found for account: <id>")` if not found
- Returns the payee's `id`

### Updated: `addTransaction`

- Add optional `transferToAccountId?: string` to the transaction parameter
- When present: resolve transfer payee via `getTransferPayee`, set it as `payee`, call `api.addTransactions` with `{ runTransfers: true }`
- When absent: existing path unchanged (no `runTransfers`)

### Updated: `getAccounts`

- After fetching accounts, call `api.getAccountBalance(account.id)` for each in parallel via `Promise.all`
- Convert result from cents to dollars (divide by 100)
- Add `balance: number` to the returned account shape (dollars, same unit as transaction amounts)
- Update the TypeScript return type annotation on `getAccounts` to include `balance: number`

## 4. `list_accounts` Tool (`src/tools/list-accounts/index.ts`)

No logic changes needed — the handler passes through whatever `getAccounts()` returns. The new `balance` field will appear automatically once `getAccounts()` is updated.

---

## Data Flow: Transfer

```
create_transaction({ account_id, amount, date, transfer_to_account_id })
  → validate: exactly one of payee_id / transfer_to_account_id
  → addTransaction({ ..., transferToAccountId })
    → getTransferPayee(transferToAccountId)
      → api.getPayees() → find payee where transfer_acct === transferToAccountId
    → api.addTransactions(accountId, [{ ..., payee: transferPayeeId }], { runTransfers: true })
    → api.sync()
```

## Error Handling

| Scenario | Error |
|---|---|
| Neither `payee_id` nor `transfer_to_account_id` provided | `"Exactly one of payee_id or transfer_to_account_id must be provided"` |
| Both provided | `"Provide either payee_id or transfer_to_account_id, not both"` |
| `transfer_to_account_id` has no matching transfer payee | `"No transfer payee found for account: <id>"` |
| Invalid `transfer_to_account_id` (account doesn't exist) | Covered by the above — no transfer payee will be found |

## Testing

- Unit test: `getTransferPayee` returns correct payee ID, throws on missing account
- Unit test: `addTransaction` with `transferToAccountId` calls `api.addTransactions` with `runTransfers: true`
- Unit test: handler returns error when both `payee_id` and `transfer_to_account_id` are provided
- Unit test: handler returns error when neither is provided
- Unit test: `getAccounts` includes `balance` field
