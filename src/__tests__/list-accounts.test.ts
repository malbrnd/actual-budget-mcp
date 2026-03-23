import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../core/budget.js', () => ({
  getAccounts: vi.fn(),
}));

import * as budget from '../core/budget.js';
import { handleListAccounts } from '../tools/list-accounts/index.js';

beforeEach(() => {
  vi.clearAllMocks();
});

describe('handleListAccounts', () => {
  it('returns all open accounts', async () => {
    vi.mocked(budget.getAccounts).mockResolvedValue([
      { id: 'acc-1', name: 'Checking', type: 'budget', balance: 1500 },
      { id: 'acc-2', name: 'Investment', type: 'tracking', balance: -50 },
    ]);

    const result = await handleListAccounts({});

    expect(result.content[0]).toEqual({
      type: 'text',
      text: JSON.stringify({
        accounts: [
          { id: 'acc-1', name: 'Checking', type: 'budget', balance: 1500 },
          { id: 'acc-2', name: 'Investment', type: 'tracking', balance: -50 },
        ],
      }),
    });
  });

  it('returns empty array when no accounts exist', async () => {
    vi.mocked(budget.getAccounts).mockResolvedValue([]);

    const result = await handleListAccounts({});

    expect(result.content[0]).toEqual({
      type: 'text',
      text: JSON.stringify({ accounts: [] }),
    });
  });

  it('returns structured error on unexpected failure', async () => {
    vi.mocked(budget.getAccounts).mockRejectedValue(
      new Error('Connection refused')
    );

    const result = await handleListAccounts({});

    expect(result.isError).toBe(true);
    expect(
      JSON.parse((result.content[0] as { type: 'text'; text: string }).text).error
    ).toBe('Connection refused');
  });
});
