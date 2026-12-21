const path = require('path');
const { refreshQuotesCatalog } = require('./goodreads-scraper');

const quotesJsonPath = path.join(__dirname, '../catalogs/quotes-catalog.json');

async function main() {
  await refreshQuotesCatalog({
    catalogPath: quotesJsonPath
  });

  console.log('Catalog enrichment finished. Run "npm run build" to update dist/.');
}

main().catch((err) => {
  console.error('Enrichment failed:', err);
  process.exit(1);
});
