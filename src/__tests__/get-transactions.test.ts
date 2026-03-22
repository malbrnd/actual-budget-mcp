import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../core/budget.js', () => ({
  getTransactions: vi.fn(),
}));

import * as budget from '../core/budget.js';
import { handleGetTransactions } from '../tools/get-transactions/index.js';

beforeEach(() => {
  vi.clearAllMocks();
});

describe('handleGetTransactions', () => {
  it('returns transactions as JSON', async () => {
    vi.mocked(budget.getTransactions).mockResolvedValue([
      {
        id: 'tx-1',
        date: '2026-03-15',
        amount: -42.5,
        payee: 'Costco',
        category: 'Groceries',
        category_group: 'Food',
        account: 'Checking',
        notes: 'Weekly shop',
        cleared: true,
      },
    ]);

    const result = await handleGetTransactions({
      start_date: '2026-03-01',
      end_date: '2026-03-31',
    });

    expect(budget.getTransactions).toHaveBeenCalledWith({
      startDate: '2026-03-01',
      endDate: '2026-03-31',
      accountId: undefined,
      categoryId: undefined,
      payeeId: undefined,
      limit: undefined,
    });

    const parsed = JSON.parse(
      (result.content[0] as { type: 'text'; text: string }).text
    );
    expect(parsed.transactions).toHaveLength(1);
    expect(parsed.transactions[0].payee).toBe('Costco');
  });

  it('passes optional filters to core function', async () => {
    vi.mocked(budget.getTransactions).mockResolvedValue([]);

    await handleGetTransactions({
      start_date: '2026-03-01',
      end_date: '2026-03-31',
      account_id: 'acc-1',
      category_id: 'cat-1',
      payee_id: 'pay-1',
      limit: 100,
    });

    expect(budget.getTransactions).toHaveBeenCalledWith({
      startDate: '2026-03-01',
      endDate: '2026-03-31',
      accountId: 'acc-1',
      categoryId: 'cat-1',
      payeeId: 'pay-1',
      limit: 100,
    });
  });

  it('returns empty transactions array when none match', async () => {
    vi.mocked(budget.getTransactions).mockResolvedValue([]);

    const result = await handleGetTransactions({
      start_date: '2026-03-01',
      end_date: '2026-03-31',
    });

    const parsed = JSON.parse(
      (result.content[0] as { type: 'text'; text: string }).text
    );
    expect(parsed.transactions).toEqual([]);
  });

  it('returns structured error on failure', async () => {
    vi.mocked(budget.getTransactions).mockRejectedValue(
      new Error('Connection refused')
    );

    const result = await handleGetTransactions({
      start_date: '2026-03-01',
      end_date: '2026-03-31',
    });

    expect(result.isError).toBe(true);
    const parsed = JSON.parse(
      (result.content[0] as { type: 'text'; text: string }).text
    );
    expect(parsed.error).toBe('Connection refused');
  });

  it('returns structured error when args are null', async () => {
    const result = await handleGetTransactions(null);
    expect(result.isError).toBe(true);
  });
});
