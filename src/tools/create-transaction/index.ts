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

    const hasPayee = input.payee_id !== undefined;
    const hasTransfer = input.transfer_to_account_id !== undefined;

    if (hasPayee && hasTransfer) {
      return {
        content: [{ type: 'text', text: JSON.stringify({ error: 'Provide either payee_id or transfer_to_account_id, not both' }) }],
        isError: true,
      };
    }

    if (!hasPayee && !hasTransfer) {
      return {
        content: [{ type: 'text', text: JSON.stringify({ error: 'Exactly one of payee_id or transfer_to_account_id must be provided' }) }],
        isError: true,
      };
    }

    const amount = toAmountCents(input.amount);

    const txInput = hasTransfer
      ? {
          date: input.date,
          amount,
          transferToAccountId: input.transfer_to_account_id,
          notes: input.notes,
        }
      : {
          date: input.date,
          amount,
          payee: input.payee_id,
          notes: input.notes,
          category: input.category_id,
        };

    const result = await addTransaction(input.account_id, txInput);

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
