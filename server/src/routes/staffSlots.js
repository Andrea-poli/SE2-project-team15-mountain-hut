// /api/staff/slots – the reservations of a slot, for the staff slot page (MH-13 BE1).
// Employee and warden only. The rules are in services/staffSlotBookingService.js.
import { Router } from 'express';
import { BadRequest } from '../errors.js';
import { requireRole } from '../middleware/auth.js';
import { listSlotBookings } from '../services/staffSlotBookingService.js';

const router = Router();

function slotId(req) {
  if (!/^[1-9]\d*$/.test(req.params.id) || !Number.isSafeInteger(Number(req.params.id))) {
    throw new BadRequest('id must be a positive integer');
  }
  return Number(req.params.id);
}

// GET /api/staff/slots/:id/bookings → 200 SlotBookings | 400 | 401 | 403 | 404
router.get('/:id/bookings', requireRole(['employee'], 'Staff only'), async (req, res) => {
  res.json(await listSlotBookings(slotId(req)));
});

export default router;
