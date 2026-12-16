// Mock of GET /api/staff/hikes/active (MH-21) and GET /api/staff/hikes/overdue (MH-24). VITE_USE_MOCKS=true only.
// Same errors and order as openapi.yaml. The times are relative to now, so the hikes are always in progress whenever
// the page is opened: one is 3 hours late (overdue, warden emailed), one 1 hour late (not overdue yet).
import { ApiError } from '../client.js';
import { currentUser } from './bookings.js';

const DELAY_MS = 300;
const wait = () => new Promise((resolve) => setTimeout(resolve, DELAY_MS));

// true: nobody is on a hike, to see the empty list.
const NO_ACTIVE_HIKES = false;
// true: no hike is overdue (the overdue ones are left out of both lists), to see the staff pages with no popup.
const NO_OVERDUE_HIKES = false;
// The overdue hiker confirms the safe arrival at this read of /overdue (the first read of the tab is 1, then one a
// minute): the hike leaves both lists, so the "Hiker back safely" popup can be seen. null: never.
// Counted in sessionStorage (all users), so a reload does not undo the arrival; a new tab starts again.
const RETURN_AFTER_READS = 3;
const READS_KEY = 'mh-mock-overdue-reads';
const RETURNING_HIKE_ID = 1;

// sessionStorage may be unavailable (private mode, blocked storage): then the count lasts until reload.
let memoryReads = 0;

function loadReads() {
  try {
    return Number(sessionStorage.getItem(READS_KEY)) || 0;
  } catch {
    return memoryReads;
  }
}

function saveReads(reads) {
  memoryReads = reads;
  try {
    sessionStorage.setItem(READS_KEY, String(reads));
  } catch {
    // keep memoryReads only
  }
}

/** The overdue hiker has confirmed the safe arrival (see RETURN_AFTER_READS). */
const hasReturned = () => RETURN_AFTER_READS !== null && loadReads() >= RETURN_AFTER_READS;

/** `overdue` of an ActiveHike back `returnInMinutes` from now: null before 2 hours late; the mock warden is emailed. */
function overdueOf(returnInMinutes) {
  const hoursLate = Math.floor(-returnInMinutes / 60);
  if (hoursLate < 2) return null;
  const level = Math.min(hoursLate, 6);
  return { hoursLate, level, lastEmailedLevel: level };
}

/** Hut-local "YYYY-MM-DDTHH:MM", `minutes` from now, rounded down to 5 minutes. */
function localDateTime(minutes) {
  const date = new Date(Date.now() + minutes * 60_000);
  date.setMinutes(date.getMinutes() - (date.getMinutes() % 5));
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/**
 * An in-progress hike: departed `departedMinutesAgo` ago, back `returnInMinutes` from now (negative = late).
 * No party given unless `details` has one (partySize and partyMembers are always there, as in the contract).
 */
function hike(id, departedMinutesAgo, returnInMinutes, details, hiker) {
  return {
    id,
    departureAt: localDateTime(-departedMinutesAgo),
    expectedReturnAt: localDateTime(returnInMinutes),
    partySize: null,
    partyMembers: [],
    ...details,
    state: 'inProgress',
    cancelled: false,
    completedAt: null,
    createdAt: new Date(Date.now() - (departedMinutesAgo + 12 * 60) * 60_000).toISOString(),
    hiker,
    overdue: overdueOf(returnInMinutes),
  };
}

function activeHikes() {
  return [
    // Overdue: 3 hours after the expected return, with a party of 4 (MH-23); returns at RETURN_AFTER_READS.
    hike(
      RETURNING_HIKE_ID,
      9 * 60,
      -(3 * 60 + 10),
      {
        destination: 'Rifugio Quintino Sella',
        route: 'via the Chiaretto lake',
        passagePoints: 'Lago Chiaretto, Colle del Viso',
        partySize: 4,
        partyMembers: [
          { firstName: 'Laura', lastName: 'Rossi', phone: '+393471112223' },
          { firstName: 'Paolo', lastName: 'Bianco', phone: null },
        ],
      },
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
    // Still out 1 hour after the expected return: late, not overdue yet. Alone.
    hike(
      5,
      5 * 60,
      -65,
      { destination: 'Colle delle Traversette', route: 'from Pian del Re', passagePoints: null, partySize: 1 },
      {
        id: 6,
        firstName: 'Giulia',
        lastName: 'Neri',
        email: 'giulia.neri@example.com',
        phone: '+39 333 5556667',
        notes: null,
        emergencyContact: 'Andrea Neri, +39 347 9998887',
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
    // Over two days, with no emergency contact; a party of 2, the other member not known.
    hike(
      4,
      20 * 60,
      26 * 60,
      {
        destination: 'Giro del Monviso',
        route: 'tour of the Monviso, night at the Vallanta hut',
        passagePoints: 'Passo Gallarino, Rifugio Vallanta, Passo di San Chiaffredo',
        partySize: 2,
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

/** The hikes in progress now, in the order of the contract (earliest expected return, then departure, then id). */
function hikesNow() {
  if (NO_ACTIVE_HIKES) return [];
  return activeHikes()
    .filter((h) => !(NO_OVERDUE_HIKES && h.overdue))
    .filter((h) => !(h.id === RETURNING_HIKE_ID && hasReturned()))
    .sort(
      (a, b) =>
        a.expectedReturnAt.localeCompare(b.expectedReturnAt) ||
        a.departureAt.localeCompare(b.departureAt) ||
        a.id - b.id,
    );
}

function checkStaff() {
  const user = currentUser();
  if (!user) throw new ApiError(401, 'Not logged in');
  if (user.role === 'hiker') throw new ApiError(403, 'Staff only');
}

/** Hikes in progress, earliest expected return first, then departure, then id (staff only). */
export async function listActiveHikes() {
  await wait();
  checkStaff();
  return hikesNow();
}

/** The overdue hikes, the most late first (staff only). Each read counts towards RETURN_AFTER_READS. */
export async function listOverdueHikes() {
  await wait();
  checkStaff();
  saveReads(loadReads() + 1);
  return hikesNow().filter((h) => h.overdue);
}
