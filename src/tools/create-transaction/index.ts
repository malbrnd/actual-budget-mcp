import { Value } from '@sinclair/typebox/value';
import { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import {
  toAmountCents,
  addTransaction,
} from '../../core/budget.js';
import { CreateTransactionInput } from './schema.js';

export const createTransactionToolDefinition = {
  name: 'create_transaction',
  description:
    'Create a new transaction in Actual Budget. Use negative amounts for expenses, positive for income.',
  inputSchema: CreateTransactionInput,
};

export async function handleCreateTransaction(
  args: unknown
): Promise<CallToolResult> {
  try {
    const input = Value.Decode(CreateTransactionInput, args);

    const amount = toAmountCents(input.amount);

    const result = await addTransaction(input.account_id, {
      date: input.date,
      amount,
      payee: input.payee_id,
      notes: input.notes,
      category: input.category_id,
    });

    const response: { success: true; warnings?: string[] } = { success: true };
    if (result.warnings) {
      response.warnings = result.warnings;
    }

    return {
      content: [{ type: 'text', text: JSON.stringify(response) }],
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    return {
      content: [{ type: 'text', text: JSON.stringify({ error: message }) }],
      isError: true,
    };
  }
}
