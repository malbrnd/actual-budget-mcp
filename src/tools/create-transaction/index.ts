import { Value } from '@sinclair/typebox/value';
import { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import {
  resolveAccountId,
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

    const accountId = await resolveAccountId(input.account);
    const amount = toAmountCents(input.amount);

    await addTransaction(accountId, {
      date: input.date,
      amount,
      payee: input.payee_id,
      notes: input.notes,
    });

    return {
      content: [{ type: 'text', text: JSON.stringify({ success: true }) }],
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    return {
      content: [{ type: 'text', text: JSON.stringify({ error: message }) }],
      isError: true,
    };
  }
}
