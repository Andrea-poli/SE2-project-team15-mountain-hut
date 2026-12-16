// Starts the server. config.js is imported first: it sets TZ and checks the settings before anything else runs.
import { rmSync } from 'node:fs';
import { config } from './config.js';
import { createApp } from './app.js';
import { now } from './clock.js';
import { closeDb, getDb } from './dao/db.js';
import { seed } from './seed.js';
import { startOverdueChecks } from './services/overdueAlerts.js';
import { closeSessionStore } from './session.js';

// E2E (Playwright starts the server with NODE_ENV=e2e): every run starts from a new database with the demo data.
// Only in e2e, so the development database is never touched; before createApp(), which will open sessions.db (U5).
if (config.env === 'e2e') {
  rmSync(config.dbPath, { force: true });
  rmSync(config.sessionsDbPath, { force: true });
}

// Opens the database (and creates or migrates its tables) before accepting requests:
// a wrong DB_PATH or a broken schema stops the server here, with the SQLite error.
await getDb();

// E2E: the demo data (users, slots, bookings) computed on FAKE_NOW, so the story tests find known slots.
if (config.env === 'e2e') await seed(await getDb(), now());

const app = createApp();

// MH-24: every minute, the warden is emailed about the overdue hikers (services/overdueAlerts.js).
const stopOverdueChecks = startOverdueChecks();

// Express 5 passes listen errors (e.g. port already in use) to the callback: without this check
// the server would print "Mountain Hut API on …" and then stop without saying why.
const server = app.listen(config.port, (err) => {
  if (err) {
    if (err.code === 'EADDRINUSE') {
      err.message = `Port ${config.port} is already in use: stop the other server or set another PORT in .env (${err.message})`;
    }
    throw err;
  }
  const what = config.clientDist ? 'Mountain Hut' : 'Mountain Hut API';
  console.log(`${what} on http://localhost:${config.port} (${config.env}, TZ=${process.env.TZ})`);
  if (config.env === 'production') console.log(`Confirmation emails sent through ${config.smtpHost}`);
  if (config.fakeNow) {
    console.warn(
      [
        '',
        '  ⚠  FAKE_NOW is active: the server lives on a fixed day and time,',
        `     ${process.env.FAKE_NOW} (hut local time). Remove it from .env for real use.`,
        '',
      ].join('\n'),
    );
  }
});

// Ctrl+C (SIGINT) or a stop from the system (SIGTERM): stop accepting requests, let the ones in progress
// finish, stop the overdue checks, close the databases (main and sessions), then exit. A second Ctrl+C exits at once
// (once, not on).
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => {
    server.close(async () => {
      await stopOverdueChecks();
      await closeSessionStore();
      await closeDb();
      process.exit(0);
    });
  });
}
