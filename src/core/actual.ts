import * as api from '@actual-app/api';

export async function initActual(
  serverURL: string,
  password: string,
  syncId: string
): Promise<void> {
  await api.init({ dataDir: '.actual-data', serverURL, password });
  await api.downloadBudget(syncId);
  await api.loadBudget(syncId);
}

export async function shutdownActual(): Promise<void> {
  await api.shutdown();
}
