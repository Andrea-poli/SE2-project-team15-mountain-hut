// MH-21 FT1 – listActiveHikes() in api/staff.js, from the contract (GET /api/staff/hikes/active → ActiveHike[],
// 401 / 403 "Staff only"): it calls the endpoint through apiFetch; with VITE_USE_MOCKS=true it answers from
// api/mocks/activeHikes.js (replaced here, as in staff.test.js) and sends no request.
// useMocks is read when the module loads: vi.resetModules.
import { afterEach, describe, expect, it, vi } from 'vitest';

async function load(useMocks) {
  vi.stubEnv('VITE_USE_MOCKS', useMocks ? 'true' : 'false');
  vi.resetModules();
  const [staff, client] = await Promise.all([
    import('../../../src/api/staff.js'),
    import('../../../src/api/client.js'),
  ]);
  return { ...staff, ApiError: client.ApiError };
}

const reply = (status, data) => new Response(JSON.stringify(data), { status });

const ACTIVE = [
  {
    id: 11,
    destination: 'Monviso summit',
    route: 'normal route from Rifugio Quintino Sella',
    passagePoints: null,
    departureAt: '2026-11-02T04:00',
    expectedReturnAt: '2026-11-02T09:00',
    state: 'inProgress',
    cancelled: false,
    completedAt: null,
    createdAt: '2026-11-01T20:00:00.000Z',
    hiker: {
      id: 5,
      firstName: 'Luca',
      lastName: 'Verdi',
      email: 'luca.verdi@example.com',
      phone: '+39 333 123 4567',
      notes: null,
      emergencyContact: 'Maria Verdi, +39 333 765 4321',
    },
  },
];

// MH-24 FT1: listOverdueHikes() is the same call on GET /api/staff/hikes/overdue (ActiveHike[] with `overdue`).
const OVERDUE = [{ ...ACTIVE[0], overdue: { hoursLate: 3, level: 3, lastEmailedLevel: 3 } }];

describe.each([
  ['listActiveHikes', '/api/staff/hikes/active', ACTIVE],
  ['listOverdueHikes', '/api/staff/hikes/overdue', OVERDUE],
])('api/staff – %s (MH-21, MH-24)', (name, path, list) => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.doUnmock('../../../src/api/mocks/activeHikes.js');
  });

  it(`gets GET ${path} and gives the list as the server sends it`, async () => {
    const fetch = vi.fn().mockImplementation(async () => reply(200, list));
    vi.stubGlobal('fetch', fetch);
    const api = await load(false);

    await expect(api[name]()).resolves.toEqual(list);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.lastCall[0]).toBe(path);
    expect(fetch.mock.lastCall[1]?.method ?? 'GET').toBe('GET');
  });

  it.each([
    [401, 'Not logged in'],
    [403, 'Staff only'],
  ])('throws an ApiError with the status and the message of the server (%i)', async (status, message) => {
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => reply(status, { error: message })));
    const api = await load(false);

    const error = await api[name]().catch((err) => err);
    expect(error).toBeInstanceOf(api.ApiError);
    expect(error).toMatchObject({ status, message });
  });

  it('with mocks, answers from mocks/activeHikes.js and sends no request', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    const mock = vi.fn().mockResolvedValue(list);
    vi.doMock('../../../src/api/mocks/activeHikes.js', () => ({ [name]: mock }));
    const api = await load(true);

    await expect(api[name]()).resolves.toEqual(list);
    expect(mock).toHaveBeenCalledTimes(1);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('never loads the mock when VITE_USE_MOCKS is not "true" (the release build)', async () => {
    const api = await load(true);
    vi.stubEnv('VITE_USE_MOCKS', 'false');

    await expect(api[name]()).rejects.toThrow('Mocks are off');
  });
});
