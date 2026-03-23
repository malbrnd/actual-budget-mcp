import 'dotenv/config';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import { initActual, shutdownActual } from './core/actual.js';
import {
  createTransactionToolDefinition,
  handleCreateTransaction,
} from './tools/create-transaction/index.js';
import {
  listPayeesToolDefinition,
  handleListPayees,
} from './tools/list-payees/index.js';
import {
  listAccountsToolDefinition,
  handleListAccounts,
} from './tools/list-accounts/index.js';
import {
  listCategoriesToolDefinition,
  handleListCategories,
} from './tools/list-categories/index.js';
import {
  getTransactionsToolDefinition,
  handleGetTransactions,
} from './tools/get-transactions/index.js';
import {
  getSpendingSummaryToolDefinition,
  handleGetSpendingSummary,
} from './tools/get-spending-summary/index.js';
import {
  getBudgetMonthToolDefinition,
  handleGetBudgetMonth,
} from './tools/get-budget-month/index.js';

const { ACTUAL_SERVER_URL, ACTUAL_PASSWORD, ACTUAL_SYNC_ID } = process.env;

if (!ACTUAL_SERVER_URL || !ACTUAL_PASSWORD || !ACTUAL_SYNC_ID) {
  console.error(
    'Missing required environment variables: ACTUAL_SERVER_URL, ACTUAL_PASSWORD, ACTUAL_SYNC_ID'
  );
  process.exit(1);
}

const server = new Server(
  { name: 'actual-budget-mcp', version: '0.1.0' },
  { capabilities: { tools: {} } }
);

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    createTransactionToolDefinition,
    listPayeesToolDefinition,
    listAccountsToolDefinition,
    listCategoriesToolDefinition,
    getTransactionsToolDefinition,
    getSpendingSummaryToolDefinition,
    getBudgetMonthToolDefinition,
  ],
}));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  if (request.params.name === 'create_transaction') {
    return await handleCreateTransaction(request.params.arguments);
  }
  if (request.params.name === 'list_payees') {
    return await handleListPayees(request.params.arguments);
  }
  if (request.params.name === 'list_accounts') {
    return await handleListAccounts(request.params.arguments);
  }
  if (request.params.name === 'list_categories') {
    return await handleListCategories(request.params.arguments);
  }
  if (request.params.name === 'get_transactions') {
    return await handleGetTransactions(request.params.arguments);
  }
  if (request.params.name === 'get_spending_summary') {
    return await handleGetSpendingSummary(request.params.arguments);
  }
  if (request.params.name === 'get_budget_month') {
    return await handleGetBudgetMonth(request.params.arguments);
  }
  throw new Error(`Unknown tool: ${request.params.name}`);
});

async function main() {
  console.error('Connecting to Actual Budget...');
  await initActual(ACTUAL_SERVER_URL!, ACTUAL_PASSWORD!, ACTUAL_SYNC_ID!);
  console.error('Budget loaded. Starting MCP server...');

  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error('MCP server running on stdio.');
}

// Actual API leaks unhandled rejections during sync error recovery; log but don't crash.
process.on('unhandledRejection', (reason) => {
  console.error('[warn] unhandledRejection:', reason);
});

process.on('SIGINT', async () => {
  await shutdownActual();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  await shutdownActual();
  process.exit(0);
});

main().catch(async (err) => {
  console.error('Fatal error:', err);
  await shutdownActual().catch(() => {});
  process.exit(1);
});
