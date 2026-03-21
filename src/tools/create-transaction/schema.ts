import { Type, Static } from '@sinclair/typebox';

export const CreateTransactionInput = Type.Object({
  account: Type.String({
    description: 'Account name (e.g. "Checking")',
  }),
  amount: Type.Number({
    description:
      'Transaction amount. Negative for expense (e.g. -12.50), positive for income.',
  }),
  date: Type.String({
    description: 'ISO 8601 date (e.g. "2026-03-21")',
    pattern: '^\\d{4}-\\d{2}-\\d{2}$',
  }),
  payee: Type.String({
    description: 'Payee name. Created automatically if it does not exist.',
  }),
  notes: Type.Optional(
    Type.String({ description: 'Optional memo or note for the transaction.' })
  ),
});

export type CreateTransactionInput = Static<typeof CreateTransactionInput>;
