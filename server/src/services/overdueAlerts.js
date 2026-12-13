// MH-24 BE2 – overdue notifications to the warden (openapi.yaml 0.4.0, "Overdue hikers"). Every minute the server
// looks at the active hikes with now() of clock.js and emails every warden account about each overdue hike whose
// current level (2, 3, 4, 5, 6 hours late) was not emailed yet: one email per level, saved in overdue_alerts.
// Nothing after the level 6 email, nothing after the safe arrival (a completed hike is not active): that one sends
// the "hiker returned" email (hikeService.completeHike, PO issue #69).
// After a downtime of the server only the current level is emailed; the levels missed meanwhile are recorded too,
// without an email (PO issue #52). A level is recorded only after its email was sent: if sending fails nothing is
// recorded, the error is logged and the email is tried again at the next check. With more wardens, the level is recorded
// when at least one got it and only the others are tried again (PR #128, Yaël's review).
import { now } from '../clock.js';
import { getDb } from '../dao/db.js';
import * as hikeDao from '../dao/hikeDao.js';
import { withTransaction } from '../dao/transaction.js';
import * as userDao from '../dao/userDao.js';
import { emailWardens, hikerReturned } from '../notifications/notifier.js';
import { overdueHikerEmail } from '../notifications/templates/overdueHiker.js';
import { FIRST_OVERDUE_LEVEL, LAST_OVERDUE_LEVEL, localDateTime, overdueOf } from './hikeService.js';

export const CHECK_EVERY_MS = 60 * 1000;

// Hike id -> { hoursLate, wardens }: the wardens whose last email about that hike failed. They are tried again until the
// next hour. Kept in memory: after a restart they get the next level.
let failedEmails = new Map();

const isNewLevel = (overdue) => overdue.level > (overdue.lastEmailedLevel ?? 0);

/** The wardens to try again for a level already recorded: the ones whose email failed within this same hour. */
function wardensToRetry(failed, overdue) {
  return failed?.hoursLate === overdue.hoursLate ? failed.wardens : [];
}

/** True when the hike was not completed yet, read again: the emails of a check can take a while. */
async function stillActive(db, hikeId) {
  const hike = await hikeDao.findById(db, hikeId);
  return Boolean(hike) && !hike.completedAt;
}

/**
 * One check: emails the warden about every overdue hike whose current level was not emailed yet.
 * @returns {Promise<number>} how many hikes were emailed now
 */
export async function checkOverdueHikes() {
  const current = now();
  const db = await getDb();
  const previousFailed = failedEmails;
  failedEmails = new Map();
  const due = (await hikeDao.findActive(db, localDateTime(current)))
    .map((hike) => ({ hike, overdue: overdueOf(hike, current) }))
    .filter(({ overdue }) => overdue)
    .map(({ hike, overdue }) => ({ hike, overdue, retryTo: wardensToRetry(previousFailed.get(hike.id), overdue) }))
    .filter(({ overdue, retryTo }) => isNewLevel(overdue) || retryTo.length > 0);
  if (due.length === 0) return 0;

  const wardens = await userDao.findWardenEmails(db);
  if (wardens.length === 0) {
    console.error(`${due.length} overdue hike(s) but no warden account to email`);
    return 0;
  }

  let emailed = 0;
  for (const { hike, overdue, retryTo } of due) {
    if (!(await stillActive(db, hike.id))) continue;
    const recipients = isNewLevel(overdue) ? wardens : wardens.filter((address) => retryTo.includes(address));
    const email = overdueHikerEmail(hike, overdue, LAST_OVERDUE_LEVEL);
    const delivered = await emailWardens(recipients, email, `Overdue (hike ${hike.id}, level ${overdue.level})`);
    if (delivered.length < recipients.length) {
      const missing = recipients.filter((address) => !delivered.includes(address));
      failedEmails.set(hike.id, { hoursLate: overdue.hoursLate, wardens: missing });
    }
    if (delivered.length > 0) {
      await recordAlert(db, hike, overdue, current, delivered);
      emailed++;
    }
  }
  return emailed;
}

/**
 * Records the level just emailed. If the hiker confirmed the safe arrival while the email was being sent, completeHike
 * could not know about it: the wardens who got it get the "hiker returned" email from here, after it.
 */
async function recordAlert(db, hike, overdue, current, delivered) {
  // In a transaction: on the shared connection, a write outside one could be undone by another request's rollback
  // (transaction.js) and the email sent twice. completeHike has its own, so each one sees what the other has saved.
  const saved = await withTransaction(db, async (transactionDb) => {
    // The current level and the ones missed during a downtime (PO #52); a level already there is kept as it is.
    for (let level = FIRST_OVERDUE_LEVEL; level <= overdue.level; level++) {
      await hikeDao.recordOverdueAlert(transactionDb, hike.id, level, current.toISOString());
    }
    return hikeDao.findById(transactionDb, hike.id);
  });
  if (saved.completedAt) {
    await hikerReturned(saved, hike.hiker, localDateTime(new Date(saved.completedAt)), delivered);
  }
}

/**
 * Starts the check: once now (it catches up after a downtime) and then every `everyMs`. A check never overlaps the
 * previous one (a slow SMTP server could otherwise send the same level twice) and its errors are logged, so the
 * server keeps running. The timer does not keep the process alive.
 * @returns {() => Promise<void>} stops the checks and waits for the one in progress, if any (before closing the
 *   database at shutdown; tests)
 */
export function startOverdueChecks(everyMs = CHECK_EVERY_MS) {
  let inProgress = null;
  const run = () => {
    inProgress ??= checkOverdueHikes()
      .catch((err) => console.error('Overdue check failed:', err))
      .finally(() => {
        inProgress = null;
      });
    return inProgress;
  };
  run();
  const timer = setInterval(run, everyMs);
  timer.unref();
  return async () => {
    clearInterval(timer);
    await inProgress;
  };
}
