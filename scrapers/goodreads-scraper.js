const fs = require('fs');
const path = require('path');
const { fetchTextNode } = require('./utils');

const GOODREADS_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

function decodeHtmlEntities(str) {
  const named = {
    amp: '&',
    lt: '<',
    gt: '>',
    quot: '"',
    apos: "'",
    nbsp: ' ',
    ldquo: '"',
    rdquo: '"',
    lsquo: "'",
    rsquo: "'",
    mdash: '—',
    ndash: '–',
    hellip: '...',
    laquo: '"',
    raquo: '"'
  };
  return String(str)
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&([a-z]+);/gi, (full, name) => named[name.toLowerCase()] || full);
}

function parseGoodreadsQuotes(html) {
  const results = [];
  const blocks = html.split(/<div class=['"]quote['"]>/).slice(1);

  for (const block of blocks) {
    const qtMatch = block.match(/<div class="quoteText">([\s\S]*?)<\/div>/);
    if (!qtMatch) continue;

    const rawText = qtMatch[1];
    const authorMatch = rawText.match(/<span class="authorOrTitle">([\s\S]*?)<\/span>/);
    if (!authorMatch) continue;

    const beforeDash = rawText.split(/&#8213;|―|&mdash;/)[0] || '';
    const cleanedQuote = decodeHtmlEntities(
      beforeDash
        .replace(/<br\s*\/?>/gi, ' ')
        .replace(/<[^>]+>/g, ' ')
    )
      .replace(/["“”]/g, '')
      .replace(/\s+/g, ' ')
      .trim();

    const cleanedAuthor = decodeHtmlEntities(
      authorMatch[1].replace(/<[^>]+>/g, ' ')
    )
      .replace(/,/g, '')
      .replace(/\s+/g, ' ')
      .trim();

    if (!cleanedQuote || !cleanedAuthor) continue;

    const wordCount = cleanedQuote.split(/\s+/).length;
    if (wordCount > 50) continue;

    const footerMatch = block.match(/<div class="quoteFooter">([\s\S]*?)<div class=['"]action['"]>/);
    const footerHtml = footerMatch ? footerMatch[1] : block;

    const likesMatch = footerHtml.match(/href="(\/quotes\/(\d+)[^"]*)"[^>]*>\s*([\d,]+)\s+likes/i);
    const id = likesMatch ? likesMatch[2] : undefined;
    const url = likesMatch ? `https://www.goodreads.com${likesMatch[1]}` : undefined;
    const likes = likesMatch ? parseInt(likesMatch[3].replace(/,/g, ''), 10) : undefined;

    const tags = [];
    const tagRegex = /<a href="\/quotes\/tag\/[^"]+">([^<]+)<\/a>/gi;
    let tagMatch;
    while ((tagMatch = tagRegex.exec(footerHtml)) !== null) {
      const tag = decodeHtmlEntities(tagMatch[1]).trim();
      if (tag) tags.push(tag);
    }

    const entry = {
      id,
      quote: cleanedQuote,
      author: cleanedAuthor,
      wordCount,
      likes,
      tags: tags.length > 0 ? tags : undefined,
      url
    };
    for (const k of Object.keys(entry)) {
      if (entry[k] === undefined) delete entry[k];
    }
    results.push(entry);
  }

  return results;
}

function loadExistingQuotesJson(catalogPath) {
  if (!fs.existsSync(catalogPath)) {
    return [];
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));
    if (Array.isArray(parsed)) {
      return parsed.filter(
        (item) => item && typeof item.quote === 'string' && typeof item.author === 'string'
      );
    }
  } catch (err) {
    console.warn(`Could not parse existing ${catalogPath}:`, err.message);
  }
  return [];
}

function normalizeQuoteText(str) {
  return String(str)
    .toLowerCase()
    .replace(/[\u2018\u2019']/g, "'")
    .replace(/[^a-z0-9']+/g, ' ')
    .trim();
}

function getQuoteKey(item) {
  return `${normalizeQuoteText(item.quote)}::${normalizeQuoteText(item.author)}`;
}

function mergeQuoteEntries(prev, next) {
  const mergedTags = Array.from(
    new Set([...(Array.isArray(prev.tags) ? prev.tags : []), ...(Array.isArray(next.tags) ? next.tags : [])])
  );
  const likes =
    typeof prev.likes === 'number' || typeof next.likes === 'number'
      ? Math.max(prev.likes || 0, next.likes || 0)
      : undefined;
  const merged = {
    ...prev,
    ...next,
    likes,
    tags: mergedTags.length > 0 ? mergedTags : undefined
  };
  for (const k of Object.keys(merged)) {
    if (merged[k] === undefined) delete merged[k];
  }
  return merged;
}

/**
 * Scrape short Goodreads quotes (<= 50 words) in Node.js, merge into the persistent
 * JSON catalog (preserving existing entries and deduplicating by id and normalized text),
 * and return the lean { quote, author } runtime pool.
 */
async function refreshQuotesCatalog({ catalogPath }) {
  const existing = loadExistingQuotesJson(catalogPath);
  const catalogMap = new Map();
  const idToKey = new Map();

  for (const item of existing) {
    const key = (item.id && idToKey.get(item.id)) || getQuoteKey(item);
    const prev = catalogMap.get(key);
    const mergedItem = prev ? mergeQuoteEntries(prev, item) : item;
    catalogMap.set(key, mergedItem);
    if (mergedItem.id) idToKey.set(mergedItem.id, key);
  }

  let addedCount = 0;
  let updatedCount = 0;

  if (typeof fetch === 'function') {
    const pagesToFetch = new Set();
    if (existing.length === 0) {
      pagesToFetch.add(1);
      pagesToFetch.add(2);
      pagesToFetch.add(3);
    }
    while (pagesToFetch.size < (existing.length === 0 ? 5 : 3)) {
      pagesToFetch.add(Math.floor(Math.random() * 100) + 1);
    }

    console.log(`Checking Goodreads quotes pages (${Array.from(pagesToFetch).join(', ')})...`);
    for (const page of pagesToFetch) {
      try {
        const html = await fetchTextNode(
          `https://www.goodreads.com/quotes?page=${page}`,
          { 'User-Agent': GOODREADS_UA },
          10000
        );
        const parsed = parseGoodreadsQuotes(html);
        for (const item of parsed) {
          const key = (item.id && idToKey.get(item.id)) || getQuoteKey(item);
          const prev = catalogMap.get(key);
          if (!prev) {
            catalogMap.set(key, item);
            if (item.id) idToKey.set(item.id, key);
            addedCount++;
          } else {
            const mergedItem = mergeQuoteEntries(prev, item);
            if (mergedItem.id) idToKey.set(mergedItem.id, key);
            if (JSON.stringify(prev) !== JSON.stringify(mergedItem)) {
              catalogMap.set(key, mergedItem);
              updatedCount++;
            }
          }
        }
      } catch (err) {
        console.warn(`Could not fetch Goodreads page ${page}:`, err.message);
      }
    }
  } else {
    console.warn('Global fetch unavailable; using existing quotes catalog.');
  }

  const merged = Array.from(catalogMap.values());
  if (addedCount > 0 || updatedCount > 0 || !fs.existsSync(catalogPath)) {
    fs.mkdirSync(path.dirname(catalogPath), { recursive: true });
    fs.writeFileSync(catalogPath, JSON.stringify(merged, null, 2) + '\n', 'utf8');
  }

  console.log(
    `Quotes catalog ready: ${merged.length} total entries (+${addedCount} new, ${updatedCount} updated).`
  );
  return merged.map((item) => ({ quote: item.quote, author: item.author }));
}

module.exports = {
  refreshQuotesCatalog
};
