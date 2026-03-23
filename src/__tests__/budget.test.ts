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
    getAccountBalance: vi.fn(),
    getPayees: vi.fn(),
    addTransactions: vi.fn(),
    getCategoryGroups: vi.fn(),
    getBudgetMonth: vi.fn(),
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
  getSpendingSummary,
  getBudgetMonthData,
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
  it('returns open accounts with mapped type and balance', async () => {
    vi.mocked(api.getAccounts).mockResolvedValue([
      { id: 'acc-1', name: 'Checking', offbudget: false, closed: false },
      { id: 'acc-2', name: 'Investment', offbudget: true, closed: false },
      { id: 'acc-3', name: 'Old Account', offbudget: false, closed: true },
    ]);
    vi.mocked(api.getAccountBalance)
      .mockResolvedValueOnce(150000)  // acc-1: $1500.00
      .mockResolvedValueOnce(-5000);  // acc-2: -$50.00

    const accounts = await getAccounts();

    expect(accounts).toEqual([
      { id: 'acc-1', name: 'Checking', type: 'budget', balance: 1500 },
      { id: 'acc-2', name: 'Investment', type: 'tracking', balance: -50 },
    ]);
  });

  it('treats undefined offbudget as budget', async () => {
    vi.mocked(api.getAccounts).mockResolvedValue([
      { id: 'acc-1', name: 'Checking' },
    ]);
    vi.mocked(api.getAccountBalance).mockResolvedValueOnce(0);

    const accounts = await getAccounts();

    expect(accounts).toEqual([
      { id: 'acc-1', name: 'Checking', type: 'budget', balance: 0 },
    ]);
  });

  it('treats undefined closed as open', async () => {
    vi.mocked(api.getAccounts).mockResolvedValue([
      { id: 'acc-1', name: 'Savings' },
    ]);
    vi.mocked(api.getAccountBalance).mockResolvedValueOnce(1000);

    const accounts = await getAccounts();

    expect(accounts).toHaveLength(1);
  });

  it('returns empty array when all accounts are closed', async () => {
    vi.mocked(api.getAccounts).mockResolvedValue([
      { id: 'acc-1', name: 'Old', offbudget: false, closed: true },
      { id: 'acc-2', name: 'Older', offbudget: true, closed: true },
    ]);
    // No getAccountBalance mock needed — all accounts are filtered out before
    // getAccountBalance is called, so Promise.all([]) short-circuits cleanly.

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
        notes: undefined,
        cleared: false,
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

describe('getTransferPayee (via addTransaction)', () => {
  it('resolves transfer payee by account id and calls addTransactions with runTransfers', async () => {
    vi.mocked(api.getPayees).mockResolvedValue([
      { id: 'pay-transfer-visa', name: 'Transfer : Visa', transfer_acct: 'acc-visa' },
      { id: 'pay-normal', name: 'Groceries' },
    ]);
    vi.mocked(api.addTransactions).mockResolvedValue('ok');
    vi.mocked(api.sync).mockResolvedValue(undefined);

    const result = await addTransaction('acc-checking', {
      date: '2026-03-22',
      amount: -5000,
      transferToAccountId: 'acc-visa',
    });

    expect(api.addTransactions).toHaveBeenCalledWith(
      'acc-checking',
      [expect.objectContaining({ payee: 'pay-transfer-visa', amount: -5000 })],
      { runTransfers: true }
    );
    expect(result).toEqual({});
  });

  it('throws when no transfer payee exists for the target account', async () => {
    vi.mocked(api.getPayees).mockResolvedValue([
      { id: 'pay-normal', name: 'Groceries' },
    ]);

    await expect(
      addTransaction('acc-checking', {
        date: '2026-03-22',
        amount: -5000,
        transferToAccountId: 'acc-nonexistent',
      })
    ).rejects.toThrow('No transfer payee found for account: acc-nonexistent');
  });

  it('throws when called with neither payee nor transferToAccountId', async () => {
    await expect(
      addTransaction('acc-checking', {
        date: '2026-03-22',
        amount: -5000,
      })
    ).rejects.toThrow('Either payee or transferToAccountId must be provided');
  });

  it('does not emit category warning for transfers', async () => {
    vi.mocked(api.getPayees).mockResolvedValue([
      { id: 'pay-transfer-visa', name: 'Transfer : Visa', transfer_acct: 'acc-visa' },
    ]);
    vi.mocked(api.addTransactions).mockResolvedValue('ok');
    vi.mocked(api.sync).mockResolvedValue(undefined);

    const result = await addTransaction('acc-checking', {
      date: '2026-03-22',
      amount: -5000,
      transferToAccountId: 'acc-visa',
    });

    expect(result.warnings).toBeUndefined();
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

describe('getSpendingSummary', () => {
  const mockPayees = [
    { id: 'pay-1', name: 'Costco', transfer_acct: '' },
    { id: 'pay-2', name: 'Uber', transfer_acct: '' },
  ];

  const mockCategoryGroups = [
    {
      id: 'grp-1', name: 'Frequent', is_income: false, hidden: false,
      categories: [
        { id: 'cat-1', name: 'Food', is_income: false, hidden: false, group_id: 'grp-1' },
        { id: 'cat-2', name: 'Household', is_income: false, hidden: false, group_id: 'grp-1' },
      ],
    },
    {
      id: 'grp-2', name: 'Income', is_income: true, hidden: false,
      categories: [
        { id: 'cat-inc', name: 'Salary', is_income: true, hidden: false, group_id: 'grp-2' },
      ],
    },
  ];

  it('groups by category with totals sorted ascending', async () => {
    vi.mocked(api.aqlQuery).mockResolvedValue({
      data: [
        { id: 'tx-1', date: '2026-03-01', amount: -5000, payee: 'pay-1', category: 'cat-1', account: 'acc-1', notes: null, cleared: true },
        { id: 'tx-2', date: '2026-03-02', amount: -3000, payee: 'pay-1', category: 'cat-1', account: 'acc-1', notes: null, cleared: true },
        { id: 'tx-3', date: '2026-03-03', amount: -10000, payee: 'pay-1', category: 'cat-2', account: 'acc-1', notes: null, cleared: true },
      ],
    });
    vi.mocked(api.getPayees).mockResolvedValue(mockPayees);
    vi.mocked(api.getCategoryGroups).mockResolvedValue(mockCategoryGroups);

    const result = await getSpendingSummary({
      startDate: '2026-03-01',
      endDate: '2026-03-31',
      groupBy: 'category',
    });

    expect(result.total).toBe(-180);
    expect(result.transaction_count).toBe(3);
    expect(result.summary).toHaveLength(2);
    // sorted ascending by total — most negative first
    expect(result.summary[0].group).toBe('Household');
    expect(result.summary[0].total).toBe(-100);
    expect(result.summary[0].count).toBe(1);
    expect(result.summary[0].category).toBe('Household');
    expect(result.summary[0].category_group).toBe('Frequent');
    expect(result.summary[1].group).toBe('Food');
    expect(result.summary[1].total).toBe(-80);
    expect(result.summary[1].count).toBe(2);
    expect(result.summary[1].category).toBe('Food');
    expect(result.summary[1].category_group).toBe('Frequent');
  });

  it('groups by payee with category/category_group as null', async () => {
    vi.mocked(api.aqlQuery).mockResolvedValue({
      data: [
        { id: 'tx-1', date: '2026-03-01', amount: -5000, payee: 'pay-1', category: 'cat-1', account: 'acc-1', notes: null, cleared: true },
        { id: 'tx-2', date: '2026-03-02', amount: -2000, payee: 'pay-2', category: 'cat-2', account: 'acc-1', notes: null, cleared: true },
      ],
    });
    vi.mocked(api.getPayees).mockResolvedValue(mockPayees);
    vi.mocked(api.getCategoryGroups).mockResolvedValue(mockCategoryGroups);

    const result = await getSpendingSummary({
      startDate: '2026-03-01',
      endDate: '2026-03-31',
      groupBy: 'payee',
    });

    expect(result.summary).toHaveLength(2);
    const names = result.summary.map((s) => s.group);
    expect(names).toContain('Costco');
    expect(names).toContain('Uber');
    for (const s of result.summary) {
      expect(s.category).toBeNull();
      expect(s.category_group).toBeNull();
    }
  });

  it('groups by month into YYYY-MM buckets', async () => {
    vi.mocked(api.aqlQuery).mockResolvedValue({
      data: [
        { id: 'tx-1', date: '2026-03-15', amount: -5000, payee: 'pay-1', category: 'cat-1', account: 'acc-1', notes: null, cleared: true },
        { id: 'tx-2', date: '2026-02-10', amount: -3000, payee: 'pay-2', category: 'cat-2', account: 'acc-1', notes: null, cleared: true },
      ],
    });
    vi.mocked(api.getPayees).mockResolvedValue(mockPayees);
    vi.mocked(api.getCategoryGroups).mockResolvedValue(mockCategoryGroups);

    const result = await getSpendingSummary({
      startDate: '2026-02-01',
      endDate: '2026-03-31',
      groupBy: 'month',
    });

    expect(result.summary).toHaveLength(2);
    const groups = result.summary.map((s) => s.group);
    expect(groups).toContain('2026-03');
    expect(groups).toContain('2026-02');
    for (const s of result.summary) {
      expect(s.category).toBeNull();
      expect(s.category_group).toBeNull();
    }
  });

  it('groups by category_group', async () => {
    vi.mocked(api.aqlQuery).mockResolvedValue({
      data: [
        { id: 'tx-1', date: '2026-03-01', amount: -5000, payee: 'pay-1', category: 'cat-1', account: 'acc-1', notes: null, cleared: true },
        { id: 'tx-2', date: '2026-03-02', amount: -3000, payee: 'pay-1', category: 'cat-2', account: 'acc-1', notes: null, cleared: true },
      ],
    });
    vi.mocked(api.getPayees).mockResolvedValue(mockPayees);
    vi.mocked(api.getCategoryGroups).mockResolvedValue(mockCategoryGroups);

    const result = await getSpendingSummary({
      startDate: '2026-03-01',
      endDate: '2026-03-31',
      groupBy: 'category_group',
    });

    expect(result.summary).toHaveLength(1);
    expect(result.summary[0].group).toBe('Frequent');
    expect(result.summary[0].total).toBe(-80);
    expect(result.summary[0].count).toBe(2);
    expect(result.summary[0].category).toBeNull();
    expect(result.summary[0].category_group).toBeNull();
  });

  it('excludes income by default', async () => {
    vi.mocked(api.aqlQuery).mockResolvedValue({
      data: [
        { id: 'tx-1', date: '2026-03-01', amount: -5000, payee: 'pay-1', category: 'cat-1', account: 'acc-1', notes: null, cleared: true },
        { id: 'tx-2', date: '2026-03-02', amount: 250000, payee: 'pay-1', category: 'cat-inc', account: 'acc-1', notes: null, cleared: true },
      ],
    });
    vi.mocked(api.getPayees).mockResolvedValue(mockPayees);
    vi.mocked(api.getCategoryGroups).mockResolvedValue(mockCategoryGroups);

    const result = await getSpendingSummary({
      startDate: '2026-03-01',
      endDate: '2026-03-31',
      groupBy: 'category',
    });

    expect(result.summary).toHaveLength(1);
    expect(result.summary[0].group).toBe('Food');
  });

  it('includes income when includeIncome is true', async () => {
    vi.mocked(api.aqlQuery).mockResolvedValue({
      data: [
        { id: 'tx-1', date: '2026-03-01', amount: -5000, payee: 'pay-1', category: 'cat-1', account: 'acc-1', notes: null, cleared: true },
        { id: 'tx-2', date: '2026-03-02', amount: 250000, payee: 'pay-1', category: 'cat-inc', account: 'acc-1', notes: null, cleared: true },
      ],
    });
    vi.mocked(api.getPayees).mockResolvedValue(mockPayees);
    vi.mocked(api.getCategoryGroups).mockResolvedValue(mockCategoryGroups);

    const result = await getSpendingSummary({
      startDate: '2026-03-01',
      endDate: '2026-03-31',
      groupBy: 'category',
      includeIncome: true,
    });

    expect(result.summary).toHaveLength(2);
    const groups = result.summary.map((s) => s.group);
    expect(groups).toContain('Food');
    expect(groups).toContain('Salary');
  });

  it('excludes transfers by default', async () => {
    const payeesWithTransfer = [
      ...mockPayees,
      { id: 'pay-transfer', name: 'Transfer: Savings', transfer_acct: 'acc-2' },
    ];
    vi.mocked(api.aqlQuery).mockResolvedValue({
      data: [
        { id: 'tx-1', date: '2026-03-01', amount: -5000, payee: 'pay-1', category: 'cat-1', account: 'acc-1', notes: null, cleared: true },
        { id: 'tx-2', date: '2026-03-02', amount: -100000, payee: 'pay-transfer', category: null, account: 'acc-1', notes: null, cleared: true },
      ],
    });
    vi.mocked(api.getPayees).mockResolvedValue(payeesWithTransfer);
    vi.mocked(api.getCategoryGroups).mockResolvedValue(mockCategoryGroups);

    const result = await getSpendingSummary({
      startDate: '2026-03-01',
      endDate: '2026-03-31',
      groupBy: 'category',
    });

    expect(result.summary).toHaveLength(1);
    expect(result.summary[0].group).toBe('Food');
    expect(result.total).toBe(-50);
  });

  it('includes transfers when includeTransfers is true', async () => {
    const payeesWithTransfer = [
      ...mockPayees,
      { id: 'pay-transfer', name: 'Transfer: Savings', transfer_acct: 'acc-2' },
    ];
    vi.mocked(api.aqlQuery).mockResolvedValue({
      data: [
        { id: 'tx-1', date: '2026-03-01', amount: -5000, payee: 'pay-1', category: 'cat-1', account: 'acc-1', notes: null, cleared: true },
        { id: 'tx-2', date: '2026-03-02', amount: -100000, payee: 'pay-transfer', category: null, account: 'acc-1', notes: null, cleared: true },
      ],
    });
    vi.mocked(api.getPayees).mockResolvedValue(payeesWithTransfer);
    vi.mocked(api.getCategoryGroups).mockResolvedValue(mockCategoryGroups);

    const result = await getSpendingSummary({
      startDate: '2026-03-01',
      endDate: '2026-03-31',
      groupBy: 'category',
      includeTransfers: true,
    });

    expect(result.summary).toHaveLength(2);
    expect(result.total).toBe(-1050);
    expect(result.transaction_count).toBe(2);
  });

  it('groups uncategorized non-transfer as "Uncategorized" when grouping by category', async () => {
    vi.mocked(api.aqlQuery).mockResolvedValue({
      data: [
        { id: 'tx-1', date: '2026-03-01', amount: -5000, payee: 'pay-1', category: 'cat-1', account: 'acc-1', notes: null, cleared: true },
        { id: 'tx-2', date: '2026-03-02', amount: -2000, payee: 'pay-2', category: null, account: 'acc-1', notes: null, cleared: true },
      ],
    });
    vi.mocked(api.getPayees).mockResolvedValue(mockPayees);
    vi.mocked(api.getCategoryGroups).mockResolvedValue(mockCategoryGroups);

    const result = await getSpendingSummary({
      startDate: '2026-03-01',
      endDate: '2026-03-31',
      groupBy: 'category',
    });

    expect(result.summary).toHaveLength(2);
    const uncategorized = result.summary.find((s) => s.group === 'Uncategorized');
    expect(uncategorized).toBeDefined();
    expect(uncategorized).toMatchObject({
      group: 'Uncategorized',
      category: 'Uncategorized',
      category_group: 'Uncategorized',
      total: -20,
      count: 1,
    });
  });

  it('groups uncategorized as "Uncategorized" when grouping by category_group', async () => {
    vi.mocked(api.aqlQuery).mockResolvedValue({
      data: [
        { id: 'tx-1', date: '2026-03-01', amount: -5000, payee: 'pay-1', category: 'cat-1', account: 'acc-1', notes: null, cleared: true },
        { id: 'tx-2', date: '2026-03-02', amount: -2000, payee: 'pay-2', category: null, account: 'acc-1', notes: null, cleared: true },
      ],
    });
    vi.mocked(api.getPayees).mockResolvedValue(mockPayees);
    vi.mocked(api.getCategoryGroups).mockResolvedValue(mockCategoryGroups);

    const result = await getSpendingSummary({
      startDate: '2026-03-01',
      endDate: '2026-03-31',
      groupBy: 'category_group',
    });

    expect(result.summary).toHaveLength(2);
    const uncategorized = result.summary.find((s) => s.group === 'Uncategorized');
    expect(uncategorized).toBeDefined();
    expect(uncategorized!.total).toBe(-20);
  });

  it('returns empty result when no transactions', async () => {
    vi.mocked(api.aqlQuery).mockResolvedValue({ data: [] });
    vi.mocked(api.getPayees).mockResolvedValue(mockPayees);
    vi.mocked(api.getCategoryGroups).mockResolvedValue(mockCategoryGroups);

    const result = await getSpendingSummary({
      startDate: '2026-03-01',
      endDate: '2026-03-31',
      groupBy: 'category',
    });

    expect(result).toEqual({
      summary: [],
      total: 0,
      transaction_count: 0,
      start_date: '2026-03-01',
      end_date: '2026-03-31',
    });
  });

  it('passes optional filters to AQL query', async () => {
    vi.mocked(api.aqlQuery).mockResolvedValue({ data: [] });
    vi.mocked(api.getPayees).mockResolvedValue(mockPayees);
    vi.mocked(api.getCategoryGroups).mockResolvedValue(mockCategoryGroups);

    await getSpendingSummary({
      startDate: '2026-03-01',
      endDate: '2026-03-31',
      groupBy: 'category',
      accountId: 'acc-1',
      categoryId: 'cat-1',
      payeeId: 'pay-1',
    });

    const qMock = vi.mocked(api.q);
    expect(qMock).toHaveBeenCalledWith('transactions');

    const chainable = qMock.mock.results[0].value;
    const filterCalls = chainable.filter.mock.calls;

    expect(filterCalls).toHaveLength(4);
    expect(filterCalls[0][0]).toEqual({ date: { $gte: '2026-03-01', $lte: '2026-03-31' } });
    expect(filterCalls[1][0]).toEqual({ account: 'acc-1' });
    expect(filterCalls[2][0]).toEqual({ category: 'cat-1' });
    expect(filterCalls[3][0]).toEqual({ payee: 'pay-1' });
  });
});

describe('getBudgetMonthData', () => {
  const mockApiResponse = {
    month: '2026-03',
    incomeAvailable: 500,
    lastMonthOverspent: 0,
    forNextMonth: 0,
    totalBudgeted: 700,
    toBudget: 3100,
    fromLastMonth: 0,
    totalIncome: 300,
    totalSpent: -530,
    totalBalance: 170,
    categoryGroups: [
      {
        id: 'group-1',
        name: 'Food',
        is_income: false,
        hidden: false,
        budgeted: 700,
        spent: -530,
        balance: 170,
        categories: [
          { id: 'cat-1', name: 'Groceries', hidden: false, budgeted: 500, spent: -320, balance: 180 },
          { id: 'cat-2', name: 'Dining Out', hidden: false, budgeted: 200, spent: -210, balance: -10 },
        ],
      },
      {
        id: 'group-2',
        name: 'Income',
        is_income: true,
        hidden: false,
        budgeted: 0,
        spent: 30000,
        balance: 30000,
        categories: [
          { id: 'cat-3', name: 'Salary', hidden: false, budgeted: 0, spent: 30000, balance: 30000 },
        ],
      },
      {
        id: 'group-3',
        name: 'Hidden Group',
        is_income: false,
        hidden: true,
        budgeted: 5000,
        spent: 0,
        balance: 5000,
        categories: [],
      },
    ],
  };

  beforeEach(() => {
    vi.mocked(api.getBudgetMonth).mockResolvedValue(mockApiResponse as Awaited<ReturnType<typeof api.getBudgetMonth>>);
  });

  it('returns shaped data for a given month', async () => {
    const result = await getBudgetMonthData({ month: '2026-03' });

    expect(api.getBudgetMonth).toHaveBeenCalledWith('2026-03');
    expect(result.month).toBe('2026-03');
    expect(result.to_budget).toBe(31); // 3100 cents / 100
    expect(result.category_groups).toHaveLength(2); // hidden filtered out, income included
    expect(result.category_groups[0].name).toBe('Food');
    expect(result.category_groups[0].budgeted).toBe(7);   // 700 / 100
    expect(result.category_groups[0].spent).toBe(-5.3);   // -530 / 100
    expect(result.category_groups[0].remaining).toBe(1.7); // 170 / 100
    expect(result.category_groups[0].categories).toHaveLength(2);
    expect(result.category_groups[0].categories[0]).toEqual({
      id: 'cat-1',
      name: 'Groceries',
      budgeted: 5,    // 500 / 100
      spent: -3.2,    // -320 / 100
      remaining: 1.8, // 180 / 100
    });
    expect(result.category_groups[0].categories[1]).toEqual({
      id: 'cat-2',
      name: 'Dining Out',
      budgeted: 2,    // 200 / 100
      spent: -2.1,    // -210 / 100
      remaining: -0.1, // -10 / 100
    });
    expect(result.category_groups[1].name).toBe('Income');
  });

  it('filters by category_id', async () => {
    const result = await getBudgetMonthData({ month: '2026-03', categoryId: 'cat-1' });

    expect(result.category_groups).toHaveLength(1);
    expect(result.category_groups[0].id).toBe('group-1');
    expect(result.category_groups[0].categories).toHaveLength(1);
    expect(result.category_groups[0].categories[0].id).toBe('cat-1');
    // Group totals should be recomputed to match the single visible category
    expect(result.category_groups[0].budgeted).toBe(5);    // cat-1 budgeted: 500 cents = $5
    expect(result.category_groups[0].spent).toBe(-3.2);    // cat-1 spent: -320 cents = -$3.20
    expect(result.category_groups[0].remaining).toBe(1.8); // cat-1 balance: 180 cents = $1.80
  });

  it('filters by category_group_id', async () => {
    const result = await getBudgetMonthData({ month: '2026-03', categoryGroupId: 'group-1' });

    expect(result.category_groups).toHaveLength(1);
    expect(result.category_groups[0].id).toBe('group-1');
    expect(result.category_groups[0].categories).toHaveLength(2);
  });

  it('returns empty category_groups when filter matches nothing', async () => {
    const result = await getBudgetMonthData({ month: '2026-03', categoryId: 'nonexistent' });

    expect(result.category_groups).toHaveLength(0);
  });

  it('excludes hidden category groups', async () => {
    const result = await getBudgetMonthData({ month: '2026-03' });

    const names = result.category_groups.map((g) => g.name);
    expect(names).not.toContain('Hidden Group');
  });

  it('excludes hidden categories within a visible group', async () => {
    vi.mocked(api.getBudgetMonth).mockResolvedValue({
      ...mockApiResponse,
      categoryGroups: [
        {
          id: 'group-1',
          name: 'Food',
          is_income: false,
          hidden: false,
          budgeted: 700,
          spent: -530,
          balance: 170,
          categories: [
            { id: 'cat-1', name: 'Groceries', hidden: false, budgeted: 500, spent: -320, balance: 180 },
            { id: 'cat-hidden', name: 'Hidden Category', hidden: true, budgeted: 200, spent: -210, balance: -10 },
          ],
        },
      ],
    } as Awaited<ReturnType<typeof api.getBudgetMonth>>);

    const result = await getBudgetMonthData({ month: '2026-03' });

    expect(result.category_groups).toHaveLength(1);
    expect(result.category_groups[0].categories).toHaveLength(1);
    expect(result.category_groups[0].categories[0].name).toBe('Groceries');
  });
});
