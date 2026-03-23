import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../core/budget.js', () => ({
  getBudgetMonthData: vi.fn(),
}));

import * as budget from '../core/budget.js';
import { handleGetBudgetMonth } from '../tools/get-budget-month/index.js';

beforeEach(() => {
  vi.clearAllMocks();
});

const mockResult = {
  month: '2026-03',
  to_budget: 31,
  category_groups: [
    {
      id: 'group-1',
      name: 'Food',
      budgeted: 7,
      spent: -5.3,
      remaining: 1.7,
      categories: [
        { id: 'cat-1', name: 'Groceries', budgeted: 5, spent: -3.2, remaining: 1.8 },
      ],
    },
  ],
};

describe('handleGetBudgetMonth', () => {
  it('returns budget data for the specified month', async () => {
    vi.mocked(budget.getBudgetMonthData).mockResolvedValue(mockResult);

    const result = await handleGetBudgetMonth({ month: '2026-03' });

    expect(budget.getBudgetMonthData).toHaveBeenCalledWith({
      month: '2026-03',
      categoryId: undefined,
      categoryGroupId: undefined,
    });

    expect(result.isError).toBeFalsy();
    const parsed = JSON.parse(
      (result.content[0] as { type: 'text'; text: string }).text
    );
    expect(parsed.month).toBe('2026-03');
    expect(parsed.category_groups).toHaveLength(1);
  });

  it('defaults month to current month when not provided', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-03-22'));
    vi.mocked(budget.getBudgetMonthData).mockResolvedValue({ ...mockResult, month: '2026-03' });

    await handleGetBudgetMonth({});

    expect(budget.getBudgetMonthData).toHaveBeenCalledWith(
      expect.objectContaining({ month: '2026-03' })
    );

    vi.useRealTimers();
  });

  it('passes category_id filter', async () => {
    vi.mocked(budget.getBudgetMonthData).mockResolvedValue(mockResult);

    await handleGetBudgetMonth({ month: '2026-03', category_id: 'cat-1' });

    expect(budget.getBudgetMonthData).toHaveBeenCalledWith({
      month: '2026-03',
      categoryId: 'cat-1',
      categoryGroupId: undefined,
    });
  });

  it('passes category_group_id filter', async () => {
    vi.mocked(budget.getBudgetMonthData).mockResolvedValue(mockResult);

    await handleGetBudgetMonth({ month: '2026-03', category_group_id: 'group-1' });

    expect(budget.getBudgetMonthData).toHaveBeenCalledWith({
      month: '2026-03',
      categoryId: undefined,
      categoryGroupId: 'group-1',
    });
  });

  it('returns structured error on failure', async () => {
    vi.mocked(budget.getBudgetMonthData).mockRejectedValue(new Error('API error'));

    const result = await handleGetBudgetMonth({ month: '2026-03' });

    expect(result.isError).toBe(true);
    const parsed = JSON.parse(
      (result.content[0] as { type: 'text'; text: string }).text
    );
    expect(parsed.error).toBe('API error');
  });

  it('returns structured error when args are null', async () => {
    const result = await handleGetBudgetMonth(null);
    expect(result.isError).toBe(true);
  });
});
