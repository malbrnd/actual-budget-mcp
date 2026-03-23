import { Type, Static } from '@sinclair/typebox';

export const GetBudgetMonthInput = Type.Object({
  month: Type.Optional(
    Type.String({
      description: 'Budget month in YYYY-MM format. Defaults to the current month.',
      pattern: '^\\d{4}-\\d{2}$',
    })
  ),
  category_id: Type.Optional(
    Type.String({
      description: 'Filter to a single category. UUID from list_categories. Takes precedence over category_group_id.',
    })
  ),
  category_group_id: Type.Optional(
    Type.String({
      description: 'Filter to all categories within a category group. UUID from list_categories.',
    })
  ),
});

export type GetBudgetMonthInput = Static<typeof GetBudgetMonthInput>;
