// Mock of GET /api/public/meals (VITE_USE_MOCKS=true): meals of this week and next week, so the page
// shows past meals, a day with many meals, and menus written or not. Only loaded through a dynamic import in
// api/meals.js.
import { ApiError } from '../client.js';
import { addDays, startOfWeek, toLocalIsoDate } from '../../utils/format.js';

const DELAY_MS = 300;
const wait = () => new Promise((resolve) => setTimeout(resolve, DELAY_MS));

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_RANGE_DAYS = 31;
const BOOKING_DEADLINE_MS = 2 * 60 * 60 * 1000; // closed less than 2 h before the start (PO, MH-01)

const POLENTA = '**Polenta** with mushrooms\n- Soup of the day\n  - vegetarian on request\n- *Apple strudel*';
const DINNER = 'Tonight:\n- Barley soup\n- **Venison stew** with polenta\n- Blueberry tart';

// day: 0 = Monday of this week, 7 = Monday of next week (Tuesday of next week has five meals).
// full: every seat booked (bookingState 'full' unless it is already tooLate).
const MEALS = [
  { day: 1, startTime: '12:00', endTime: '14:00', label: 'Lunch', menu: POLENTA },
  { day: 1, startTime: '19:00', endTime: '20:30', label: 'Dinner - 1st turn', menu: null, full: true },
  { day: 4, startTime: '19:00', endTime: '20:30', label: 'Dinner', menu: DINNER },
  { day: 7, startTime: '08:00', endTime: '09:30', label: 'Breakfast', menu: null },
  { day: 7, startTime: '12:00', endTime: '14:00', label: 'Mountain lunch - first sitting', menu: POLENTA },
  { day: 8, startTime: '07:30', endTime: '09:00', label: 'Breakfast', menu: '- Bread, butter and jam\n- Yogurt' },
  { day: 8, startTime: '12:00', endTime: '13:00', label: 'Lunch - 1st turn', menu: POLENTA },
  { day: 8, startTime: '13:15', endTime: '14:15', label: 'Lunch - 2nd turn', menu: null },
  { day: 8, startTime: '19:00', endTime: '20:30', label: 'Dinner - 1st turn', menu: DINNER, full: true },
  { day: 8, startTime: '21:00', endTime: '22:30', label: 'Dinner - 2nd turn', menu: null },
  { day: 10, startTime: '19:00', endTime: '20:30', label: 'Dinner', menu: null, full: true },
  { day: 13, startTime: '12:00', endTime: '14:00', label: 'Sunday lunch', menu: 'Chef\'s choice: *ask the staff*' },
];

function isValidDate(value) {
  if (!DATE_RE.test(value ?? '')) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

export async function listMeals(from, to) {
  await wait();
  if (!isValidDate(from) || !isValidDate(to)) throw new ApiError(400, 'from and to must be valid dates (YYYY-MM-DD)');
  if (to < from) throw new ApiError(400, 'to cannot be before from');
  // Rounded: a day can last 23 or 25 hours when the clocks change.
  const days = Math.round((new Date(`${to}T00:00:00`) - new Date(`${from}T00:00:00`)) / 86_400_000) + 1;
  if (days > MAX_RANGE_DAYS) throw new ApiError(400, 'The range cannot exceed 31 days');

  const now = Date.now();
  const monday = startOfWeek(new Date(now));
  return MEALS.map(({ day, full = false, ...meal }, index) => {
    const startDay = addDays(monday, day);
    const [hours, minutes] = meal.startTime.split(':').map(Number);
    const start = new Date(startDay.getFullYear(), startDay.getMonth(), startDay.getDate(), hours, minutes).getTime();
    // tooLate wins over full, as on the server (services/availability.js).
    let bookingState = full ? 'full' : 'bookable';
    if (start - now < BOOKING_DEADLINE_MS) bookingState = 'tooLate';
    return { id: index + 1, date: toLocalIsoDate(startDay), ...meal, past: start <= now, bookingState };
  }).filter((meal) => meal.date >= from && meal.date <= to);
}
