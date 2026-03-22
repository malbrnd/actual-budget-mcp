import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock the entire @actual-app/api module
vi.mock('@actual-app/api', () => {
  const chainable = () => {
    const obj: Record<string, unknown> = {};
    for (const method of ['filter', 'select', 'orderBy', 'limit', 'offset', 'raw', 'withDead']) {
      obj[method] = vi.fn(() => obj);
    }
    return obj;
  };
  return {
    getAccounts: vi.fn(),
    getPayees: vi.fn(),
    addTransactions: vi.fn(),
    getCategoryGroups: vi.fn(),
    sync: vi.fn(),
    aqlQuery: vi.fn(),
    q: vi.fn(() => chainable()),
  };
});

import * as api from '@actual-app/api';
import {
  toAmountCents,
  getAccounts,
  getCategories,
  addTransaction,
  getTransactions,
} from '../core/budget.js';

beforeEach(() => {
  vi.clearAllMocks();
});

describe('toAmountCents', () => {
  it('converts positive amount to cents', () => {
    expect(toAmountCents(12.5)).toBe(1250);
  });

  it('converts negative amount to cents', () => {
    expect(toAmountCents(-12.5)).toBe(-1250);
  });

  it('handles whole numbers', () => {
    expect(toAmountCents(100)).toBe(10000);
  });

  it('rounds floating point imprecision', () => {
    expect(toAmountCents(0.1 + 0.2)).toBe(30);
  });
});

describe('getAccounts', () => {
  it('returns open accounts with mapped type', async () => {
    vi.mocked(api.getAccounts).mockResolvedValue([
      { id: 'acc-1', name: 'Checking', offbudget: false, closed: false },
      { id: 'acc-2', name: 'Investment', offbudget: true, closed: false },
      { id: 'acc-3', name: 'Old Account', offbudget: false, closed: true },
    ]);

    const accounts = await getAccounts();

    expect(accounts).toEqual([
      { id: 'acc-1', name: 'Checking', type: 'budget' },
      { id: 'acc-2', name: 'Investment', type: 'tracking' },
    ]);
  });

  it('treats undefined offbudget as budget', async () => {
    vi.mocked(api.getAccounts).mockResolvedValue([
      { id: 'acc-1', name: 'Checking' },
    ]);

    const accounts = await getAccounts();

    expect(accounts).toEqual([
      { id: 'acc-1', name: 'Checking', type: 'budget' },
    ]);
  });

  it('treats undefined closed as open', async () => {
    vi.mocked(api.getAccounts).mockResolvedValue([
      { id: 'acc-1', name: 'Savings' },
    ]);

    const accounts = await getAccounts();

    expect(accounts).toHaveLength(1);
  });

  it('returns empty array when all accounts are closed', async () => {
    vi.mocked(api.getAccounts).mockResolvedValue([
      { id: 'acc-1', name: 'Old', offbudget: false, closed: true },
      { id: 'acc-2', name: 'Older', offbudget: true, closed: true },
    ]);

    const accounts = await getAccounts();

    expect(accounts).toEqual([]);
  });

  it('returns empty array when no accounts exist', async () => {
    vi.mocked(api.getAccounts).mockResolvedValue([]);

    const accounts = await getAccounts();

    expect(accounts).toEqual([]);
  });
});

