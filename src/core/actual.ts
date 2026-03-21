import { mkdirSync } from 'node:fs';
import * as api from '@actual-app/api';

export async function initActual(
  serverURL: string,
  password: string,
  syncId: string
): Promise<void> {
  mkdirSync('.actual-data', { recursive: true });
  await api.init({ dataDir: '.actual-data', serverURL, password });
  await api.downloadBudget(syncId);
}

export async function shutdownActual(): Promise<void> {
  await api.shutdown();
}
