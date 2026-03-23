import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@actual-app/api', () => ({
  init: vi.fn(),
  shutdown: vi.fn(),
  downloadBudget: vi.fn(),
}));

vi.mock('node:fs', () => ({
  default: { mkdirSync: vi.fn(), rmSync: vi.fn() },
  mkdirSync: vi.fn(),
  rmSync: vi.fn(),
}));

import * as api from '@actual-app/api';
import * as fs from 'node:fs';
import { initActual } from '../core/actual.js';

const CONFIG = {
  serverURL: 'http://localhost:5006',
  password: 'secret',
  syncId: 'abc-123',
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe('initActual', () => {
  it('inits API and downloads budget on happy path', async () => {
    vi.mocked(api.downloadBudget).mockResolvedValue(undefined);

    await initActual(CONFIG.serverURL, CONFIG.password, CONFIG.syncId);

    expect(api.init).toHaveBeenCalledOnce();
    expect(api.init).toHaveBeenCalledWith(
      expect.objectContaining({ serverURL: CONFIG.serverURL, password: CONFIG.password, verbose: false })
    );
    expect(api.downloadBudget).toHaveBeenCalledOnce();
    expect(api.downloadBudget).toHaveBeenCalledWith(CONFIG.syncId);
    expect(api.shutdown).not.toHaveBeenCalled();
  });

  it('wipes cache and retries once when first download fails', async () => {
    vi.mocked(api.downloadBudget)
      .mockRejectedValueOnce(new Error('out-of-sync'))
      .mockResolvedValueOnce(undefined);

    await initActual(CONFIG.serverURL, CONFIG.password, CONFIG.syncId);

    expect(api.shutdown).toHaveBeenCalledOnce();
    expect(fs.rmSync).toHaveBeenCalledOnce();
    expect(api.init).toHaveBeenCalledTimes(2);
    expect(api.downloadBudget).toHaveBeenCalledTimes(2);

    // shutdown must precede rmSync so SQLite handles are released first
    const shutdownOrder = vi.mocked(api.shutdown).mock.invocationCallOrder[0];
    const rmOrder = vi.mocked(fs.rmSync).mock.invocationCallOrder[0];
    expect(shutdownOrder).toBeLessThan(rmOrder);
  });

  it('propagates error when retry also fails', async () => {
    const err = new Error('still broken');
    vi.mocked(api.downloadBudget).mockRejectedValue(err);

    await expect(
      initActual(CONFIG.serverURL, CONFIG.password, CONFIG.syncId)
    ).rejects.toThrow('still broken');

    expect(api.downloadBudget).toHaveBeenCalledTimes(2);
  });
});
