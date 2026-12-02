// /api/public/slots – the open slots of a day, for the SlotPicker (MH-01 BE2, shared with MH-04).
// Public: no login. Seat counts are never shown, only bookingState, which depends on the role: staff (employee,
// warden) can book until the slot starts (MH-07), hikers and guests up to 2 h before (MH-01).
import { Router } from 'express';
import { now } from '../clock.js';
import { getDb } from '../dao/db.js';
import { isValidDate } from '../dateRange.js';
import * as slotDao from '../dao/slotDao.js';
import { BadRequest } from '../errors.js';
import { hasRole } from '../middleware/auth.js';
import { bookingState } from '../services/availability.js';

const router = Router();

// GET /api/public/slots?date=YYYY-MM-DD → 200 [{ id, label, startTime, endTime, bookingState }] | 400
// Every open slot of the day, ordered by start time; closed slots are not listed.
router.get('/', async (req, res) => {
  const { date } = req.query;
  if (!isValidDate(date)) throw new BadRequest('date must be YYYY-MM-DD');

  const db = await getDb();
  const at = now();
  const role = { staff: hasRole(req.user, ['employee']) };
  const slots = (await slotDao.findByDate(db, date)).filter((slot) => slot.status === 'open');
  const result = [];
  for (const slot of slots) {
    const { id, label, startTime, endTime } = slot;
    result.push({ id, label, startTime, endTime, bookingState: await bookingState(db, slot, at, role) });
  }
  res.json(result);
});

export default router;
