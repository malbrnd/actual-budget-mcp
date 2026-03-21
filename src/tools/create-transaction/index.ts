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
): Promise<{ content: Array<{ type: string; text: string }>; isError?: boolean }> {
  try {
    if (!args || typeof args !== 'object') {
      throw new Error('Invalid arguments: expected an object');
    }

    const input = args as CreateTransactionInput;

    if (!input.account || !input.payee || !input.date || input.amount === undefined) {
      throw new Error('Missing required fields: account, amount, date, payee');
    }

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
