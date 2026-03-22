import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../core/budget.js', () => ({
  getCategories: vi.fn(),
}));

import * as budget from '../core/budget.js';
import { handleListCategories } from '../tools/list-categories/index.js';

beforeEach(() => {
  vi.clearAllMocks();
});

describe('handleListCategories', () => {
  it('returns nested category groups', async () => {
    vi.mocked(budget.getCategories).mockResolvedValue([
      {
        id: 'g1',
        name: 'Bills',
        is_income: false,
        categories: [
          { id: 'c1', name: 'Rent' },
          { id: 'c2', name: 'Electric' },
        ],
      },
      {
        id: 'g2',
        name: 'Income',
        is_income: true,
        categories: [
          { id: 'c3', name: 'Salary' },
        ],
      },
    ]);

    const result = await handleListCategories({});

    expect(result.content[0]).toEqual({
      type: 'text',
      text: JSON.stringify({
        category_groups: [
          {
            id: 'g1',
            name: 'Bills',
            is_income: false,
            categories: [
              { id: 'c1', name: 'Rent' },
              { id: 'c2', name: 'Electric' },
            ],
          },
          {
            id: 'g2',
            name: 'Income',
            is_income: true,
            categories: [
              { id: 'c3', name: 'Salary' },
            ],
          },
        ],
      }),
    });
  });

  it('returns empty array when no category groups exist', async () => {
    vi.mocked(budget.getCategories).mockResolvedValue([]);

    const result = await handleListCategories({});

    expect(result.content[0]).toEqual({
      type: 'text',
      text: JSON.stringify({ category_groups: [] }),
    });
  });

  it('returns structured error on unexpected failure', async () => {
    vi.mocked(budget.getCategories).mockRejectedValue(
      new Error('Connection refused')
    );

    const result = await handleListCategories({});

    expect(result.isError).toBe(true);
    expect(
      JSON.parse((result.content[0] as { type: 'text'; text: string }).text).error
    ).toBe('Connection refused');
  });

  it('returns structured error when args are null', async () => {
    const result = await handleListCategories(null);
    expect(result.isError).toBe(true);
  });
});
