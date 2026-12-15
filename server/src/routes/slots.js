// /api/slots – (MH-02) list and create slots with their tables, (MH-09) copy a week (employee, warden).
// Every Slot answer has its occupancy (MH-12): bookedSeats and freeSeats for the slot and for each table.
import { Router } from 'express';
import { getDb } from '../dao/db.js';
import { isValidDate, validateDateRange } from '../dateRange.js';
import * as slotDao from '../dao/slotDao.js';
import { requireRole } from '../middleware/auth.js';
import { BadRequest } from '../errors.js';
import {
  copyWeek,
  createSlot,
  hasStarted,
  listPreviousMenus,
  setSlotMenu,
  withOccupancy,
} from '../services/slotService.js';

const router = Router();

const isValidTime = (time) => {
  if (typeof time !== 'string' || !/^\d{2}:\d{2}$/.test(time)) return false;
  const [hours, minutes] = time.split(':').map(Number);
  return hours < 24 && minutes < 60;
};

function validateNewSlotBody(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new BadRequest('Slot details are required');
  }
  if (!isValidDate(body.date)) throw new BadRequest('date must be a valid calendar date');
  if (!isValidTime(body.startTime) || !isValidTime(body.endTime)) {
    throw new BadRequest('startTime and endTime must be valid times');
  }
  if (typeof body.label !== 'string' || body.label.trim() === '') {
    throw new BadRequest('label is required');
  }
}

function naturalTableOrder(tables) {
  return [...tables].sort(
    (left, right) =>
      left.name.localeCompare(right.name, undefined, { numeric: true, sensitivity: 'base' }) || left.id - right.id,
  );
}

/** The Slot of the contract: occupancy (MH-12), past, tables in natural name order. Same order as `slots`. */
async function slotsResponse(slots) {
  return (await withOccupancy(slots)).map((slot) => ({
    ...slot,
    past: hasStarted(slot),
    tables: naturalTableOrder(slot.tables),
  }));
}

async function slotResponse(slot) {
  const [response] = await slotsResponse([slot]);
  return response;
}

// GET /api/slots?from=YYYY-MM-DD&to=YYYY-MM-DD → 200 [Slot] | 400
// Employee/warden only; inclusive range up to 31 days, ordered by date/start time and natural table name.
router.get('/', requireRole(['employee'], 'Staff only'), async (req, res) => {
  const { from, to } = req.query;
  validateDateRange(from, to);

  const slots = await slotDao.findInRange(await getDb(), from, to);
  return res.json(await slotsResponse(slots));
});

// POST /api/slots { date, startTime, endTime, label, tables, menu? } → 201 Slot | 400 | 409
// Employee/warden only; creates a slot with tables, and with its menu when given (issue #123)
router.post('/', requireRole(['employee'], 'Staff only'), async (req, res) => {
  validateNewSlotBody(req.body);

  const slot = await createSlot(req.body);
  return res.status(201).json(await slotResponse(slot));
});

// POST /api/slots/copy-week { sourceWeek, targetWeek }
//   → 201 { created: [Slot], replaced: [Slot], skipped: [{ date, startTime, endTime, label, reason }] }
//   | 400 (invalid dates, same week) | 401 | 403 | 409 (the target week has bookings)
// Employee/warden only (MH-09); sourceWeek and targetWeek are any date of the two weeks.
router.post('/copy-week', requireRole(['employee'], 'Staff only'), async (req, res) => {
  const { sourceWeek, targetWeek } = req.body ?? {};
  if (!isValidDate(sourceWeek)) throw new BadRequest('sourceWeek must be a valid calendar date');
  if (!isValidDate(targetWeek)) throw new BadRequest('targetWeek must be a valid calendar date');

  const { created, replaced, skipped } = await copyWeek(sourceWeek, targetWeek);
  return res.status(201).json({
    created: await slotsResponse(created),
    replaced: await slotsResponse(replaced), // deleted, so no seats are booked any more
    skipped,
  });
});

// PUT /api/slots/:id/menu { menu } → 200 Slot | 400 | 401 | 403 | 404 | 409
// Employee/warden only; null or blank text clears the menu.
router.put('/:id/menu', requireRole(['employee'], 'Staff only'), async (req, res) => {
  if (!/^[1-9]\d*$/.test(req.params.id) || !Number.isSafeInteger(Number(req.params.id))) {
    throw new BadRequest('id must be a positive integer');
  }

  const slot = await setSlotMenu(Number(req.params.id), req.body?.menu);
  return res.json(await slotResponse(slot));
});

// GET /api/slots/menus?q=... → 200 [PreviousMenu] | 400 | 401 | 403
// Employee/warden only; menus are unique, latest slot first, at most 20.
router.get('/menus', requireRole(['employee'], 'Staff only'), async (req, res) => {
  return res.json(await listPreviousMenus(req.query.q));
});

export default router;
