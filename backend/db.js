require('dotenv').config({ path: __dirname + '/.env', quiet: true });
const mysql = require('mysql2/promise');

// A hosted database gives one address with the login in it: DATABASE_URL.
// It always uses TLS. The database name still comes from DB_NAME.
const url = process.env.DATABASE_URL ? new URL(process.env.DATABASE_URL) : null;
const host = url ? url.hostname : process.env.DB_HOST || 'localhost';
const config = {
  host,
  port: Number(url ? url.port : process.env.DB_PORT) || 3306,
  user: url ? decodeURIComponent(url.username) : process.env.DB_USER || 'root',
  password: url ? decodeURIComponent(url.password) : process.env.DB_PASSWORD || '',
  ssl: url || process.env.DB_SSL === 'true' ? {} : undefined,
  // MySQL 8 logins need the server's public key or TLS. Asking for the key is
  // only safe when nobody can sit in between, so it is limited to this computer.
  allowPublicKeyRetrieval: ['localhost', '127.0.0.1', '::1'].includes(host)
};
const database = process.env.DB_NAME || 'peer_tutoring_db';

const pool = mysql.createPool({
  ...config,
  database,
  connectionLimit: 10,
  maxIdle: 0,
  idleTimeout: 5000,
  dateStrings: true
});
// Vercel pauses the server between visits. This closes idle connections first,
// so that the next visitor doesn't get one that has died in the meantime.
if (process.env.VERCEL) require('@vercel/functions').attachDatabasePool(pool.pool);

async function query(sql, params = []) {
  const [rows] = await pool.query(sql, params);
  return rows;
}

/**
 * Runs work(query) in a transaction, undoing everything if it throws.
 * READ COMMITTED makes each query see what others have just saved. TiDB would
 * otherwise show the data from before the wait for a lock, and double book.
 */
async function transaction(work) {
  const connection = await pool.getConnection();
  try {
    await connection.query('SET TRANSACTION ISOLATION LEVEL READ COMMITTED');
    await connection.beginTransaction();
    const result = await work(async (sql, params = []) => (await connection.query(sql, params))[0]);
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

module.exports = { config, database, pool, query, transaction };
