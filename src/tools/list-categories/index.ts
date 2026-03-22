import { Value } from '@sinclair/typebox/value';
import { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { getCategories } from '../../core/budget.js';
import { ListCategoriesInput } from './schema.js';

export const listCategoriesToolDefinition = {
  name: 'list_categories',
  description:
    'List all category groups and their categories in Actual Budget. Use to find category IDs for create_transaction. Returns nested groups, each containing their categories.',
  inputSchema: ListCategoriesInput,
};

export async function handleListCategories(
  args: unknown
): Promise<CallToolResult> {
  try {
    Value.Decode(ListCategoriesInput, args);

    const categoryGroups = await getCategories();

    return {
      content: [{ type: 'text', text: JSON.stringify({ category_groups: categoryGroups }) }],
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    return {
      content: [{ type: 'text', text: JSON.stringify({ error: message }) }],
      isError: true,
    };
  }
}
