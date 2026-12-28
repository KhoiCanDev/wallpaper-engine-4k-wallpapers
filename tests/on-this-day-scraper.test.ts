import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ALL_CALENDAR_MONTH_DAYS,
  normalizeOnThisDayFeed
} from '../scrapers/on-this-day-scraper';

test('ALL_CALENDAR_MONTH_DAYS enumerates all 366 MM-DD dates including 02-29', () => {
  assert.equal(ALL_CALENDAR_MONTH_DAYS.length, 366);
  assert.ok(ALL_CALENDAR_MONTH_DAYS.includes('01-01'));
  assert.ok(ALL_CALENDAR_MONTH_DAYS.includes('02-29'));
  assert.ok(ALL_CALENDAR_MONTH_DAYS.includes('12-31'));
});

test('normalizeOnThisDayFeed filters invalid rows, trims <= 45 words, deduplicates, and caps per-day count', () => {
  const payload = {
    selected: [
      { year: 1895, text: 'The Lumière brothers held their first commercial public screening in Paris.' },
      { year: 1895, text: 'The Lumière brothers held their first commercial public screening in Paris.' },
      { year: -49, text: 'Julius Caesar crossed the Rubicon river, sparking the Roman civil war.' },
      { year: 'invalid', text: 'Missing numeric year' },
      {
        year: 2020,
        text: Array.from({ length: 60 }, (_, i) => `word${i + 1}`).join(' ')
      }
    ]
  };

  const events = normalizeOnThisDayFeed(payload, 3);
  assert.equal(events.length, 3);
  assert.equal(events[0].year, 1895);
  assert.equal(events[1].year, -49);
  assert.ok(events[2].text.endsWith('...'));
  assert.ok(events[2].text.split(/\s+/).length <= 45);
});
