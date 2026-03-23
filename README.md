# actual-budget-mcp

MCP server for [Actual Budget](https://actualbudget.org/) (self-hosted). Exposes budget operations as MCP tools for Claude Code and other MCP clients.

## Tools

| Tool | Description |
|------|-------------|
| `list_accounts` | List all budget accounts |
| `list_categories` | List all categories and category groups |
| `list_payees` | List all payees |
| `get_transactions` | Query transactions with optional filters |
| `create_transaction` | Add a new transaction |
| `get_spending_summary` | Spending totals grouped by category for a date range |
| `get_budget_month` | Budgeted/spent/remaining per category for a month |

## Setup

**Prerequisites:** Node.js >= 20, a running Actual Budget server, Claude Code CLI.

### 1. Install dependencies and build

```bash
npm install
npm run build
```

### 2. Configure environment

```bash
cp .env.example .env
```

Edit `.env` with your Actual Budget credentials:

```
ACTUAL_SERVER_URL=http://localhost:5006
ACTUAL_PASSWORD=your-server-password
ACTUAL_SYNC_ID=your-budget-sync-id
```

Your sync ID is the UUID shown in Actual Budget under Settings > Advanced.

### 3. Register the MCP server

```bash
npm run setup
```

This reads your `.env` and registers the server with Claude Code. Re-run it any time your credentials change.

### 4. Restart Claude Code

The MCP server will be available in your next Claude Code session.

## Development

```bash
npm run dev      # run with tsx (no build needed)
npm test         # run tests
npm run build    # compile TypeScript
```
