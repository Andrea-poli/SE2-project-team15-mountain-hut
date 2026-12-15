// MH-24 FE1 – what the staff popups show, from GET /api/staff/hikes/overdue: read at mount, then every minute.
// - Overdue (FE1): the overdue hikes not dismissed at their current level. "Dismiss" hides a hike until its
//   overdue.level grows (openapi.yaml, "Overdue hikers"); the hikes dismissed before are only counted.
// - Back safely (FE1): the overdue hikes whose hiker has confirmed the safe arrival, each shown once.
// Kept in sessionStorage per user, so a reload keeps the dismissals and the returns not seen yet; another staff
// member on the same computer starts empty (the layout forgets a user's notices at logout). A new tab starts empty
// too, and shows every overdue hike again: intended. A failed read changes nothing.
// After every applied read but the first one after mount, the window gets OVERDUE_READ_EVENT, so a page showing the
// hikes (Active hikes) reads them again on the same timer, once a minute.
import { useCallback, useEffect, useState } from 'react';
import { listOverdueHikes } from '../api/staff.js';

const READ_EVERY_MS = 60_000;
export const OVERDUE_READ_EVENT = 'mh-overdue-read';
const EMPTY = { dismissed: {}, previous: [], returned: [] };

const storageKey = (userId) => `mh-overdue-${userId}`;

// sessionStorage may be unavailable (private mode, blocked storage): then the notices last until reload.
function load(userId) {
  try {
    const saved = JSON.parse(sessionStorage.getItem(storageKey(userId)));
    return saved ? { ...EMPTY, ...saved } : EMPTY;
  } catch {
    return EMPTY;
  }
}

function save(userId, notices) {
  try {
    sessionStorage.setItem(storageKey(userId), JSON.stringify(notices));
  } catch {
    // keep them in memory only
  }
}

/** Forgets the notices of a user (at logout). */
export function forgetOverdueNotices(userId) {
  try {
    sessionStorage.removeItem(storageKey(userId));
  } catch {
    // nothing was saved
  }
}

// Only what the popups say: the hiker's contacts stay out of the storage.
function brief({ id, destination, expectedReturnAt, partySize, hiker, overdue }) {
  const { firstName, lastName } = hiker;
  return { id, destination, expectedReturnAt, partySize, hiker: { firstName, lastName }, overdue };
}

// The overdue hikes not dismissed at their current level.
const unseen = ({ previous, dismissed }) => previous.filter((hike) => (dismissed[hike.id] ?? 0) < hike.overdue.level);

/**
 * The notices after a read that worked: `hikes` is the new overdue list.
 * Why a hike missing from the list is a safe arrival: an overdue hike leaves /overdue only when it stops being
 * active, and an active hike stops only when its hiker confirms the safe arrival (it stays overdue after 6 hours,
 * a started hike cannot be cancelled and hikes are never deleted). Only the hikes the warden was emailed about
 * (lastEmailedLevel not null) give a "back safely" notice: for the others nobody was alerted.
 */
function afterRead(notices, hikes) {
  const ids = new Set(hikes.map((hike) => hike.id));
  const back = notices.previous.filter(
    (hike) =>
      hike.overdue.lastEmailedLevel !== null &&
      !ids.has(hike.id) &&
      !notices.returned.some((returned) => returned.id === hike.id),
  );
  // A hike that is no longer overdue needs no dismissal any more.
  const dismissed = Object.fromEntries(Object.entries(notices.dismissed).filter(([id]) => ids.has(Number(id))));
  return { dismissed, previous: hikes.map(brief), returned: [...notices.returned, ...back] };
}

/**
 * The notices of a staff member (`userId`): `returned` (back safely, not acknowledged yet), `overdue` (not dismissed
 * at their level) and `othersCount` (overdue, already dismissed). `dismiss()` hides the overdue ones until their
 * level grows; `acknowledgeReturns()` closes the returns for good.
 */
export function useOverdueNotices(userId) {
  const [notices, setNotices] = useState(() => load(userId));

  useEffect(() => save(userId, notices), [userId, notices]);

  useEffect(() => {
    let cancelled = false; // after logout (or unmount) a late answer is dropped, so nothing is saved again
    // Each read gets the next number and only an answer newer than the last one applied is used: an older answer
    // arriving after a newer one would bring back a hike that has already returned, and its "back safely" notice
    // would be shown twice.
    let lastSent = 0;
    let lastApplied = 0;
    // No event for the first applied read: a page reads its own list when it opens.
    let firstApplied = true;
    function read() {
      lastSent += 1;
      const sequence = lastSent;
      listOverdueHikes().then(
        (hikes) => {
          if (cancelled || sequence <= lastApplied) return;
          lastApplied = sequence;
          setNotices((current) => afterRead(current, hikes));
          if (!firstApplied) window.dispatchEvent(new Event(OVERDUE_READ_EVENT));
          firstApplied = false;
        },
        // A failed read keeps the last notices, silently: a hike is never taken for back because of an error.
        () => {},
      );
    }
    read();
    const timer = setInterval(read, READ_EVERY_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);

  const dismiss = useCallback(
    () =>
      setNotices((current) => ({
        ...current,
        dismissed: {
          ...current.dismissed,
          ...Object.fromEntries(unseen(current).map((hike) => [hike.id, hike.overdue.level])),
        },
      })),
    [],
  );

  const acknowledgeReturns = useCallback(() => setNotices((current) => ({ ...current, returned: [] })), []);

  const overdue = unseen(notices);
  return {
    returned: notices.returned,
    overdue,
    othersCount: notices.previous.length - overdue.length,
    dismiss,
    acknowledgeReturns,
  };
}
