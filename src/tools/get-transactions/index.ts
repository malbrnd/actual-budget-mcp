import { Value } from '@sinclair/typebox/value';
import { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { getTransactions } from '../../core/budget.js';
import { GetTransactionsInput } from './schema.js';

export const getTransactionsToolDefinition = {
  name: 'get_transactions',
  description:
    'Get transactions from Actual Budget with optional filters. Returns transactions with resolved payee, category, and account names. Use for spending analysis, budgeting review, and transaction lookup.',
  inputSchema: GetTransactionsInput,
};

export async function handleGetTransactions(
  args: unknown
): Promise<CallToolResult> {
  try {
    const input = Value.Decode(GetTransactionsInput, args);

    const transactions = await getTransactions({
      startDate: input.start_date,
      endDate: input.end_date,
      accountId: input.account_id,
      categoryId: input.category_id,
      payeeId: input.payee_id,
      limit: input.limit,
    });

    return {
      content: [{ type: 'text', text: JSON.stringify({ transactions }) }],
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    return {
      content: [{ type: 'text', text: JSON.stringify({ error: message }) }],
      isError: true,
    };
  }
}
