import { Value } from '@sinclair/typebox/value';
import { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import {
  resolveAccountId,
  resolvePayeeId,
  toAmountCents,
  addTransaction,
} from '../../core/budget.js';
import { CreateTransactionInput } from './schema.js';

// TypeBox schema is a plain JSON Schema object at runtime; cast satisfies the MCP SDK type
export const createTransactionToolDefinition = {
  name: 'create_transaction',
  description:
    'Create a new transaction in Actual Budget. Use negative amounts for expenses, positive for income.',
  inputSchema: CreateTransactionInput as unknown as Record<string, unknown>,
};

export async function handleCreateTransaction(
  args: unknown
): Promise<CallToolResult> {
  try {
    const input = Value.Decode(CreateTransactionInput, args);

    const accountId = await resolveAccountId(input.account);
    const payeeId = await resolvePayeeId(input.payee);
    const amount = toAmountCents(input.amount);

    await addTransaction(accountId, {
      date: input.date,
      amount,
      payeeId,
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
