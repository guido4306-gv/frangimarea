import { readFileSync, writeFileSync } from 'node:fs';
import { generateMapSeedSql, SEED_BEGIN, SEED_END } from './mapSeed.ts';

const path = new URL('../supabase/schema.sql', import.meta.url);
const schema = readFileSync(path, 'utf8');
const a = schema.indexOf(SEED_BEGIN);
const b = schema.indexOf(SEED_END);
if (a < 0 || b < 0) throw new Error('marker del seed non trovati in schema.sql');
const out = schema.slice(0, a + SEED_BEGIN.length) + '\n' + generateMapSeedSql() + '\n' + schema.slice(b);
writeFileSync(path, out);
console.log('seed della mappa aggiornato in supabase/schema.sql');
