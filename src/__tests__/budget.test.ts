import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock the entire @actual-app/api module
vi.mock('@actual-app/api', () => ({
  getAccounts: vi.fn(),
  getPayees: vi.fn(),
  createPayee: vi.fn(),
  addTransactions: vi.fn(),
}));

import * as api from '@actual-app/api';
import {
  toAmountCents,
  resolveAccountId,
  resolvePayeeId,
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

describe('resolvePayeeId', () => {
  it('returns existing payee id when found', async () => {
    vi.mocked(api.getPayees).mockResolvedValue([
      { id: 'pay-1', name: 'Amazon' },
    ]);

    const id = await resolvePayeeId('Amazon');
    expect(id).toBe('pay-1');
    expect(api.createPayee).not.toHaveBeenCalled();
  });

  it('creates payee and returns new id when not found', async () => {
    vi.mocked(api.getPayees).mockResolvedValue([]);
    vi.mocked(api.createPayee).mockResolvedValue('pay-new');

    const id = await resolvePayeeId('New Merchant');
    expect(api.createPayee).toHaveBeenCalledWith({ name: 'New Merchant' });
    expect(id).toBe('pay-new');
  });
});
