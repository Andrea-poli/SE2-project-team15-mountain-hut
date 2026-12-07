// SQLite connection (planning 4.2): foreign keys on, busy timeout, schema and minimal migrations.
// The server uses one shared connection, getDb(); tests and the seed can open their own with openDatabase().
// Paths come from config.js (DATA_DIR, DB_PATH, SESSIONS_DB_PATH): tests get a temporary DB automatically.
import { mkdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import sqlite3 from 'sqlite3';
import { config } from '../config.js';
import { withTransaction } from './transaction.js';

const schemaUrl = new URL('./schema.sql', import.meta.url);

// Schema changes after schema.sql (version 1): append one SQL step here; never edit schema.sql or an old step,
// databases already in use would not get the change. Step i brings a database from version i + 1 to i + 2.
// A new database gets schema.sql and then every step, so it ends with the same tables as an old one.
const MIGRATIONS = [
  // Version 2 (U2, for MH-05): the party requirements of a booking, in the order the hiker entered them (id).
  // has_allergies is the checkbox (0 or 1); the service trims the description before saving it.
  // No length limits here: they are pending PO (planning question 6) and are checked in the code,
  // so a later answer never needs a rebuild of the table. CASCADE: they go with their booking.
  `CREATE TABLE booking_requirements (
     id            INTEGER PRIMARY KEY,
     booking_id    INTEGER NOT NULL REFERENCES bookings (id) ON DELETE CASCADE,
     has_allergies INTEGER NOT NULL CHECK (has_allergies IN (0, 1)),
     description   TEXT NOT NULL CHECK (trim(description) <> '')
   );
   CREATE INDEX booking_requirements_by_booking ON booking_requirements (booking_id, id);`,
  // Version 3 (MH-07): staff-created hikers must change their generated password after login.
  `ALTER TABLE users ADD COLUMN must_change_password INTEGER NOT NULL DEFAULT 0
     CHECK (must_change_password IN (0, 1));`,
  // Version 4 (MH-07): password reset links by email, valid 24 h, usable once (PO #36, #44). Only the SHA-256
  // of the token is stored: a copy of the database gives no working link. CASCADE: they go with their user.
  `CREATE TABLE password_resets (
     token_hash TEXT PRIMARY KEY,
     user_id    INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
     expires_at TEXT NOT NULL,
     used_at    TEXT
   );
   CREATE INDEX password_resets_by_user ON password_resets (user_id);`,
  // Version 5 (U2, for MH-10, MH-20, MH-21, MH-22).
  // slots.menu: one menu per slot, the formatted text as the staff wrote it; NULL = no menu (never an empty
  // text, so "no menu" has one meaning; a menu has several lines, so tabs and line breaks count as empty too,
  // trim() alone removes only spaces). Previous menus are reused from here. Length limit in the code.
  // hikes: departure_at and expected_return_at are hut-local 'YYYY-MM-DDTHH:MM' (contract), so they compare
  // as text; strftime() normalises an impossible value (2026-02-30T08:00 → 2026-03-02T08:00) and accepts 24:30,
  // as in the slots table. completed_at and created_at are ISO strings of now() (clock.js). No CASCADE on the
  // hiker, as for bookings: who went on a hike is safety data and must not disappear with a user.
  `ALTER TABLE slots ADD COLUMN menu TEXT CHECK (trim(menu, char(32, 9, 10, 13)) <> '');
   CREATE TABLE hikes (
     id                 INTEGER PRIMARY KEY,
     hiker_id           INTEGER NOT NULL REFERENCES users (id),
     destination        TEXT NOT NULL CHECK (trim(destination) <> ''),
     route              TEXT NOT NULL CHECK (trim(route) <> ''),
     passage_points     TEXT CHECK (trim(passage_points) <> ''),
     departure_at       TEXT NOT NULL CHECK (strftime('%Y-%m-%dT%H:%M', departure_at) IS departure_at
                                             AND substr(departure_at, 12) < '24:00'),
     expected_return_at TEXT NOT NULL CHECK (strftime('%Y-%m-%dT%H:%M', expected_return_at) IS expected_return_at
                                             AND substr(expected_return_at, 12) < '24:00'),
     completed_at       TEXT,
     created_at         TEXT NOT NULL,
     CHECK (expected_return_at > departure_at)
   );
   CREATE INDEX hikes_by_hiker ON hikes (hiker_id);`,
  // Version 6 (U2, for MH-23 and MH-24).
  // hikes.party_size: how many people go on the hike, the hiker included (as bookings.party_size); NULL = not given,
  // the party size is optional (MH-23, PO issue #58). No upper limit, as for bookings (PO issue #27).
  // hike_party_members: what the hiker knows about the other people of the party, in the order entered (id). Details
  // may be partial (PO #58): each value is optional, but a member has at least one and never an empty text. How many
  // members fit the party size is checked in the code. CASCADE: they go with their hike.
  // overdue_alerts: the overdue levels handled for a hike (MH-24). level = hours after the expected return, 2 to 6;
  // recorded_at is an ISO string of now(). The key allows one email per level. After a downtime of the server only
  // the current level is emailed (PO #52) and the levels missed meanwhile are recorded too, without email. CASCADE:
  // they go with their hike (the app never deletes a hike: only the seed and the tests empty the table).
  `ALTER TABLE hikes ADD COLUMN party_size INTEGER CHECK (party_size > 0);
   CREATE TABLE hike_party_members (
     id         INTEGER PRIMARY KEY,
     hike_id    INTEGER NOT NULL REFERENCES hikes (id) ON DELETE CASCADE,
     first_name TEXT CHECK (trim(first_name) <> ''),
     last_name  TEXT CHECK (trim(last_name) <> ''),
     phone      TEXT CHECK (trim(phone) <> ''),
     CHECK (coalesce(first_name, last_name, phone) IS NOT NULL)
   );
   CREATE INDEX hike_party_members_by_hike ON hike_party_members (hike_id, id);
   CREATE TABLE overdue_alerts (
     hike_id INTEGER NOT NULL REFERENCES hikes (id) ON DELETE CASCADE,
     level   INTEGER NOT NULL CHECK (level BETWEEN 2 AND 6),
     recorded_at TEXT NOT NULL,
     PRIMARY KEY (hike_id, level)
   );`,
];

export const SCHEMA_VERSION = 1 + MIGRATIONS.length;

// Waits up to 5 s for a write lock held by another connection (e.g. the seed script) instead of failing at once.
const BUSY_TIMEOUT_MS = 5000;

/**
 * Opens a connection to the SQLite file at dbPath (its folder is created if needed) and brings
 * the schema up to date. Every method returns a Promise:
 * - run(sql, params) → { lastID, changes }
 * - get(sql, params) → first row or undefined
 * - all(sql, params) → array of rows
 * - exec(sql)        → runs a script of several statements
 * - close()
 * @param {string} dbPath
 */
export async function openDatabase(dbPath) {
  mkdirSync(path.dirname(dbPath), { recursive: true });
  const connection = await new Promise((resolve, reject) => {
    const conn = new sqlite3.Database(dbPath, (err) => (err ? reject(err) : resolve(conn)));
  });
  const db = wrap(connection);

  // If the setup fails, close the file before reporting the error (Windows cannot delete an open file).
  try {
    // Per connection, off by default in SQLite: without it the REFERENCES of schema.sql are not checked.
    await db.run('PRAGMA foreign_keys = ON');
    await db.run(`PRAGMA busy_timeout = ${BUSY_TIMEOUT_MS}`);
    await migrate(db);
  } catch (err) {
    await db.close().catch(() => {}); // report the setup error, not a close error
    throw err;
  }
  return db;
}

/**
 * Creates the tables of a new database, or applies the missing migration steps to an older one.
 * The version is stored in the database file (PRAGMA user_version); does nothing when it is up to date.
 */
async function migrate(db) {
  const schema = await readFile(schemaUrl, 'utf8');
  await withTransaction(db, async () => {
    // Read inside the transaction: another connection may have migrated the file in the meantime.
    const { user_version: version } = await db.get('PRAGMA user_version');
    if (version > SCHEMA_VERSION) {
      throw new Error(
        `The database is at schema version ${version}, this code knows up to ${SCHEMA_VERSION}: update the code.`,
      );
    }
    if (version === SCHEMA_VERSION) return;
    // Version 0 is a new, empty file: schema.sql first (version 1), then every step.
    if (version === 0) await db.exec(schema);
    for (const step of MIGRATIONS.slice(Math.max(version - 1, 0))) await db.exec(step);
    await db.exec(`PRAGMA user_version = ${SCHEMA_VERSION}`);
  });
}

// Adapts the sqlite3 callbacks to Promises.
function wrap(connection) {
  return {
    run: (sql, params = []) =>
      new Promise((resolve, reject) => {
        // sqlite3 puts lastID and changes on `this`: a classic function is needed.
        connection.run(sql, params, function onDone(err) {
          if (err) reject(err);
          else resolve({ lastID: this.lastID, changes: this.changes });
        });
      }),
    get: (sql, params = []) =>
      new Promise((resolve, reject) => {
        connection.get(sql, params, (err, row) => (err ? reject(err) : resolve(row)));
      }),
    all: (sql, params = []) =>
      new Promise((resolve, reject) => {
        connection.all(sql, params, (err, rows) => (err ? reject(err) : resolve(rows)));
      }),
    exec: (sql) =>
      new Promise((resolve, reject) => {
        connection.exec(sql, (err) => (err ? reject(err) : resolve()));
      }),
    close: () =>
      new Promise((resolve, reject) => {
        connection.close((err) => (err ? reject(err) : resolve()));
      }),
  };
}

let shared = null; // Promise of the shared connection, opened at the first getDb()

/** The connection used by the services: opened once on config.dbPath, then reused. */
export function getDb() {
  shared ??= openDatabase(config.dbPath).catch((err) => {
    shared = null; // let the next call try again
    throw err;
  });
  return shared;
}

/** Closes the shared connection (end of the tests, server shutdown). Does nothing when it is not open. */
export async function closeDb() {
  if (!shared) return;
  const opening = shared;
  shared = null;
  const db = await opening.catch(() => null);
  await db?.close();
}

/**
 * Path of sessions.db for the session store of U5, its folder already created.
 * Sessions live in their own file, so a login never waits for a booking transaction.
 */
export function sessionsDbPath() {
  mkdirSync(path.dirname(config.sessionsDbPath), { recursive: true });
  return config.sessionsDbPath;
}
