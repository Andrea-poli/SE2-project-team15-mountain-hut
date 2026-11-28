// Hikes (openapi.yaml, tag hikes) – MH-20.
//   POST /api/hikes {destination, route, passagePoints?, departureAt, expectedReturnAt}
//     → 201 Hike | 400 | 401 | 403
import { apiFetch, useMocks } from './client.js';

const mocks = () =>
  import.meta.env.VITE_USE_MOCKS === 'true'
    ? import('./mocks/hikes.js')
    : Promise.reject(new Error('Mocks are off'));

/** Registers a planned hike for the logged-in hiker. Throws ApiError on refusal. */
export async function registerHike(hike) {
  if (useMocks) return (await mocks()).registerHike(hike);
  return apiFetch('/api/hikes', { method: 'POST', body: hike });
}
