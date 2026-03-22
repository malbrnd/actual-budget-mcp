import { Type, Static } from '@sinclair/typebox';

export const DEFAULT_LIMIT = 500;

export const GetTransactionsInput = Type.Object({
  start_date: Type.String({
    description: 'Start of date range (YYYY-MM-DD).',
    pattern: '^\\d{4}-\\d{2}-\\d{2}$',
  }),
  end_date: Type.String({
    description: 'End of date range (YYYY-MM-DD).',
    pattern: '^\\d{4}-\\d{2}-\\d{2}$',
  }),
  account_id: Type.Optional(
    Type.String({ description: 'Filter to a specific account. UUID from list_accounts.' })
  ),
  category_id: Type.Optional(
    Type.String({ description: 'Filter to a specific category. UUID from list_categories.' })
  ),
  payee_id: Type.Optional(
    Type.String({ description: 'Filter to a specific payee. UUID from list_payees.' })
  ),
  limit: Type.Optional(
    Type.Number({ description: `Maximum number of results. Default: ${DEFAULT_LIMIT}.`, default: DEFAULT_LIMIT })
  ),
});

export type GetTransactionsInput = Static<typeof GetTransactionsInput>;
