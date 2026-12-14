// /api/staff/bookings - book a slot for an existing, new, or temporary hiker (MH-07); change a reservation (MH-13 BE2).
import { Router } from 'express';
import { BadRequest } from '../errors.js';
import { requireRole } from '../middleware/auth.js';
import { createStaffBooking } from '../services/staffBookingService.js';
import { changeStaffBooking } from '../services/staffSlotBookingService.js';

const router = Router();

router.post('/', requireRole(['employee'], 'Staff only'), async (req, res) => {
  const booking = await createStaffBooking(req.body);
  return res.status(201).location(`/api/bookings/${booking.id}`).json(booking);
});

// PATCH /api/staff/bookings/:id { slotId?, partySize?, requirements? } → 200 StaffSlotBooking | 400 | 401 | 403 | 404 | 409
// The booking of any hiker, until its slot starts (MH-13 BE2, PO issue #60); the rules are in staffSlotBookingService.js.
router.patch('/:id', requireRole(['employee'], 'Staff only'), async (req, res) => {
  if (!/^[1-9]\d*$/.test(req.params.id) || !Number.isSafeInteger(Number(req.params.id))) {
    throw new BadRequest('id must be a positive integer');
  }
  res.json(await changeStaffBooking(Number(req.params.id), req.body));
});

export default router;
