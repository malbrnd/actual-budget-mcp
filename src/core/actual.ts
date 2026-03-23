import { mkdirSync, rmSync } from 'node:fs';
import * as api from '@actual-app/api';

const DATA_DIR = '.actual-data';

type ActualConfig = { serverURL: string; password: string };

async function initApi(config: ActualConfig): Promise<void> {
  mkdirSync(DATA_DIR, { recursive: true });
  await api.init({ dataDir: DATA_DIR, ...config, verbose: false });
}

export async function initActual(
  serverURL: string,
  password: string,
  syncId: string
): Promise<void> {
  const config = { serverURL, password };
  await initApi(config);

  try {
    await api.downloadBudget(syncId);
  } catch {
    // Local cache may be stale — wipe it and try once more
    await api.shutdown();
    rmSync(DATA_DIR, { recursive: true, force: true });
    await initApi(config);
    await api.downloadBudget(syncId); // throws if still broken
  }
}

export async function shutdownActual(): Promise<void> {
  await api.shutdown();
}
