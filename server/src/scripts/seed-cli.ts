import { runMigrations } from '../db/schema.js';
import { seedDemoData, reseedDemoData } from '../db/seed.js';

runMigrations();
if (process.argv.includes('--force')) {
  reseedDemoData();
} else {
  seedDemoData();
}
