import { Value } from '@sinclair/typebox/value';
import { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { getSpendingSummary } from '../../core/budget.js';
import { GetSpendingSummaryInput } from './schema.js';

export const getSpendingSummaryToolDefinition = {
  name: 'get_spending_summary',
  description:
    'Summarize spending from Actual Budget grouped by category, category group, payee, or month. Returns aggregated totals instead of individual transactions. Use for spending analysis, budget reviews, and trend tracking.',
  inputSchema: GetSpendingSummaryInput,
};

export async function handleGetSpendingSummary(
  args: unknown
): Promise<CallToolResult> {
  try {
    const input = Value.Decode(GetSpendingSummaryInput, args);

    const result = await getSpendingSummary({
      startDate: input.start_date,
      endDate: input.end_date,
      groupBy: input.group_by,
      accountId: input.account_id,
      categoryId: input.category_id,
      payeeId: input.payee_id,
      includeIncome: input.include_income,
      includeTransfers: input.include_transfers,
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
