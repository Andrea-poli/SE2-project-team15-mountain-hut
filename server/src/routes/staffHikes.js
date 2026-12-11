// /api/staff/hikes – hikes seen by the staff (openapi.yaml tag staff): the hikers on a hike now (MH-21 BE1) and the
// overdue ones (MH-24 BE1).
import { Router } from 'express';
import { requireRole } from '../middleware/auth.js';
import { listActiveHikes, listOverdueHikes } from '../services/hikeService.js';

const router = Router();

// GET /api/staff/hikes/active → 200 [ActiveHike] | 401 | 403 (hikers)
// Hikes in progress, also after their expected return, with the hiker's contact details and the overdue data;
// earliest expected return first.
router.get('/active', requireRole(['employee'], 'Staff only'), async (req, res) => {
  res.json(await listActiveHikes());
});

// GET /api/staff/hikes/overdue → 200 [ActiveHike] | 401 | 403 (hikers)
// The active hikes 2 hours or more after their expected return (popup of every staff page, MH-24); no email sent.
router.get('/overdue', requireRole(['employee'], 'Staff only'), async (req, res) => {
  res.json(await listOverdueHikes());
});

export default router;
