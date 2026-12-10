// Hikes (openapi.yaml, tag hikes) – MH-20.
//   POST /api/hikes {destination, route, passagePoints?, departureAt, expectedReturnAt, partySize?, partyMembers?}
//     → 201 Hike | 400 | 401 | 403 | 409 overlap   (the party is optional – MH-23)
//   GET  /api/hikes
//     → 200 Hike[] | 401 | 403
//   POST /api/hikes/{id}/complete – MH-22
//     → 200 Hike (completed) | 400 | 401 | 403 | 404 | 409 already completed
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

/** Every hike of the logged-in hiker, in the server's contract order. */
export async function listMyHikes() {
  if (useMocks) return (await mocks()).listMyHikes();
  return apiFetch('/api/hikes');
}

/**
 * Completes a hike of the logged-in hiker (MH-22): the safe arrival of a hike in progress, or the cancellation of a
 * planned one (`cancelled` true). Resolves to the hike, now completed. Throws ApiError (404 unknown or not yours,
 * 409 already completed).
 */
export async function completeHike(id) {
  if (useMocks) return (await mocks()).completeHike(id);
  return apiFetch(`/api/hikes/${encodeURIComponent(id)}/complete`, { method: 'POST' });
}
