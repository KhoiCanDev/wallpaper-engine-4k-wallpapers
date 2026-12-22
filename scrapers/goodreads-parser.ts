import type { QuoteCatalogEntry } from './types';

const NAMED_ENTITIES: Record<string, string> = {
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
  raquo: '"',
};

/**
 * Decodes numeric and common named HTML entities in scraped text.
 */
export function decodeHtmlEntities(str: string): string {
  return String(str)
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) =>
      String.fromCodePoint(parseInt(hex, 16))
    )
    .replace(/&#(\d+);/g, (_, dec: string) =>
      String.fromCodePoint(parseInt(dec, 10))
    )
    .replace(
      /&([a-z]+);/gi,
      (full: string, name: string) => NAMED_ENTITIES[name.toLowerCase()] || full
    );
}

/**
 * Extracts short Goodreads quotes (<= 50 words) from an HTML quotes page.
 */
export function parseGoodreadsQuotes(html: string): QuoteCatalogEntry[] {
  const results: QuoteCatalogEntry[] = [];
  const blocks = html.split(/<div class=['"]quote['"]>/).slice(1);

  for (const block of blocks) {
    const qtMatch = block.match(/<div class="quoteText">([\s\S]*?)<\/div>/);
    if (!qtMatch) continue;

    const rawText = qtMatch[1];
    const authorMatch = rawText.match(
      /<span class="authorOrTitle">([\s\S]*?)<\/span>/
    );
    if (!authorMatch) continue;

    const beforeDash = rawText.split(/&#8213;|―|&mdash;/)[0] || '';
    const cleanedQuote = decodeHtmlEntities(
      beforeDash.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, ' ')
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

    const footerMatch = block.match(
      /<div class="quoteFooter">([\s\S]*?)<div class=['"]action['"]>/
    );
    const footerHtml = footerMatch ? footerMatch[1] : block;

    const likesMatch = footerHtml.match(
      /href="(\/quotes\/(\d+)[^"]*)"[^>]*>\s*([\d,]+)\s+likes/i
    );
    const id = likesMatch ? likesMatch[2] : undefined;
    const url = likesMatch
      ? `https://www.goodreads.com${likesMatch[1]}`
      : undefined;
    const likes = likesMatch
      ? parseInt(likesMatch[3].replace(/,/g, ''), 10)
      : undefined;

    const tags: string[] = [];
    const tagRegex = /<a href="\/quotes\/tag\/[^"]+">([^<]+)<\/a>/gi;
    let tagMatch: RegExpExecArray | null;
    while ((tagMatch = tagRegex.exec(footerHtml)) !== null) {
      const tag = decodeHtmlEntities(tagMatch[1]).trim();
      if (tag) tags.push(tag);
    }

    const entry: QuoteCatalogEntry = {
      ...(id !== undefined ? { id } : {}),
      quote: cleanedQuote,
      author: cleanedAuthor,
      wordCount,
      ...(likes !== undefined ? { likes } : {}),
      ...(tags.length > 0 ? { tags } : {}),
      ...(url !== undefined ? { url } : {}),
    };
    results.push(entry);
  }

  return results;
}
