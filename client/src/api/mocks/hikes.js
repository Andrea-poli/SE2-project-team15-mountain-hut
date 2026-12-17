// Mock of /api/hikes (VITE_USE_MOCKS=true): mirrors the contract without a server.
import { isValidPhoneNumber, parsePhoneNumber } from 'libphonenumber-js';
import { ApiError } from '../client.js';

const USER_KEY = 'mh-mock-user';
const HIKES_KEY = 'mh-mock-hikes';
const DELAY_MS = 300;
const MAX_LENGTH = { destination: 100, route: 500, passagePoints: 500 };
const MAX_MEMBER_NAME_LENGTH = 100;
const wait = () => new Promise((resolve) => setTimeout(resolve, DELAY_MS));

function currentUser() {
  const raw = sessionStorage.getItem(USER_KEY);
  return raw ? JSON.parse(raw) : null;
}

function readHikes() {
  const stored = sessionStorage.getItem(HIKES_KEY);
  return stored ? JSON.parse(stored) : [];
}

function saveHikes(hikes) {
  sessionStorage.setItem(HIKES_KEY, JSON.stringify(hikes));
}

/** As the server answers a Hike: no hikerId; partySize null and partyMembers [] when no party was given (MH-23). */
function publicHike(hike) {
  const { hikerId: _hikerId, ...publicFields } = hike;
  return { ...publicFields, partySize: hike.partySize ?? null, partyMembers: hike.partyMembers ?? [] };
}

