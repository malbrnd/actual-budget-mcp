import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock the entire @actual-app/api module
vi.mock('@actual-app/api', () => ({
  getAccounts: vi.fn(),
  getPayees: vi.fn(),
  addTransactions: vi.fn(),
}));

import * as api from '@actual-app/api';
import {
  toAmountCents,
  resolveAccountId,
  getAccounts,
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

describe('resolveAccountId', () => {
  it('returns account id when account name matches', async () => {
    vi.mocked(api.getAccounts).mockResolvedValue([
      { id: 'acc-1', name: 'Checking' },
      { id: 'acc-2', name: 'Savings' },
    ]);

    const id = await resolveAccountId('Checking');
    expect(id).toBe('acc-1');
  });

  it('throws when account name is not found', async () => {
    vi.mocked(api.getAccounts).mockResolvedValue([
      { id: 'acc-1', name: 'Checking' },
    ]);

    await expect(resolveAccountId('Nonexistent')).rejects.toThrow(
      'Account not found: "Nonexistent"'
    );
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

