// express-session store in its own SQLite file (config.sessionsDbPath): a login never waits
// for a booking transaction of the main database, and sessions survive a server restart.
// Table: sessions(sid, sess JSON, expires ms since epoch). Expired rows are ignored and cleaned up.
// Session expiry uses the real clock, not now() of clock.js: express-session sets the cookie expiry
// with the real time, and FAKE_NOW (E2E, demos) must not make every session expired or eternal.
/* eslint-disable no-restricted-syntax -- real time on purpose, see above */
import session from 'express-session';
import sqlite3 from 'sqlite3';

const ONE_DAY_MS = 24 * 60 * 60 * 1000;
const CLEANUP_EVERY_MS = 15 * 60 * 1000;

export class SqliteSessionStore extends session.Store {
  /**
   * Use SqliteSessionStore.open(file): the constructor only keeps what the factory prepared, so it starts no
   * asynchronous work (SonarCloud S7059, TD1 sprint 4).
   * @param {sqlite3.Database} db connection to sessions.db
   * @param {Promise<void>} ready resolved once the table exists, rejected if the file or the table cannot be opened
   */
  constructor(db, ready) {
    super();
    this.db = db;
    this.ready = ready;
  }

  /**
   * Opens sessions.db and creates its table. The store is returned at once: every request waits for `ready`
   * (#run), so the server starts as before and a broken file still reaches express-session as an error.
   * @param {string} file path of sessions.db (its folder must exist: sessionsDbPath() in db.js)
   */
  static open(file) {
    let db;
    const ready = new Promise((resolve, reject) => {
      // A file that cannot be opened (permissions, missing folder) rejects here, like a failed CREATE TABLE.
      db = new sqlite3.Database(file, (err) => {
        if (err) reject(err);
      });
      db.serialize(() => {
        db.run('PRAGMA busy_timeout = 5000');
        db.run(
          'CREATE TABLE IF NOT EXISTS sessions (sid TEXT PRIMARY KEY, sess TEXT NOT NULL, expires INTEGER NOT NULL)',
          (err) => (err ? reject(err) : resolve()),
        );
      });
    });
    // Nobody may be waiting for ready yet: without this, a failure before the first request would stop
    // the process with an unhandled rejection. The error still reaches express-session through #run.
    ready.catch(() => {});
    const store = new SqliteSessionStore(db, ready);
    store.cleanup = setInterval(() => store.#deleteExpired(), CLEANUP_EVERY_MS);
    store.cleanup.unref(); // never keeps the process alive
    return store;
  }

  // Session expiry: the cookie's, or one day for cookies without an expiry.
  static #expires(sess) {
    const expires = sess?.cookie?.expires ? new Date(sess.cookie.expires).getTime() : Number.NaN;
    return Number.isNaN(expires) ? Date.now() + ONE_DAY_MS : expires;
  }

  // Run a statement once the table exists; errors go to the express-session callback.
  #run(method, sql, params, callback) {
    this.ready.then(
      () => this.db[method](sql, params, callback),
      (err) => callback(err),
    );
  }

  get(sid, callback) {
    this.#run('get', 'SELECT sess FROM sessions WHERE sid = ? AND expires > ?', [sid, Date.now()], (err, row) => {
      if (err) return callback(err);
      if (!row) return callback(null, null);
      try {
        return callback(null, JSON.parse(row.sess));
      } catch (parseError) {
        return callback(parseError);
      }
    });
  }

  set(sid, sess, callback = () => {}) {
    this.#run(
      'run',
      'INSERT INTO sessions (sid, sess, expires) VALUES (?, ?, ?) ON CONFLICT (sid) DO UPDATE SET sess = excluded.sess, expires = excluded.expires',
      [sid, JSON.stringify(sess), SqliteSessionStore.#expires(sess)],
      (err) => callback(err ?? null),
    );
  }

  destroy(sid, callback = () => {}) {
    this.#run('run', 'DELETE FROM sessions WHERE sid = ?', [sid], (err) => callback(err ?? null));
  }

  touch(sid, sess, callback = () => {}) {
    this.#run(
      'run',
      'UPDATE sessions SET expires = ? WHERE sid = ?',
      [SqliteSessionStore.#expires(sess), sid],
      (err) => callback(err ?? null),
    );
  }

  #deleteExpired() {
    this.#run('run', 'DELETE FROM sessions WHERE expires <= ?', [Date.now()], () => {});
  }

  /** Removes every session of `userId` (MH-07: a password reset logs the user out everywhere). */
  destroyAllOf(userId) {
    return new Promise((resolve, reject) => {
      this.#run('run', "DELETE FROM sessions WHERE json_extract(sess, '$.userId') = ?", [userId], (err) =>
        err ? reject(err) : resolve(),
      );
    });
  }

  /** Stops the cleanup timer and closes the file (tests, server shutdown). */
  close() {
    clearInterval(this.cleanup);
    return new Promise((resolve, reject) => this.db.close((err) => (err ? reject(err) : resolve())));
  }
}
