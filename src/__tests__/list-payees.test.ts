import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../core/budget.js', () => ({
  getPayees: vi.fn(),
}));

import * as budget from '../core/budget.js';
import { handleListPayees } from '../tools/list-payees/index.js';

beforeEach(() => {
  vi.clearAllMocks();
});

describe('handleListPayees', () => {
  it('returns all payees when no query provided', async () => {
    vi.mocked(budget.getPayees).mockResolvedValue([
      { id: 'p1', name: 'Grocery Store' },
      { id: 'p2', name: 'Coffee Shop' },
    ]);

    const result = await handleListPayees({});

    expect(result.content[0]).toEqual({
      type: 'text',
      text: JSON.stringify({
        payees: [
          { id: 'p1', name: 'Grocery Store' },
          { id: 'p2', name: 'Coffee Shop' },
        ],
      }),
    });
  });

  it('filters payees by q (case-insensitive)', async () => {
    vi.mocked(budget.getPayees).mockResolvedValue([
      { id: 'p1', name: 'Grocery Store' },
      { id: 'p2', name: 'Coffee Shop' },
      { id: 'p3', name: 'Groceries R Us' },
    ]);

    const result = await handleListPayees({ q: 'grocer' });

    expect(result.content[0]).toEqual({
      type: 'text',
      text: JSON.stringify({
        payees: [
          { id: 'p1', name: 'Grocery Store' },
          { id: 'p3', name: 'Groceries R Us' },
        ],
      }),
    });
  });

  it('returns empty array when no matches', async () => {
    vi.mocked(budget.getPayees).mockResolvedValue([
      { id: 'p1', name: 'Grocery Store' },
    ]);

    const result = await handleListPayees({ q: 'zzz' });

    expect(result.content[0]).toEqual({
      type: 'text',
      text: JSON.stringify({ payees: [] }),
    });
  });

  it('returns empty array when no payees exist', async () => {
    vi.mocked(budget.getPayees).mockResolvedValue([]);

    const result = await handleListPayees({});

    expect(result.content[0]).toEqual({
      type: 'text',
      text: JSON.stringify({ payees: [] }),
    });
  });

  it('returns structured error on unexpected failure', async () => {
    vi.mocked(budget.getPayees).mockRejectedValue(
      new Error('Connection refused')
    );

    const result = await handleListPayees({});

    expect(result.isError).toBe(true);
    expect(JSON.parse((result.content[0] as { type: 'text'; text: string }).text).error).toBe('Connection refused');
  });
});
