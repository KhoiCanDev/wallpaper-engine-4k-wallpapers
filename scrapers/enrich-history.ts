import * as path from 'path';
import { refreshOnThisDayCatalog } from './on-this-day-scraper';

const historyCatalogPath = path.join(__dirname, '../catalogs/on-this-day-catalog.json');

async function main(): Promise<void> {
  await refreshOnThisDayCatalog({ catalogPath: historyCatalogPath, maxPerDay: 3, concurrency: 6 });
  console.log('History catalog enrichment finished. Run "npm run build" to update dist/.');
}

main().catch((err: unknown) => {
  console.error('History enrichment failed:', err);
  process.exit(1);
});
