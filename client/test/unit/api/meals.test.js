import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const CLIENT_MODULE = '../../../src/api/client.js';
const MOCKS_MODULE = '../../../src/api/mocks/meals.js';

describe('meals API', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.doUnmock(CLIENT_MODULE);
    vi.doUnmock(MOCKS_MODULE);
  });

  it('fetches a date range from the public endpoint when mocks are disabled', async () => {
    const apiFetch = vi.fn().mockResolvedValue([]);
    vi.doMock(CLIENT_MODULE, () => ({ apiFetch, useMocks: false }));
    const { listMeals } = await import('../../../src/api/meals.js');

    await expect(listMeals('2026-11-02', '2026-11-08')).resolves.toEqual([]);
    expect(apiFetch).toHaveBeenCalledWith('/api/public/meals?from=2026-11-02&to=2026-11-08');
  });

  it('loads the mock implementation when mocks are enabled', async () => {
    vi.stubEnv('VITE_USE_MOCKS', 'true');
    const mockListMeals = vi.fn().mockResolvedValue([{ id: 1 }]);
    vi.doMock(CLIENT_MODULE, () => ({ apiFetch: vi.fn(), useMocks: true }));
    vi.doMock(MOCKS_MODULE, () => ({ listMeals: mockListMeals }));
    const { listMeals } = await import('../../../src/api/meals.js');

    await expect(listMeals('2026-11-02', '2026-11-08')).resolves.toEqual([{ id: 1 }]);
    expect(mockListMeals).toHaveBeenCalledWith('2026-11-02', '2026-11-08');
  });

  it('reports when the mock mode has no mock environment enabled', async () => {
    vi.stubEnv('VITE_USE_MOCKS', 'false');
    vi.doMock(CLIENT_MODULE, () => ({ apiFetch: vi.fn(), useMocks: true }));
    const { listMeals } = await import('../../../src/api/meals.js');

    await expect(listMeals('2026-11-02', '2026-11-08')).rejects.toThrow('Mocks are off');
  });
});
