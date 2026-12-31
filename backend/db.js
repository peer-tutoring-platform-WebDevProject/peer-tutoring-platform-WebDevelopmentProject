require('dotenv').config({ path: __dirname + '/.env', quiet: true });
const mysql = require('mysql2/promise');

const host = process.env.DB_HOST || 'localhost';
const config = {
  host,
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  ssl: process.env.DB_SSL === 'true' ? {} : undefined,
  // MySQL 8 logins need the server's public key or TLS. Asking for the key is
  // only safe when nobody can sit in between, so it is limited to this computer.
  allowPublicKeyRetrieval: ['localhost', '127.0.0.1', '::1'].includes(host)
};
const database = process.env.DB_NAME || 'peer_tutoring_db';

const pool = mysql.createPool({
  ...config,
  database,
  connectionLimit: 10,
  dateStrings: true
});

async function query(sql, params = []) {
  const [rows] = await pool.query(sql, params);
  return rows;
}

/** Runs work(query) in a transaction, undoing everything if it throws. */
async function transaction(work) {
  const connection = await pool.getConnection();
  try {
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
