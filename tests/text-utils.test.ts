import assert from 'node:assert/strict';
import test from 'node:test';
import zlib from 'node:zlib';
import {
  cleanWikiPlainText,
  decodeGzipBase64Json,
  escapeHtml,
  trimToWordLimit
} from '../services/text-utils';

test('escapeHtml escapes &, <, >, ", and single quotes', () => {
  assert.equal(
    escapeHtml(`Tom & "Jerry" <script>'x'</script>`),
    'Tom &amp; &quot;Jerry&quot; &lt;script&gt;&#39;x&#39;&lt;/script&gt;'
  );
});

test('cleanWikiPlainText strips IPA pronunciation parentheticals and collapses whitespace', () => {
  const raw =
    'Gwalior (pronounced [ɡʋɑːlɪjəɾ] ) is a historic city (/ˈɡwɑːliɔːr/; Hindi: ग्वालियर) in Madhya Pradesh.';
  assert.equal(cleanWikiPlainText(raw), 'Gwalior is a historic city in Madhya Pradesh.');
});

test('cleanWikiPlainText preserves benign typographic punctuation and strips pictured/depicted glosses', () => {
  const raw =
    'The temple (1920–1990 — “Art” and ‘Craft’, 1900−1910) hosts a monument (pictured) (depicted on stamps) (left pictured).';
  assert.equal(
    cleanWikiPlainText(raw),
    'The temple (1920–1990 — “Art” and ‘Craft’, 1900−1910) hosts a monument.'
  );
});

test('trimToWordLimit keeps complete sentences when sentence 1 fits within maxWords', () => {
  const text =
    'Yellowstone was established in 1872 as the first national park. ' +
    'It spans Wyoming, Montana, and Idaho across volcanic plateaus and geothermal basins with hundreds of geysers.';
  const trimmed = trimToWordLimit(text, 20);
  assert.equal(trimmed, 'Yellowstone was established in 1872 as the first national park.');
});

test('trimToWordLimit truncates with ellipsis at word boundary when first sentence exceeds maxWords', () => {
  const longSentence =
    'One two three four five six seven eight nine ten eleven twelve.';
  assert.equal(trimToWordLimit(longSentence, 7), 'One two three four five six seven...');
});

test('decodeGzipBase64Json decompresses a base64 gzipped JSON payload', async () => {
  const sample = { '12-28': [{ year: 1895, text: 'Lumiere brothers screening.' }] };
  const gz = zlib.gzipSync(Buffer.from(JSON.stringify(sample), 'utf8')).toString('base64');
  const decoded = await decodeGzipBase64Json<typeof sample>(gz);
  assert.deepEqual(decoded, sample);
  assert.equal(await decodeGzipBase64Json('not-valid-base64!!!'), null);
});
