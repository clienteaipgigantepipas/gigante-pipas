import 'dotenv/config';
import { migrate, pool } from './db.js';
await migrate();
console.log('Banco pronto.');
await pool.end();
