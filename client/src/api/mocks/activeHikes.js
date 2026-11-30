// Mock of GET /api/staff/hikes/active (MH-21). VITE_USE_MOCKS=true only. Same errors and order as openapi.yaml.
// The times are relative to now, so the hikes are always in progress whenever the page is opened.
import { ApiError } from '../client.js';
import { currentUser } from './bookings.js';

const DELAY_MS = 300;
const wait = () => new Promise((resolve) => setTimeout(resolve, DELAY_MS));

// true: nobody is on a hike, to see the empty list.
const NO_ACTIVE_HIKES = false;

/** Hut-local "YYYY-MM-DDTHH:MM", `minutes` from now, rounded down to 5 minutes. */
function localDateTime(minutes) {
  const date = new Date(Date.now() + minutes * 60_000);
  date.setMinutes(date.getMinutes() - (date.getMinutes() % 5));
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** An in-progress hike: departed `departedMinutesAgo` ago, back `returnInMinutes` from now (negative = late). */
function hike(id, departedMinutesAgo, returnInMinutes, details, hiker) {
  return {
    id,
    ...details,
    departureAt: localDateTime(-departedMinutesAgo),
    expectedReturnAt: localDateTime(returnInMinutes),
    state: 'inProgress',
    cancelled: false,
    completedAt: null,
    createdAt: new Date(Date.now() - (departedMinutesAgo + 12 * 60) * 60_000).toISOString(),
    hiker,
  };
}

function activeHikes() {
  return [
    // Still out after the expected return.
    hike(
      1,
      7 * 60,
      -45,
      { destination: 'Rifugio Quintino Sella', route: 'via the Chiaretto lake', passagePoints: 'Lago Chiaretto, Colle del Viso' },
      {
        id: 2,
        firstName: 'Marco',
        lastName: 'Rossi',
        email: 'marco.rossi@example.com',
        phone: '+39 333 1234567',
        notes: 'Asthmatic, carries an inhaler',
        emergencyContact: 'Laura Rossi, +39 347 1112223',
      },
    ),
    // No passage points.
    hike(
      2,
      2 * 60,
      3 * 60,
      { destination: 'Monte Granero', route: 'normal route from the Barbara Lowrie hut', passagePoints: null },
      {
        id: 1,
        firstName: 'Hannah',
        lastName: 'Hiker',
        email: 'hiker@example.com',
        phone: '+39 333 1111111',
        notes: null,
        emergencyContact: 'Tom Hiker, +44 7700 900123',
      },
    ),
    // A hiker with no phone and no notes.
    hike(
      3,
      60,
      5 * 60,
      { destination: 'Punta Udine', route: 'along the ridge from Colle delle Traversette', passagePoints: 'Buco di Viso' },
      {
        id: 4,
        firstName: 'Luca',
        lastName: 'Verdi',
        email: 'luca.verdi@example.com',
        phone: null,
        notes: null,
        emergencyContact: 'Maria Verdi, +39 347 7654321',
      },
    ),
    // Over two days, with no emergency contact.
    hike(
      4,
      20 * 60,
      26 * 60,
      {
        destination: 'Giro del Monviso',
        route: 'tour of the Monviso, night at the Vallanta hut',
        passagePoints: 'Passo Gallarino, Rifugio Vallanta, Passo di San Chiaffredo',
      },
      {
        id: 5,
        firstName: 'Sophie',
        lastName: 'Martin',
        email: 'sophie.martin@example.com',
        phone: '+33 6 12 34 56 78',
        notes: 'Registered mountain guide',
        emergencyContact: null,
      },
    ),
  ];
}

/** Hikes in progress, earliest expected return first, then departure, then id (staff only). */
export async function listActiveHikes() {
  await wait();
  const user = currentUser();
  if (!user) throw new ApiError(401, 'Not logged in');
  if (user.role === 'hiker') throw new ApiError(403, 'Staff only');
  if (NO_ACTIVE_HIKES) return [];
  return activeHikes().sort(
    (a, b) =>
      a.expectedReturnAt.localeCompare(b.expectedReturnAt) ||
      a.departureAt.localeCompare(b.departureAt) ||
      a.id - b.id,
  );
}
