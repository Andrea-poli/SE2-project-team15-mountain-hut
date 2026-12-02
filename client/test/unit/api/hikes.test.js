// MH-20 FT1 – api/hikes.js, from the contract (openapi registerHike, listMyHikes; completeHike: MH-22 FT1): each
// function calls its endpoint
// through apiFetch; with VITE_USE_MOCKS=true it answers from api/mocks/hikes.js (replaced here, as in
// bookings.test.js) and sends no request. useMocks is read when the module loads: vi.resetModules.
import { afterEach, describe, expect, it, vi } from 'vitest';

async function load(useMocks) {
  vi.stubEnv('VITE_USE_MOCKS', useMocks ? 'true' : 'false');
  vi.resetModules();
  const [hikes, client] = await Promise.all([
    import('../../../src/api/hikes.js'),
    import('../../../src/api/client.js'),
  ]);
  return { ...hikes, ApiError: client.ApiError };
}

const reply = (status, data) => new Response(JSON.stringify(data), { status });

const NEW_HIKE = {
  destination: 'Lago Bianco',
  route: 'Walk down from the hut to the lake and return by the same way.',
  passagePoints: null,
  departureAt: '2026-11-04T08:30',
  expectedReturnAt: '2026-11-04T12:00',
};
const HIKE = {
  id: 12,
  ...NEW_HIKE,
  state: 'planned',
  cancelled: false,
  completedAt: null,
  createdAt: '2026-11-03T09:00:00.000Z',
};

describe('api/hikes', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.doUnmock('../../../src/api/mocks/hikes.js');
  });

  describe('without mocks (VITE_USE_MOCKS=false)', () => {
    it('registerHike posts the hike as JSON to /api/hikes and answers the Hike', async () => {
      const fetch = vi.fn().mockResolvedValue(reply(201, HIKE));
      vi.stubGlobal('fetch', fetch);
      const api = await load(false);

      await expect(api.registerHike(NEW_HIKE)).resolves.toEqual(HIKE);
      const [path, init] = fetch.mock.lastCall;
      expect(path).toBe('/api/hikes');
      expect(init).toMatchObject({ method: 'POST', headers: { 'Content-Type': 'application/json' } });
      expect(JSON.parse(init.body)).toEqual(NEW_HIKE);
    });

    it('listMyHikes gets GET /api/hikes', async () => {
      const fetch = vi.fn().mockResolvedValue(reply(200, [HIKE]));
      vi.stubGlobal('fetch', fetch);
      const api = await load(false);

      await expect(api.listMyHikes()).resolves.toEqual([HIKE]);
      expect(fetch.mock.lastCall[0]).toBe('/api/hikes');
      expect(fetch.mock.lastCall[1].method).toBeUndefined(); // GET
    });

    it('passes on the server refusals as ApiError with status and message', async () => {
      vi.stubGlobal(
        'fetch',
        vi
          .fn()
          .mockResolvedValueOnce(reply(400, { error: 'The departure must be in the future' }))
          .mockResolvedValueOnce(reply(403, { error: 'Only hikers have hikes' })),
      );
      const api = await load(false);

      const refused = await api.registerHike(NEW_HIKE).catch((e) => e);
      expect(refused).toBeInstanceOf(api.ApiError);
      expect(refused).toMatchObject({ status: 400, message: 'The departure must be in the future' });
      await expect(api.listMyHikes()).rejects.toMatchObject({ status: 403, message: 'Only hikers have hikes' });
    });

    // MH-22 FT1
    it('completeHike posts to /api/hikes/{id}/complete, with no body, and answers the completed Hike', async () => {
      const completed = { ...HIKE, state: 'completed', cancelled: true, completedAt: '2026-11-03T09:30:00.000Z' };
      const fetch = vi.fn().mockResolvedValue(reply(200, completed));
      vi.stubGlobal('fetch', fetch);
      const api = await load(false);

      await expect(api.completeHike(12)).resolves.toEqual(completed);
      const [path, init] = fetch.mock.lastCall;
      expect(path).toBe('/api/hikes/12/complete');
      expect(init.method).toBe('POST');
      expect(init.body).toBeUndefined();
    });

    it.each([
      [404, 'Hike not found'],
      [409, 'The hike is already completed'],
    ])('completeHike passes on %i as an ApiError with the server message', async (status, message) => {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue(reply(status, { error: message })));
      const api = await load(false);

      const refused = await api.completeHike(12).catch((e) => e);
      expect(refused).toBeInstanceOf(api.ApiError);
      expect(refused).toMatchObject({ status, message });
    });
  });

  describe('with mocks (VITE_USE_MOCKS=true)', () => {
    it('answers from the mock module, without any request to the server', async () => {
      const fetch = vi.fn();
      vi.stubGlobal('fetch', fetch);
      const mockHikes = {
        registerHike: vi.fn().mockResolvedValue(HIKE),
        listMyHikes: vi.fn().mockResolvedValue([HIKE]),
        completeHike: vi.fn().mockResolvedValue(HIKE),
      };
      vi.doMock('../../../src/api/mocks/hikes.js', () => mockHikes);
      const api = await load(true);

      await expect(api.registerHike(NEW_HIKE)).resolves.toEqual(HIKE);
      expect(mockHikes.registerHike).toHaveBeenCalledWith(NEW_HIKE);
      await expect(api.listMyHikes()).resolves.toEqual([HIKE]);
      await expect(api.completeHike(12)).resolves.toEqual(HIKE);
      expect(mockHikes.completeHike).toHaveBeenCalledWith(12);
      expect(fetch).not.toHaveBeenCalled();
    });

    // Mock mode chosen when the module loaded, but VITE_USE_MOCKS no longer 'true' when it is called: the mock
    // is not loaded (the import() is dead code in a build without mocks), as for the other api modules.
    it.each([
      ['registerHike', (m) => m.registerHike(NEW_HIKE)],
      ['listMyHikes', (m) => m.listMyHikes()],
      ['completeHike', (m) => m.completeHike(12)],
    ])('%s never loads the mock when VITE_USE_MOCKS is not "true"', async (_name, call) => {
      const module = await load(true);
      vi.stubEnv('VITE_USE_MOCKS', 'false');
      await expect(call(module)).rejects.toThrow('Mocks are off');
    });
  });
});
