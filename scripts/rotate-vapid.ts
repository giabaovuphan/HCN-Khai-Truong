import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import Database from 'better-sqlite3';
import type * as WebPushNS from 'web-push';

const require = createRequire(import.meta.url);
const webpush = require('web-push') as typeof WebPushNS;

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'app.db');

fs.mkdirSync(DATA_DIR, { recursive: true });
const db = new Database(DB_PATH);
db.exec(`
  CREATE TABLE IF NOT EXISTS push_config (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
`);

const generated = webpush.generateVAPIDKeys();
const upsert = db.prepare(
  'INSERT INTO push_config (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
);
upsert.run('vapid_public_key', generated.publicKey);
upsert.run('vapid_private_key', generated.privateKey);
db.close();

console.log('Đã tạo cặp khóa VAPID mới vào data/app.db (gitignored).');
console.log('Hãy sao chép 2 giá trị sau vào AI Studio -> Secrets:');
console.log(`VAPID_PUBLIC_KEY=${generated.publicKey}`);
console.log(`VAPID_PRIVATE_KEY=${generated.privateKey}`);