function demoHikes(userId) {
  const now = new Date();
  const pad = (value) => String(value).padStart(2, '0');
  const localDate = (days, hour, minute) => {
    const date = new Date(now);
    date.setDate(date.getDate() + days);
    date.setHours(hour, minute, 0, 0);
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(hour)}:${pad(minute)}`;
  };
  return [
    {
      id: 1,
      hikerId: userId,
      destination: 'Belvedere delle Marmotte',
      route: 'Out-and-back walk from the hut to the viewpoint.',
      passagePoints: 'Lago Bianco',
      departureAt: localDate(2, 8, 30),
      expectedReturnAt: localDate(2, 12, 0),
      // MH-23: a party of 3, one member known (with a mobile number); the other demo hikes have no party.
      partySize: 3,
      partyMembers: [{ firstName: 'Anna', lastName: 'Bianchi', phone: '+393471234567' }],
      state: 'planned',
      cancelled: false,
      completedAt: null,
      createdAt: new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString(),
    },
    {
      id: 2,
      hikerId: userId,
      destination: "Punta dell'Aquila",
      route: 'Climb from the hut to the summit; the final section is rocky (path EE).',
      passagePoints: 'Belvedere delle Marmotte',
      departureAt: localDate(-1, 7, 0),
      expectedReturnAt: localDate(-1, 15, 0),
      state: 'completed',
      cancelled: false,
      completedAt: new Date(now.getTime() - 60 * 60 * 1000).toISOString(),
      createdAt: new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000).toISOString(),
    },
    {
      id: 3,
      hikerId: userId,
      destination: 'Lago Bianco',
      route: 'Walk down from the hut to the lake and return by the same way.',
      passagePoints: 'Belvedere delle Marmotte',
      departureAt: localDate(-1, 9, 0),
      expectedReturnAt: localDate(0, 18, 0),
      state: 'inProgress',
      cancelled: false,
      completedAt: null,
      createdAt: new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000).toISOString(),
    },
  ];
}

function requiredText(value, field) {
  const text = typeof value === 'string' ? value.trim() : '';
  if (!text) throw new ApiError(400, `${field} is required`);
  if (text.length > MAX_LENGTH[field]) {
    throw new ApiError(400, `${field} must be at most ${MAX_LENGTH[field]} characters`);
  }
  return text;
}

function optionalText(value) {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') throw new ApiError(400, 'passagePoints must be text');
  const text = value.trim();
  if (text.length > MAX_LENGTH.passagePoints) {
    throw new ApiError(400, 'passagePoints must be at most 500 characters');
  }
  return text || null;
}

function memberName(value) {
  const text = typeof value === 'string' ? value.trim() : '';
  if (!text) throw new ApiError(400, 'Each party member needs a first name and a last name');
  if (text.length > MAX_MEMBER_NAME_LENGTH) {
    throw new ApiError(400, `Party member names must be at most ${MAX_MEMBER_NAME_LENGTH} characters`);
  }
  return text;
}

/** A known member (MH-23): first and last name required, mobile number optional, answered in E.164. */
function partyMember(value) {
  const member = value !== null && typeof value === 'object' && !Array.isArray(value) ? value : {};
  const { phone } = member;
  if (phone !== undefined && phone !== null && typeof phone !== 'string') {
    throw new ApiError(400, 'Mobile number is not valid');
  }
  const phoneText = typeof phone === 'string' ? phone.trim() : '';
  if (phoneText && !isValidPhoneNumber(phoneText)) throw new ApiError(400, 'Mobile number is not valid');
  return {
    firstName: memberName(member.firstName),
    lastName: memberName(member.lastName),
    phone: phoneText ? parsePhoneNumber(phoneText).number : null,
  };
}

/** The optional party of POST /api/hikes, with the server's rules and messages (openapi.yaml, MH-23). */
function party(fields) {
  const { partySize = null, partyMembers = [] } = fields;
  if (partySize !== null && !(Number.isInteger(partySize) && partySize >= 1)) {
    throw new ApiError(400, 'partySize must be a whole number of at least 1');
  }
  if (!Array.isArray(partyMembers)) throw new ApiError(400, 'partyMembers must be a list');
  if (partySize === null && partyMembers.length > 0) throw new ApiError(400, 'partyMembers need a partySize');
  if (partySize !== null && partyMembers.length > partySize - 1) {
    throw new ApiError(400, 'Too many party members for the party size');
  }
  return { partySize, partyMembers: partyMembers.map(partyMember) };
}

function isValidDateTime(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value ?? '');
  if (!match) return false;
  const [, yearText, monthText, dayText, hourText, minuteText] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const hour = Number(hourText);
  const minute = Number(minuteText);
  const date = new Date(year, month - 1, day);
  return (
    date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day &&
    hour >= 0 &&
    hour <= 23 &&
    minute >= 0 &&
    minute <= 59
  );
}

function localNow() {
  const now = new Date();
  const pad = (value) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

export async function registerHike(body = {}) {
  await wait();
  const user = currentUser();
  if (!user) throw new ApiError(401, 'You need to log in');
  if (user.role !== 'hiker') throw new ApiError(403, 'Only hikers can register a hike');

  const fields = body !== null && typeof body === 'object' ? body : {};
  const hikeInput = {
    destination: requiredText(fields.destination, 'destination'),
    route: requiredText(fields.route, 'route'),
    passagePoints: optionalText(fields.passagePoints),
    departureAt: fields.departureAt,
    expectedReturnAt: fields.expectedReturnAt,
  };
  if (!isValidDateTime(hikeInput.departureAt)) {
    throw new ApiError(400, 'departureAt must be YYYY-MM-DDTHH:MM');
  }
  if (!isValidDateTime(hikeInput.expectedReturnAt)) {
    throw new ApiError(400, 'expectedReturnAt must be YYYY-MM-DDTHH:MM');
  }

  const now = localNow();
  // PO issue #62: registered before the hike starts (the current minute is refused).
  if (hikeInput.departureAt <= now) throw new ApiError(400, 'The departure must be in the future');
  if (hikeInput.expectedReturnAt <= hikeInput.departureAt) {
    throw new ApiError(400, 'expectedReturnAt must be after departureAt');
  }
  const hikeParty = party(fields);

  let hikes;
  try {
    hikes = readHikes();
  } catch {
    throw new ApiError(0, 'Saved hikes are unavailable in this browser');
  }
  // PO issue #62: no overlap with another not completed hike of the same hiker (touching hikes are fine).
  const overlapping = hikes.some((other) => other.hikerId === user.id && !other.completedAt
    && hikeInput.departureAt < other.expectedReturnAt && other.departureAt < hikeInput.expectedReturnAt);
  if (overlapping) throw new ApiError(409, 'This hike overlaps another of your hikes');
  const createdAt = new Date().toISOString();
  const hike = {
    id: hikes.reduce((max, saved) => Math.max(max, saved.id), 0) + 1,
    ...hikeInput,
    ...hikeParty,
    state: 'planned', // the departure is in the future
    cancelled: false,
    completedAt: null,
    createdAt,
  };
  try {
    saveHikes([...hikes, { ...hike, hikerId: user.id }]);
  } catch {
    throw new ApiError(0, 'Hike could not be saved in this browser');
  }
  return hike;
}

export async function listMyHikes() {
  await wait();
  const user = currentUser();
  if (!user) throw new ApiError(401, 'You need to log in');
  if (user.role !== 'hiker') throw new ApiError(403, 'Only hikers have hikes');

  const stored = sessionStorage.getItem(HIKES_KEY);
  let hikes;
  if (stored === null) {
    hikes = demoHikes(user.id);
    saveHikes(hikes);
  } else {
    try {
      hikes = JSON.parse(stored) ?? [];
    } catch {
      hikes = [];
    }
  }

  const now = localNow();
  return hikes
    .filter((hike) => hike.hikerId === user.id)
    .map((hike) => {
      const state = hike.completedAt
        ? 'completed'
        : hike.departureAt <= now
          ? 'inProgress'
          : 'planned';
      return publicHike({ ...hike, state });
    })
    .sort((a, b) => {
      if (a.state === 'completed' && b.state !== 'completed') return 1;
      if (a.state !== 'completed' && b.state === 'completed') return -1;
      if (a.state === 'completed' && b.state === 'completed') {
        return b.departureAt.localeCompare(a.departureAt) || b.id - a.id;
      }
      return a.departureAt.localeCompare(b.departureAt) || a.id - b.id;
    });
}

export async function completeHike(id) {
  await wait();
  const user = currentUser();
  if (!user) throw new ApiError(401, 'You need to log in');
  if (user.role !== 'hiker') throw new ApiError(403, 'Only hikers can complete a hike');
  if (!/^[1-9]\d*$/.test(String(id))) throw new ApiError(400, 'id must be a positive integer');

  const hikes = readHikes();
  const hike = hikes.find((saved) => saved.id === Number(id) && saved.hikerId === user.id);
  if (!hike) throw new ApiError(404, 'Hike not found'); // also another hiker's
  if (hike.completedAt) throw new ApiError(409, 'The hike is already completed');

  // Completed before its departure: for the PO the hike has been cancelled (MH-22 clarification, PO issue #53).
  const completed = {
    ...hike,
    state: 'completed',
    cancelled: localNow() < hike.departureAt,
    completedAt: new Date().toISOString(),
  };
  saveHikes(hikes.map((saved) => (saved.id === completed.id ? completed : saved)));
  return publicHike(completed);
}

/** PUT /api/hikes/{id}/party (MH-23): the whole party is replaced, only until the hike starts. */
export async function updateHikeParty(id, body) {
  await wait();
  const user = currentUser();
  if (!user) throw new ApiError(401, 'You need to log in');
  if (user.role !== 'hiker') throw new ApiError(403, 'Only hikers can change the party of a hike');
  if (!/^[1-9]\d*$/.test(String(id))) throw new ApiError(400, 'id must be a positive integer');
  const isObject = body !== null && typeof body === 'object' && !Array.isArray(body);
  if (!isObject || !Object.hasOwn(body, 'partySize') || !Object.hasOwn(body, 'partyMembers')) {
    throw new ApiError(400, 'partySize and partyMembers are required');
  }
  const hikeParty = party(body);

  const hikes = readHikes();
  const hike = hikes.find((saved) => saved.id === Number(id) && saved.hikerId === user.id);
  if (!hike) throw new ApiError(404, 'Hike not found'); // also another hiker's
  if (hike.completedAt) throw new ApiError(409, 'The hike is already completed');
  if (hike.departureAt <= localNow()) throw new ApiError(409, 'The hike has already started');

  const updated = { ...hike, ...hikeParty };
  saveHikes(hikes.map((saved) => (saved.id === updated.id ? updated : saved)));
  return publicHike({ ...updated, state: 'planned' });
}
