import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../core/budget.js', () => ({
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
    vi.mocked(budget.addTransaction).mockResolvedValue({});

    const result = await handleCreateTransaction({
      account_id: 'acc-1',
      amount: -42.5,
      date: '2026-03-21',
      payee_id: 'pay-1',
    });

    expect(budget.toAmountCents).toHaveBeenCalledWith(-42.5);
    expect(budget.addTransaction).toHaveBeenCalledWith('acc-1', {
      date: '2026-03-21',
      amount: -4250,
      payee: 'pay-1',
    });
    expect(result).toEqual({ content: [{ type: 'text', text: '{"success":true}' }] });
  });

  it('passes notes when provided', async () => {
    vi.mocked(budget.addTransaction).mockResolvedValue({});

    await handleCreateTransaction({
      account_id: 'acc-1',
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

  it('returns structured error when payee ID is invalid', async () => {
    vi.mocked(budget.addTransaction).mockRejectedValue(
      new Error('Payee not found: "bad-id"')
    );

    const result = await handleCreateTransaction({
      account_id: 'acc-1',
      amount: -10,
      date: '2026-03-21',
      payee_id: 'bad-id',
    });

    expect(result.isError).toBe(true);
    const content = result.content[0] as { type: 'text'; text: string };
    expect(JSON.parse(content.text).error).toContain('Payee not found');
  });

  it('returns structured error on unexpected failure', async () => {
    vi.mocked(budget.addTransaction).mockRejectedValue(
      new Error('Connection refused')
    );

    const result = await handleCreateTransaction({
      account_id: 'acc-1',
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

  it('passes category to addTransaction when category_id provided', async () => {
    vi.mocked(budget.addTransaction).mockResolvedValue({});

    const result = await handleCreateTransaction({
      account_id: 'acc-1',
      amount: -42.5,
      date: '2026-03-22',
      payee_id: 'pay-1',
      category_id: 'cat-1',
    });

    expect(budget.addTransaction).toHaveBeenCalledWith('acc-1', {
      date: '2026-03-22',
      amount: -4250,
      payee: 'pay-1',
      category: 'cat-1',
    });
    expect(result).toEqual({
      content: [{ type: 'text', text: '{"success":true}' }],
    });
  });

  it('includes warnings in response when addTransaction returns warnings', async () => {
    vi.mocked(budget.addTransaction).mockResolvedValue({
      warnings: ['Transaction created without a category'],
    });

    const result = await handleCreateTransaction({
      account_id: 'acc-1',
      amount: -10,
      date: '2026-03-22',
      payee_id: 'pay-1',
    });

    expect(result).toEqual({
      content: [{
        type: 'text',
        text: '{"success":true,"warnings":["Transaction created without a category"]}',
      }],
    });
  });

  it('omits warnings key when no warnings', async () => {
    vi.mocked(budget.addTransaction).mockResolvedValue({});

    const result = await handleCreateTransaction({
      account_id: 'acc-1',
      amount: -10,
      date: '2026-03-22',
      payee_id: 'pay-1',
    });

    expect(result).toEqual({
      content: [{ type: 'text', text: '{"success":true}' }],
    });
  });
});

describe('handleCreateTransaction — transfer path', () => {
  it('calls addTransaction with transferToAccountId when transfer_to_account_id is provided', async () => {
    vi.mocked(budget.addTransaction).mockResolvedValue({});

    const result = await handleCreateTransaction({
      account_id: 'acc-checking',
      amount: -50,
      date: '2026-03-22',
      transfer_to_account_id: 'acc-visa',
    });

    expect(budget.addTransaction).toHaveBeenCalledWith('acc-checking', {
      date: '2026-03-22',
      amount: -5000,
      transferToAccountId: 'acc-visa',
    });
    expect(result).toEqual({ content: [{ type: 'text', text: '{"success":true}' }] });
  });

  it('returns error when both payee_id and transfer_to_account_id are provided', async () => {
    const result = await handleCreateTransaction({
      account_id: 'acc-1',
      amount: -50,
      date: '2026-03-22',
      payee_id: 'pay-1',
      transfer_to_account_id: 'acc-visa',
    });

    expect(result.isError).toBe(true);
    const text = JSON.parse((result.content[0] as { type: 'text'; text: string }).text);
    expect(text.error).toContain('not both');
  });

  it('returns error when neither payee_id nor transfer_to_account_id is provided', async () => {
    const result = await handleCreateTransaction({
      account_id: 'acc-1',
      amount: -50,
      date: '2026-03-22',
    });

    expect(result.isError).toBe(true);
    const text = JSON.parse((result.content[0] as { type: 'text'; text: string }).text);
    expect(text.error).toContain('Exactly one');
  });
});
