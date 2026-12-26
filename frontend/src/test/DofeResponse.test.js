import { afterEach, expect, it, vi } from 'vitest';
import { apiRequest } from '../api/client';

afterEach(() => vi.unstubAllGlobals());

const response = (offset) => ({
  ok: true,
  status: 200,
  headers: { get: () => 'application/json' },
  json: async () => ({ refresh_at: new Date(Date.now() + offset).toISOString(), items: [offset] }),
});

it('rechecks a DOFE response that expired in transit before returning any cards', async () => {
  const fetch = vi.fn().mockResolvedValueOnce(response(-1)).mockResolvedValueOnce(response(60000));
  vi.stubGlobal('fetch', fetch);
  expect((await apiRequest('/references?country=Qatar')).items).toEqual([60000]);
  expect(fetch).toHaveBeenCalledTimes(2);
});

it('fails closed after a second stale response without an endless retry', async () => {
  const fetch = vi.fn().mockResolvedValue(response(-1));
  vi.stubGlobal('fetch', fetch);
  await expect(apiRequest('/references/options')).rejects.toThrow(/verify current DOFE/);
  expect(fetch).toHaveBeenCalledTimes(2);
});
