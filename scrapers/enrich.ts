import * as path from 'path';
import { refreshQuotesCatalog } from './goodreads-scraper';

const quotesJsonPath = path.join(__dirname, '../catalogs/quotes-catalog.json');

async function main(): Promise<void> {
  await refreshQuotesCatalog({
    catalogPath: quotesJsonPath,
  });

  console.log(
    'Catalog enrichment finished. Run "npm run build" to update dist/.'
  );
}

main().catch((err: unknown) => {
  console.error('Enrichment failed:', err);
  process.exit(1);
});
