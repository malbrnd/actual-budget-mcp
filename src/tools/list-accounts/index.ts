import { Value } from '@sinclair/typebox/value';
import { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { getAccounts } from '../../core/budget.js';
import { ListAccountsInput } from './schema.js';

export const listAccountsToolDefinition = {
  name: 'list_accounts',
  description: 'List all open accounts in Actual Budget with their current balances. Use to find account IDs for create_transaction.',
  inputSchema: ListAccountsInput,
};

export async function handleListAccounts(
  args: unknown
): Promise<CallToolResult> {
  try {
    Value.Decode(ListAccountsInput, args);

    const accounts = await getAccounts();

    return {
      content: [{ type: 'text', text: JSON.stringify({ accounts }) }],
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    return {
      content: [{ type: 'text', text: JSON.stringify({ error: message }) }],
      isError: true,
    };
  }
}
