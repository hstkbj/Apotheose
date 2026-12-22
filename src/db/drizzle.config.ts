import { defineConfig } from 'drizzle-kit';
import * as dotenv from 'dotenv';

dotenv.config();

const sqlHost = process.env['SQL_HOST'];
const sqlDbName = process.env['SQL_DB_NAME'];
const user = process.env['SQL_ADMIN_USER'] || process.env['SQL_USER'];
const password = process.env['SQL_ADMIN_PASSWORD'] || process.env['SQL_PASSWORD'];
const isUnixSocket = Boolean(sqlHost && sqlHost.startsWith('/'));
const portRaw = process.env['SQL_PORT'];
const port = portRaw ? Number(portRaw) : 5432;
const sslSetting = process.env['SQL_SSL']?.toLowerCase();

if (!sqlHost) throw new Error('SQL_HOST must be set in environment variables.');
if (!sqlDbName) throw new Error('SQL_DB_NAME must be set in environment variables.');
if (!user) throw new Error('SQL_ADMIN_USER or SQL_USER must be set in environment variables.');
if (!password) {
  throw new Error('SQL_ADMIN_PASSWORD or SQL_PASSWORD must be set in environment variables.');
}

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  schemaFilter: ['public'],
  dbCredentials: {
    host: sqlHost,
    ...(!isUnixSocket && Number.isFinite(port) && port > 0 ? { port } : {}),
    user,
    password,
    database: sqlDbName,
    ssl: isUnixSocket
      ? false
      : sslSetting === 'false' || sslSetting === '0'
      ? false
      : { rejectUnauthorized: false },
  },
  verbose: true,
});
