// One-off helper: drops and recreates ONLY the JM database (jm_erp_db).
// Run from JM-erp-backend after stopping the backend server.
require('dotenv').config();
const { Client } = require('pg');

const TARGET = 'jm_erp_db';

(async () => {
  if (process.env.DB_NAME !== TARGET) {
    console.error(`Refusing: DB_NAME in .env is "${process.env.DB_NAME}", expected "${TARGET}".`);
    process.exit(1);
  }
  const client = new Client({
    host: process.env.DB_HOST,
    port: process.env.DB_PORT,
    user: process.env.DB_USER,
    password: process.env.DB_PASS,
    database: 'postgres',
  });
  await client.connect();
  await client.query(`DROP DATABASE IF EXISTS "${TARGET}" WITH (FORCE)`);
  console.log(`Dropped database ${TARGET}.`);
  await client.end();
})().catch((e) => {
  console.error('Failed:', e.message);
  process.exit(1);
});
