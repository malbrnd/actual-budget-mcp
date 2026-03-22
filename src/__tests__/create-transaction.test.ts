import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../core/budget.js', () => ({
  resolveAccountId: vi.fn(),
  toAmountCents: vi.fn((n: number) => Math.round(n * 100)),
  addTransaction: vi.fn(),
}));

import * as budget from '../core/budget.js';
import { handleCreateTransaction } from '../tools/create-transaction/index.js';

beforeEach(() => {
  vi.clearAllMocks();
});

describe('handleCreateTransaction', () => {
  it('creates a transaction with valid inputs', async () => {
    vi.mocked(budget.resolveAccountId).mockResolvedValue('acc-1');
    vi.mocked(budget.addTransaction).mockResolvedValue(undefined);

    const result = await handleCreateTransaction({
      account: 'Checking',
      amount: -42.5,
      date: '2026-03-21',
      payee_id: 'pay-1',
    });

    expect(budget.resolveAccountId).toHaveBeenCalledWith('Checking');
    expect(budget.toAmountCents).toHaveBeenCalledWith(-42.5);
    expect(budget.addTransaction).toHaveBeenCalledWith('acc-1', {
      date: '2026-03-21',
      amount: -4250,
      payee: 'pay-1',
    });
    expect(result).toEqual({ content: [{ type: 'text', text: '{"success":true}' }] });
  });

  it('passes notes when provided', async () => {
    vi.mocked(budget.resolveAccountId).mockResolvedValue('acc-1');
    vi.mocked(budget.addTransaction).mockResolvedValue(undefined);

    await handleCreateTransaction({
      account: 'Checking',
      amount: -10,
      date: '2026-03-21',
      payee_id: 'pay-1',
      notes: 'Team lunch',
    });

    expect(budget.addTransaction).toHaveBeenCalledWith('acc-1', {
      date: '2026-03-21',
      amount: -1000,
      payee: 'pay-1',
      notes: 'Team lunch',
    });
  });

  it('returns structured error when account is not found', async () => {
    vi.mocked(budget.resolveAccountId).mockRejectedValue(
      new Error('Account not found: "Ghost"')
    );

    const result = await handleCreateTransaction({
      account: 'Ghost',
      amount: -10,
      date: '2026-03-21',
      payee_id: 'pay-1',
    });

    expect(result).toEqual({
      content: [{ type: 'text', text: '{"error":"Account not found: \\"Ghost\\""}' }],
      isError: true,
    });
  });

  it('returns structured error when payee ID is invalid', async () => {
    vi.mocked(budget.resolveAccountId).mockResolvedValue('acc-1');
    vi.mocked(budget.addTransaction).mockRejectedValue(
      new Error('Payee not found: "bad-id"')
    );

    const result = await handleCreateTransaction({
      account: 'Checking',
      amount: -10,
      date: '2026-03-21',
      payee_id: 'bad-id',
    });

    expect(result.isError).toBe(true);
    const content = result.content[0] as { type: 'text'; text: string };
    expect(JSON.parse(content.text).error).toContain('Payee not found');
  });

  it('returns structured error on unexpected failure', async () => {
    vi.mocked(budget.resolveAccountId).mockRejectedValue(
      new Error('Connection refused')
    );

    const result = await handleCreateTransaction({
      account: 'Checking',
      amount: -10,
      date: '2026-03-21',
      payee_id: 'pay-1',
    });

    expect(result.isError).toBe(true);
  });

  it('returns structured error when args are null or missing', async () => {
    const result = await handleCreateTransaction(null);
    expect(result.isError).toBe(true);
  });

  it('returns structured error when required fields are missing', async () => {
    const result = await handleCreateTransaction({});
    expect(result.isError).toBe(true);
  });
});
