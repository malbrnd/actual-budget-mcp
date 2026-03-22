import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock the entire @actual-app/api module
vi.mock('@actual-app/api', () => ({
  getAccounts: vi.fn(),
  getPayees: vi.fn(),
  addTransactions: vi.fn(),
  getCategoryGroups: vi.fn(),
  sync: vi.fn(),
}));

import * as api from '@actual-app/api';
import {
  toAmountCents,
  getAccounts,
  getCategories,
  addTransaction,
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

