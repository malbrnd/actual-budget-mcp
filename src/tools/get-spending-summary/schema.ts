import { Type, Static } from '@sinclair/typebox';

export const GetSpendingSummaryInput = Type.Object({
  start_date: Type.String({
    description: 'Start of date range (YYYY-MM-DD).',
    pattern: '^\\d{4}-\\d{2}-\\d{2}$',
  }),
  end_date: Type.String({
    description: 'End of date range (YYYY-MM-DD).',
    pattern: '^\\d{4}-\\d{2}-\\d{2}$',
  }),
  group_by: Type.Union(
    [
      Type.Literal('category'),
      Type.Literal('category_group'),
      Type.Literal('payee'),
      Type.Literal('month'),
    ],
    { description: 'How to group the spending summary.' }
  ),
  account_id: Type.Optional(
    Type.String({ description: 'Filter to a specific account. UUID from list_accounts.' })
  ),
  category_id: Type.Optional(
    Type.String({ description: 'Filter to a specific category. UUID from list_categories.' })
  ),
  payee_id: Type.Optional(
    Type.String({ description: 'Filter to a specific payee. UUID from list_payees.' })
  ),
  include_income: Type.Optional(
    Type.Boolean({ description: 'Include income transactions. Default: false.', default: false })
  ),
  include_transfers: Type.Optional(
    Type.Boolean({ description: 'Include transfer transactions between accounts. Default: false.', default: false })
  ),
});

export type GetSpendingSummaryInput = Static<typeof GetSpendingSummaryInput>;
