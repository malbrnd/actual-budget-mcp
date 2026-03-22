import { Value } from '@sinclair/typebox/value';
import { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { getPayees } from '../../core/budget.js';
import { ListPayeesInput } from './schema.js';

export const listPayeesToolDefinition = {
  name: 'list_payees',
  description: 'List available payees in Actual Budget. Use to find payee IDs for create_transaction.',
  inputSchema: ListPayeesInput,
};

export async function handleListPayees(
  args: unknown
): Promise<CallToolResult> {
  try {
    const input = Value.Decode(ListPayeesInput, args);

    let payees = await getPayees();

    if (input.q) {
      const query = input.q.toLowerCase();
      payees = payees.filter((p) => p.name.toLowerCase().includes(query));
    }

    return {
      content: [{ type: 'text', text: JSON.stringify({ payees }) }],
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    return {
      content: [{ type: 'text', text: JSON.stringify({ error: message }) }],
      isError: true,
    };
  }
}
