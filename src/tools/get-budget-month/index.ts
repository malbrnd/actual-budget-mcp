import { Value } from '@sinclair/typebox/value';
import { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { getBudgetMonthData } from '../../core/budget.js';
import { GetBudgetMonthInput } from './schema.js';

export const getBudgetMonthToolDefinition = {
  name: 'get_budget_month',
  description:
    'Get budget amounts (budgeted, spent, remaining) per category for a month, grouped by category group. Defaults to the current month. Optionally filter by a specific category or category group.',
  inputSchema: GetBudgetMonthInput,
};

export async function handleGetBudgetMonth(args: unknown): Promise<CallToolResult> {
  try {
    const input = Value.Decode(GetBudgetMonthInput, args);

    const month = input.month ?? new Date().toISOString().substring(0, 7);

    const result = await getBudgetMonthData({
      month,
      categoryId: input.category_id,
      categoryGroupId: input.category_group_id,
    });

    return {
      content: [{ type: 'text', text: JSON.stringify(result) }],
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    return {
      content: [{ type: 'text', text: JSON.stringify({ error: message }) }],
      isError: true,
    };
  }
}
