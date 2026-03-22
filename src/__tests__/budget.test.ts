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

