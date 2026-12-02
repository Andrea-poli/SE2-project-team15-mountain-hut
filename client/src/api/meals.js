// Public meals (openapi.yaml, tag public) – the meals page (MH-11).
// GET /api/public/meals?from=YYYY-MM-DD&to=YYYY-MM-DD → 200 [{ id, date, startTime, endTime, label, past, menu }] | 400
// Open slots of the range ordered by date, then start time; menu is null when not written yet; range ≤ 31 days.
// Mocks are loaded only when VITE_USE_MOCKS is true (same pattern as api/auth.js).
import { apiFetch, useMocks } from './client.js';

const mocks = () =>
  import.meta.env.VITE_USE_MOCKS === 'true'
    ? import('./mocks/meals.js')
    : Promise.reject(new Error('Mocks are off'));

/** The meals of a date range (both ends included). */
export async function listMeals(from, to) {
  if (useMocks) return (await mocks()).listMeals(from, to);
  const query = new URLSearchParams({ from, to });
  return apiFetch(`/api/public/meals?${query}`);
}
