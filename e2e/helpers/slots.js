// Slot and login helpers shared by the story E2E tests (staffReservation, passwordRecovery, staffUntilStart).
import { expect } from '@playwright/test';

/** Logs `request` (page.request or an API context) in through the API: the session cookie stays there. */
export async function logInByApi(request, email, password) {
  const res = await request.post('/api/auth/login', { data: { email, password } });
  expect(res.ok(), await res.text()).toBe(true);
}

/**
 * Creates a slot as the employee logged in on `request` (POST /api/slots) and returns it (with its id).
 * Each spec uses times of its own, one per project, so the desktop and phone runs (same database) never meet.
 */
export async function createSlot(request, { date, startTime, endTime, label, tables }) {
  const created = await request.post('/api/slots', { data: { date, startTime, endTime, label, tables } });
  expect(created.status(), await created.text()).toBe(201);
  return created.json();
}

/** The slot's text in the time menus, e.g. "Brunch, 11:00 – 11:30". */
export const slotOptionText = ({ label, startTime, endTime }) => `${label}, ${startTime} – ${endTime}`;
