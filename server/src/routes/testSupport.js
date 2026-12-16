// /api/test – routes for automated tests only (read captured emails, move the clock).
// Mounted only when NODE_ENV is test or e2e
// Owner: MH-03 BE1 Booking confirmation email. Empty router mounted by app.js – fill it, do not edit app.js.
import { Router } from 'express';
import { parseLocalDateTime, resetNow, setNow } from '../clock.js';
import { capturedEmails, clearCapturedEmails } from '../notifications/mailer.js';
import { checkOverdueHikes } from '../services/overdueAlerts.js';

const router = Router();

// GET /api/test/emails?recipient= – emails captured by the test mailer, oldest first (openapi: listCapturedEmails).
router.get('/emails', (req, res) => {
  const { recipient } = req.query;
  res.json(capturedEmails(typeof recipient === 'string' && recipient ? recipient : undefined));
});

// DELETE /api/test/emails – empties the captured mailbox, so each E2E test starts clean.
router.delete('/emails', (req, res) => {
  clearCapturedEmails();
  res.status(204).end();
});

// PUT /api/test/now – moves the server clock, so an E2E test can let hours pass (openapi: setTestNow, MH-24 FT1):
// { now: 'YYYY-MM-DDTHH:mm' } in hut time, or { now: null } to go back to FAKE_NOW (or the real time). Then the
// overdue check runs once, as the check of every minute would at that time.
router.put('/now', async (req, res) => {
  const value = req.body?.now;
  if (value === null) {
    resetNow();
  } else {
    const { date, error } = parseLocalDateTime(value);
    if (error) return res.status(400).json({ error: 'now must be YYYY-MM-DDTHH:mm in hut time, or null' });
    setNow(date);
  }
  await checkOverdueHikes();
  res.status(204).end();
});

export default router;
