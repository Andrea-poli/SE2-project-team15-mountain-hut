// /api/hikes – hikes registered by hikers (openapi.yaml tag hikes): register a hike (MH-20 BE1), the hiker's own
// hikes (MH-20 BE2), completing a hike: safe arrival or cancellation (MH-22 BE1), the party of a hike (MH-23 BE1).
import { Router } from 'express';
import { BadRequest } from '../errors.js';
import { requireRole } from '../middleware/auth.js';
import { completeHike, listMyHikes, registerHike, updateParty } from '../services/hikeService.js';

const router = Router();

// GET /api/hikes → 200 [Hike] | 401 | 403 (staff: they have no hikes of their own)
// The logged-in hiker's hikes, each with its state: planned and in progress first, then completed.
router.get('/', requireRole(['hiker'], 'Only hikers have hikes'), async (req, res) => {
  res.json(await listMyHikes(req.user));
});

// POST /api/hikes {destination, route, passagePoints?, departureAt, expectedReturnAt, partySize?, partyMembers?}
//   → 201 Hike | 400 | 401 | 403 | 409 overlap
// Hikers only (staff have no hikes of their own). No Location header (openapi.yaml).
router.post('/', requireRole(['hiker'], 'Only hikers can register a hike'), async (req, res) => {
  res.status(201).json(await registerHike(req.user, req.body));
});

// POST /api/hikes/:id/complete → 200 Hike (completed) | 400 | 401 | 403 | 404 | 409 already completed
// Owner only: another hiker's hike gets 404, as an unknown one. From planned it means cancelled (`cancelled: true`).
router.post('/:id/complete', requireRole(['hiker'], 'Only hikers can complete a hike'), async (req, res) => {
  if (!/^[1-9]\d*$/.test(req.params.id)) throw new BadRequest('id must be a positive integer');
  res.json(await completeHike(req.user, Number(req.params.id)));
});

// PUT /api/hikes/:id/party {partySize, partyMembers} → 200 Hike | 400 | 401 | 403 | 404 | 409 already started
// Owner only, as complete. Replaces the whole party until the departure (MH-23 clarification).
router.put('/:id/party', requireRole(['hiker'], 'Only hikers can change the party of a hike'), async (req, res) => {
  if (!/^[1-9]\d*$/.test(req.params.id)) throw new BadRequest('id must be a positive integer');
  res.json(await updateParty(req.user, Number(req.params.id), req.body));
});

export default router;
