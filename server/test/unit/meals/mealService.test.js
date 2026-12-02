// MH-11 BT1 – unit tests of services/mealService.js (listMeals) with a fixed clock and the temporary DB of
// setupTestDb.js. The range checks of the query are in dateRange.js (unit tests in test/unit/dateRange.test.js)
// and the HTTP side in test/integration/mealsApi.test.js.
import { beforeEach, describe, expect, it } from 'vitest';
import { setNow } from '../../../src/clock.js';
import { getDb } from '../../../src/dao/db.js';
import * as slotDao from '../../../src/dao/slotDao.js';
import { listMeals } from '../../../src/services/mealService.js';
import { clearDb, createSlot, fillSlot } from '../../helpers/bookingApi.js';
import { useFixedClock } from '../../helpers/fixedClock.js';

// "Now" for every test: Monday 2 Nov 2026, 10:00 in the hut.
const TODAY = '2026-11-02';
const TOMORROW = '2026-11-03';
useFixedClock(`${TODAY}T10:00`);

beforeEach(async () => {
  await clearDb();
});

describe('listMeals', () => {
  it('maps each open slot of the range to a Meal: times, label, past, bookingState and menu, no tables or status', async () => {
    const lunch = await createSlot({ date: TOMORROW, startTime: '12:00', endTime: '14:00', label: 'Lunch' });
    await slotDao.setMenu(await getDb(), lunch.id, 'Polenta');
    const dinner = await createSlot({ date: TOMORROW, label: 'Dinner' });

    await expect(listMeals(TODAY, TOMORROW)).resolves.toEqual([
      {
        id: lunch.id,
        date: TOMORROW,
        startTime: '12:00',
        endTime: '14:00',
        label: 'Lunch',
        past: false,
        bookingState: 'bookable',
        menu: 'Polenta',
      },
      {
        id: dinner.id,
        date: TOMORROW,
        startTime: '19:00',
        endTime: '20:30',
        label: 'Dinner',
        past: false,
        bookingState: 'bookable',
        menu: null,
      },
    ]);
  });

  it('leaves out the closed slots and the slots outside the range', async () => {
    await createSlot({ date: TOMORROW, label: 'Closed', status: 'closed' });
    await createSlot({ date: '2026-11-05', label: 'Outside' });
    const open = await createSlot({ date: TOMORROW, startTime: '12:00', endTime: '14:00', label: 'Open' });

    await expect(listMeals(TODAY, '2026-11-04')).resolves.toEqual([expect.objectContaining({ id: open.id })]);
  });

  it('computes past from the clock: the same slot becomes past when its start time arrives', async () => {
    await createSlot({ date: TODAY, startTime: '12:00', endTime: '14:00', label: 'Lunch' });

    await expect(listMeals(TODAY, TODAY)).resolves.toEqual([expect.objectContaining({ past: false })]);
    setNow(`${TODAY}T12:00`);
    await expect(listMeals(TODAY, TODAY)).resolves.toEqual([expect.objectContaining({ past: true })]);
  });

  it('gives bookingState full when every seat is booked', async () => {
    await fillSlot(await createSlot({ date: TOMORROW, seats: [4, 2] }));

    await expect(listMeals(TOMORROW, TOMORROW)).resolves.toEqual([
      expect.objectContaining({ past: false, bookingState: 'full' }),
    ]);
  });

  it('gives bookingState tooLate less than 2 hours before the start; exactly 2 hours before is still bookable', async () => {
    // now = 10:00: 11:59 starts in 1 h 59, 12:00 is exactly 2 h away.
    await createSlot({ date: TODAY, startTime: '11:59', endTime: '13:00', label: 'Soon' });
    await createSlot({ date: TODAY, startTime: '12:00', endTime: '14:00', label: 'At the limit' });

    const meals = await listMeals(TODAY, TODAY);

    expect(meals.map(({ label, past, bookingState }) => [label, past, bookingState])).toEqual([
      ['Soon', false, 'tooLate'],
      ['At the limit', false, 'bookable'],
    ]);
  });

  it('gives a started or past meal past: true and bookingState tooLate', async () => {
    await createSlot({ date: '2026-11-01', label: 'Yesterday' });
    await createSlot({ date: TODAY, startTime: '10:00', endTime: '11:00', label: 'Starting now' });

    const meals = await listMeals('2026-11-01', TODAY);

    expect(meals.map(({ past, bookingState }) => [past, bookingState])).toEqual([
      [true, 'tooLate'],
      [true, 'tooLate'],
    ]);
  });

  it('gives tooLate, not full, to a full meal starting within 2 hours (tooLate wins)', async () => {
    await fillSlot(await createSlot({ date: TODAY, startTime: '11:00', endTime: '12:00', seats: [4] }));

    await expect(listMeals(TODAY, TODAY)).resolves.toEqual([expect.objectContaining({ bookingState: 'tooLate' })]);
  });

  it('gives an empty list when the range has no open slots', async () => {
    await expect(listMeals('2026-12-01', '2026-12-31')).resolves.toEqual([]);
  });
});