describe('getCategories', () => {
  it('returns nested category groups with categories', async () => {
    vi.mocked(api.getCategoryGroups).mockResolvedValue([
      {
        id: 'g1',
        name: 'Bills',
        is_income: false,
        hidden: false,
        categories: [
          { id: 'c1', name: 'Rent', is_income: false, hidden: false, group_id: 'g1' },
          { id: 'c2', name: 'Electric', is_income: false, hidden: false, group_id: 'g1' },
        ],
      },
    ]);

    const result = await getCategories();

    expect(result).toEqual([
      {
        id: 'g1',
        name: 'Bills',
        is_income: false,
        categories: [
          { id: 'c1', name: 'Rent' },
          { id: 'c2', name: 'Electric' },
        ],
      },
    ]);
  });

  it('filters out hidden groups', async () => {
    vi.mocked(api.getCategoryGroups).mockResolvedValue([
      {
        id: 'g1',
        name: 'Bills',
        is_income: false,
        hidden: false,
        categories: [
          { id: 'c1', name: 'Rent', is_income: false, hidden: false, group_id: 'g1' },
        ],
      },
      {
        id: 'g2',
        name: 'Hidden Group',
        is_income: false,
        hidden: true,
        categories: [
          { id: 'c2', name: 'Secret', is_income: false, hidden: false, group_id: 'g2' },
        ],
      },
    ]);

    const result = await getCategories();

    expect(result).toHaveLength(1);
    expect(result[0].name).toBe('Bills');
  });

  it('filters out hidden categories within visible groups', async () => {
    vi.mocked(api.getCategoryGroups).mockResolvedValue([
      {
        id: 'g1',
        name: 'Bills',
        is_income: false,
        hidden: false,
        categories: [
          { id: 'c1', name: 'Rent', is_income: false, hidden: false, group_id: 'g1' },
          { id: 'c2', name: 'Old Bill', is_income: false, hidden: true, group_id: 'g1' },
        ],
      },
    ]);

    const result = await getCategories();

    expect(result[0].categories).toEqual([{ id: 'c1', name: 'Rent' }]);
  });

  it('includes income category groups', async () => {
    vi.mocked(api.getCategoryGroups).mockResolvedValue([
      {
        id: 'g1',
        name: 'Income',
        is_income: true,
        hidden: false,
        categories: [
          { id: 'c1', name: 'Salary', is_income: true, hidden: false, group_id: 'g1' },
        ],
      },
    ]);

    const result = await getCategories();

    expect(result).toEqual([
      {
        id: 'g1',
        name: 'Income',
        is_income: true,
        categories: [{ id: 'c1', name: 'Salary' }],
      },
    ]);
  });

  it('handles undefined categories on a group', async () => {
    vi.mocked(api.getCategoryGroups).mockResolvedValue([
      {
        id: 'g1',
        name: 'Empty Group',
        is_income: false,
        hidden: false,
      },
    ]);

    const result = await getCategories();

    expect(result).toEqual([
      {
        id: 'g1',
        name: 'Empty Group',
        is_income: false,
        categories: [],
      },
    ]);
  });

  it('defaults is_income to false when undefined', async () => {
    vi.mocked(api.getCategoryGroups).mockResolvedValue([
      {
        id: 'g1',
        name: 'Misc',
        hidden: false,
        categories: [
          { id: 'c1', name: 'Other', hidden: false, group_id: 'g1' },
        ],
      },
    ]);

    const result = await getCategories();

    expect(result[0].is_income).toBe(false);
  });

  it('includes group when hidden is undefined', async () => {
    vi.mocked(api.getCategoryGroups).mockResolvedValue([
      {
        id: 'g1',
        name: 'Visible',
        is_income: false,
        categories: [
          { id: 'c1', name: 'Item', is_income: false, hidden: false, group_id: 'g1' },
        ],
      },
    ]);

    const result = await getCategories();

    expect(result).toHaveLength(1);
    expect(result[0].name).toBe('Visible');
  });

  it('returns empty array when no groups exist', async () => {
    vi.mocked(api.getCategoryGroups).mockResolvedValue([]);

    const result = await getCategories();

    expect(result).toEqual([]);
  });
});

describe('addTransaction', () => {
  it('creates a transaction with a valid category', async () => {
    vi.mocked(api.getPayees).mockResolvedValue([
      { id: 'pay-1', name: 'Store', transfer_acct: '' },
    ]);
    vi.mocked(api.getCategoryGroups).mockResolvedValue([
      {
        id: 'g1',
        name: 'Bills',
        is_income: false,
        hidden: false,
        categories: [
          { id: 'cat-1', name: 'Rent', is_income: false, hidden: false, group_id: 'g1' },
        ],
      },
    ]);
    vi.mocked(api.addTransactions).mockResolvedValue('ok');

    const result = await addTransaction('acc-1', {
      date: '2026-03-22',
      amount: -5000,
      payee: 'pay-1',
      category: 'cat-1',
    });

    expect(api.addTransactions).toHaveBeenCalledWith('acc-1', [
      {
        date: '2026-03-22',
        amount: -5000,
        payee: 'pay-1',
        category: 'cat-1',
        cleared: true,
      },
    ]);
    expect(result).toEqual({});
  });

  it('throws when category ID is invalid', async () => {
    vi.mocked(api.getPayees).mockResolvedValue([
      { id: 'pay-1', name: 'Store', transfer_acct: '' },
    ]);
    vi.mocked(api.getCategoryGroups).mockResolvedValue([
      {
        id: 'g1',
        name: 'Bills',
        is_income: false,
        hidden: false,
        categories: [
          { id: 'cat-1', name: 'Rent', is_income: false, hidden: false, group_id: 'g1' },
        ],
      },
    ]);

    await expect(
      addTransaction('acc-1', {
        date: '2026-03-22',
        amount: -5000,
        payee: 'pay-1',
        category: 'bad-cat',
      })
    ).rejects.toThrow('Category not found: "bad-cat"');
  });

  it('warns when no category on non-transfer payee', async () => {
    vi.mocked(api.getPayees).mockResolvedValue([
      { id: 'pay-1', name: 'Store', transfer_acct: '' },
    ]);
    vi.mocked(api.addTransactions).mockResolvedValue('ok');

    const result = await addTransaction('acc-1', {
      date: '2026-03-22',
      amount: -5000,
      payee: 'pay-1',
    });

    expect(result).toEqual({
      warnings: ['Transaction created without a category'],
    });
  });

  it('does not warn when no category on transfer payee', async () => {
    vi.mocked(api.getPayees).mockResolvedValue([
      { id: 'pay-transfer', name: 'Transfer: Savings', transfer_acct: 'acc-2' },
    ]);
    vi.mocked(api.addTransactions).mockResolvedValue('ok');

    const result = await addTransaction('acc-1', {
      date: '2026-03-22',
      amount: -5000,
      payee: 'pay-transfer',
    });

    expect(result).toEqual({});
  });

  it('throws when payee not found', async () => {
    vi.mocked(api.getPayees).mockResolvedValue([]);

    await expect(
      addTransaction('acc-1', {
        date: '2026-03-22',
        amount: -5000,
        payee: 'bad-payee',
      })
    ).rejects.toThrow('Payee not found: "bad-payee"');
  });
});

