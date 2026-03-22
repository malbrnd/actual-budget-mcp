# actual-budget-mcp

MCP server for self-hosted Actual Budget. Exposes Actual Budget operations as MCP tools so Claude Code (and other MCP clients) can interact with the budget.

## Tech Stack

- TypeScript (strict mode), Node.js >= 20, ES modules
- `@actual-app/api` — Actual Budget's Node API client
- `@modelcontextprotocol/sdk` — MCP server framework (stdio transport)
- `@sinclair/typebox` — JSON Schema + TypeScript type generation for tool input validation
- `vitest` — testing
- `dotenv` — environment config

## Project Structure

- `src/index.ts` — MCP server entry point, connects to Actual Budget and registers tools
- `src/core/actual.ts` — Actual Budget init/shutdown lifecycle
- `src/core/budget.ts` — Budget operations (account resolution, payee resolution, transactions)
- `src/tools/<tool-name>/` — Each MCP tool gets its own directory with `index.ts` (handler) and `schema.ts` (TypeBox input schema)
- `src/__tests__/` — Tests

## Commands

- `npm run build` — TypeScript compile
- `npm run dev` — Run with tsx (development)
- `npm test` — Run tests (vitest)
- `npm start` — Run compiled output

## Environment

Requires `ACTUAL_SERVER_URL`, `ACTUAL_PASSWORD`, and `ACTUAL_SYNC_ID` in `.env`.

## Rules

### Git and contributing

- Never commit directly to `main`. Always create a feature branch.
- Respect `.gitignore` — never use `git add -f` to bypass ignored paths.
- Run `npm test && npm run build` before committing to ensure nothing is broken.
- Write clear, conventional commit messages (`feat:`, `fix:`, `refactor:`, `chore:`, `docs:`).
- Keep commits focused — one logical change per commit.

### Verify API types before writing integration code

Never use `as any` or `as unknown as X` to force data through an external API call. Always read the actual type definitions (e.g. `.d.ts` files in `node_modules`) before writing integration code.

- Before calling an external library/API, read the relevant type definitions to understand exactly what fields are expected.
- If TypeScript complains about an API call, fix the data — not the types.
- If an API accepts optional fields and returns a generic success (like `"ok"`), be extra cautious — silent acceptance of wrong fields means bugs hide longer.
- Treat existing `as any` casts on API boundaries as red flags that need investigation.
