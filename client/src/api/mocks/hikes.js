// Mock of POST /api/hikes (VITE_USE_MOCKS=true): mirrors the contract without a server.
import { ApiError } from '../client.js';

const USER_KEY = 'mh-mock-user';
const HIKES_KEY = 'mh-mock-hikes';
const DELAY_MS = 300;
const MAX_LENGTH = { destination: 100, route: 500, passagePoints: 500 };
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
  if (hikeInput.departureAt < now) throw new ApiError(400, 'The departure cannot be in the past');
  if (hikeInput.expectedReturnAt <= hikeInput.departureAt) {
    throw new ApiError(400, 'expectedReturnAt must be after departureAt');
  }

  let hikes;
  try {
    hikes = readHikes();
  } catch {
    throw new ApiError(0, 'Saved hikes are unavailable in this browser');
  }
  const createdAt = new Date().toISOString();
  const hike = {
    id: hikes.reduce((max, saved) => Math.max(max, saved.id), 0) + 1,
    ...hikeInput,
    state: hikeInput.departureAt <= now ? 'inProgress' : 'planned',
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
