// MH-24 BE2 – overdue notifications to the warden (openapi.yaml 0.4.0, "Overdue hikers"). Every minute the server
// looks at the active hikes with now() of clock.js and emails every warden account about each overdue hike whose
// current level (2, 3, 4, 5, 6 hours late) was not emailed yet: one email per level, saved in overdue_alerts.
// Nothing after the level 6 email, nothing after the safe arrival (a completed hike is not active): that one sends
// the "hiker returned" email (hikeService.completeHike, PO issue #69).
// After a downtime of the server only the current level is emailed; the levels missed meanwhile are recorded too,
// without an email (PO issue #52). A level is recorded only after its email was sent: if sending fails nothing is
// recorded, the error is logged and the email is tried again at the next check.
import { now } from '../clock.js';
import { getDb } from '../dao/db.js';
import * as hikeDao from '../dao/hikeDao.js';
import { withTransaction } from '../dao/transaction.js';
import * as userDao from '../dao/userDao.js';
import { emailWardens } from '../notifications/notifier.js';
import { overdueHikerEmail } from '../notifications/templates/overdueHiker.js';
import { FIRST_OVERDUE_LEVEL, LAST_OVERDUE_LEVEL, localDateTime, overdueOf } from './hikeService.js';

export const CHECK_EVERY_MS = 60 * 1000;

/**
 * One check: emails the warden about every overdue hike whose current level was not emailed yet.
 * @returns {Promise<number>} how many hikes were emailed now
 */
export async function checkOverdueHikes() {
  const current = now();
  const db = await getDb();
  const due = (await hikeDao.findActive(db, localDateTime(current)))
    .map((hike) => ({ hike, overdue: overdueOf(hike, current) }))
    .filter(({ overdue }) => overdue && overdue.level > (overdue.lastEmailedLevel ?? 0));
  if (due.length === 0) return 0;

  const wardens = await userDao.findWardenEmails(db);
  if (wardens.length === 0) {
    console.error(`${due.length} overdue hike(s) but no warden account to email`);
    return 0;
  }

  let emailed = 0;
  const recordedAt = current.toISOString();
  for (const { hike, overdue } of due) {
    const email = overdueHikerEmail(hike, overdue, LAST_OVERDUE_LEVEL);
    // One warden who got it is enough to record the level: lastEmailedLevel is always a level really emailed.
    if (await emailWardens(wardens, email, `Overdue (hike ${hike.id}, level ${overdue.level})`)) {
      // In a transaction: on the shared connection, a write outside one could be undone by another request's rollback
      // (transaction.js) and the email sent twice.
      await withTransaction(db, async (transactionDb) => {
        // The current level and the ones missed during a downtime (PO #52); a level already there is kept as it is.
        for (let level = FIRST_OVERDUE_LEVEL; level <= overdue.level; level++) {
          await hikeDao.recordOverdueAlert(transactionDb, hike.id, level, recordedAt);
        }
      });
      emailed++;
    }
  }
  return emailed;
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
