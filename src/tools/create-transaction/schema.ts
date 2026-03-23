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
