import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../core/budget.js', () => ({
  getSpendingSummary: vi.fn(),
}));

import * as budget from '../core/budget.js';
import { handleGetSpendingSummary } from '../tools/get-spending-summary/index.js';

beforeEach(() => {
  vi.clearAllMocks();
});

describe('handleGetSpendingSummary', () => {
  it('returns summary as JSON', async () => {
    vi.mocked(budget.getSpendingSummary).mockResolvedValue({
      summary: [
        { group: 'Food', category: 'Food', category_group: 'Frequent', total: -80, count: 2 },
      ],
      total: -80,
      transaction_count: 2,
      start_date: '2026-03-01',
      end_date: '2026-03-31',
    });

    const result = await handleGetSpendingSummary({
      start_date: '2026-03-01',
      end_date: '2026-03-31',
      group_by: 'category',
    });

    expect(budget.getSpendingSummary).toHaveBeenCalledWith({
      startDate: '2026-03-01',
      endDate: '2026-03-31',
      groupBy: 'category',
      accountId: undefined,
      categoryId: undefined,
      payeeId: undefined,
      includeIncome: undefined,
      includeTransfers: undefined,
    });

    const parsed = JSON.parse(
      (result.content[0] as { type: 'text'; text: string }).text
    );
    expect(parsed.summary).toHaveLength(1);
    expect(parsed.total).toBe(-80);
  });

  it('passes optional filters and flags', async () => {
    vi.mocked(budget.getSpendingSummary).mockResolvedValue({
      summary: [],
      total: 0,
      transaction_count: 0,
      start_date: '2026-03-01',
      end_date: '2026-03-31',
    });

    await handleGetSpendingSummary({
      start_date: '2026-03-01',
      end_date: '2026-03-31',
      group_by: 'payee',
      account_id: 'acc-1',
      include_income: true,
      include_transfers: true,
    });

    expect(budget.getSpendingSummary).toHaveBeenCalledWith({
      startDate: '2026-03-01',
      endDate: '2026-03-31',
      groupBy: 'payee',
      accountId: 'acc-1',
      categoryId: undefined,
      payeeId: undefined,
      includeIncome: true,
      includeTransfers: true,
    });
  });

  it('returns structured error on failure', async () => {
    vi.mocked(budget.getSpendingSummary).mockRejectedValue(
      new Error('Connection refused')
    );

    const result = await handleGetSpendingSummary({
      start_date: '2026-03-01',
      end_date: '2026-03-31',
      group_by: 'category',
    });

    expect(result.isError).toBe(true);
    const parsed = JSON.parse(
      (result.content[0] as { type: 'text'; text: string }).text
    );
    expect(parsed.error).toBe('Connection refused');
  });

  it('returns structured error when args are null', async () => {
    const result = await handleGetSpendingSummary(null);
    expect(result.isError).toBe(true);
  });
});
