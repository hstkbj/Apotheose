import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

function getPoolConfig() {
  const host = process.env['SQL_HOST'];
  const isUnixSocket = Boolean(host && host.startsWith('/'));
  const portRaw = process.env['SQL_PORT'];
  const port = portRaw ? Number(portRaw) : 5432;
  const sslSetting = process.env['SQL_SSL']?.toLowerCase();

  return {
    host,
    ...(!isUnixSocket && Number.isFinite(port) && port > 0 ? { port } : {}),
    user: process.env['SQL_USER'],
    password: process.env['SQL_PASSWORD'],
    database: process.env['SQL_DB_NAME'],
    ssl: isUnixSocket
      ? false
      : sslSetting === 'false' || sslSetting === '0'
      ? false
      : { rejectUnauthorized: false },
    // Sur Vercel, chaque instance a son propre pool : peu de connexions, libérées vite
    max: process.env['VERCEL'] ? 3 : 10,
    idleTimeoutMillis: process.env['VERCEL'] ? 5000 : 30000,
    connectionTimeoutMillis: 15000,
  };
}

export const createPool = () => {
  if (!global._postgresPool) {
    global._postgresPool = new Pool(getPoolConfig());

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

const pool = createPool();
export const db = drizzle(pool, { schema });