describe('getTransactions', () => {
  it('returns transactions with resolved names and dollar amounts', async () => {
    vi.mocked(api.aqlQuery).mockResolvedValue({
      data: [
        {
          id: 'tx-1',
          date: '2026-03-15',
          amount: -4250,
          payee: 'pay-1',
          category: 'cat-1',
          account: 'acc-1',
          notes: 'Weekly shop',
          cleared: true,
        },
      ],
    });

    vi.mocked(api.getPayees).mockResolvedValue([
      { id: 'pay-1', name: 'Costco' },
    ]);
    vi.mocked(api.getCategoryGroups).mockResolvedValue([
      {
        id: 'grp-1',
        name: 'Food',
        is_income: false,
        categories: [{ id: 'cat-1', name: 'Groceries', hidden: false, is_income: false, group_id: 'grp-1' }],
      },
    ]);
    vi.mocked(api.getAccounts).mockResolvedValue([
      { id: 'acc-1', name: 'Checking' },
    ]);

    const result = await getTransactions({
      startDate: '2026-03-01',
      endDate: '2026-03-31',
    });

    expect(result).toEqual([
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
  });

  it('returns empty array when no transactions match', async () => {
    vi.mocked(api.aqlQuery).mockResolvedValue({ data: [] });
    vi.mocked(api.getPayees).mockResolvedValue([]);
    vi.mocked(api.getCategoryGroups).mockResolvedValue([]);
    vi.mocked(api.getAccounts).mockResolvedValue([]);

    const result = await getTransactions({
      startDate: '2026-03-01',
      endDate: '2026-03-31',
    });

    expect(result).toEqual([]);
  });

  it('resolves null for missing payee and category', async () => {
    vi.mocked(api.aqlQuery).mockResolvedValue({
      data: [
        {
          id: 'tx-2',
          date: '2026-03-10',
          amount: -1000,
          payee: null,
          category: null,
          account: 'acc-1',
          notes: null,
          cleared: false,
        },
      ],
    });
    vi.mocked(api.getPayees).mockResolvedValue([]);
    vi.mocked(api.getCategoryGroups).mockResolvedValue([]);
    vi.mocked(api.getAccounts).mockResolvedValue([
      { id: 'acc-1', name: 'Checking' },
    ]);

    const result = await getTransactions({
      startDate: '2026-03-01',
      endDate: '2026-03-31',
    });

    expect(result[0].payee).toBeNull();
    expect(result[0].category).toBeNull();
    expect(result[0].category_group).toBeNull();
  });

  it('applies optional filters to query builder', async () => {
    vi.mocked(api.aqlQuery).mockResolvedValue({ data: [] });

    await getTransactions({
      startDate: '2026-03-01',
      endDate: '2026-03-31',
      accountId: 'acc-1',
      categoryId: 'cat-1',
      payeeId: 'pay-1',
    });

    // q() returns a chainable object — verify filter was called with each optional filter
    const qMock = vi.mocked(api.q);
    expect(qMock).toHaveBeenCalledWith('transactions');

    const chainable = qMock.mock.results[0].value;
    const filterCalls = chainable.filter.mock.calls;

    // First call is the date range filter, then account, category, payee
    expect(filterCalls).toHaveLength(4);
    expect(filterCalls[0][0]).toEqual({ date: { $gte: '2026-03-01', $lte: '2026-03-31' } });
    expect(filterCalls[1][0]).toEqual({ account: 'acc-1' });
    expect(filterCalls[2][0]).toEqual({ category: 'cat-1' });
    expect(filterCalls[3][0]).toEqual({ payee: 'pay-1' });
  });
});
