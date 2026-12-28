import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

async function loadQuoteRenderer() {
  const prevDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'document');
  if (!prevDescriptor) {
    Object.defineProperty(globalThis, 'document', {
      configurable: true,
      value: {
        readyState: 'complete',
        createElement: () => ({ width: 0, height: 0, getContext: () => null }),
        getElementById: () => null,
        addEventListener: () => {},
        head: { querySelectorAll: () => [] }
      }
    });
  }
  try {
    return await import('../services/quote-renderer');
  } finally {
    if (!prevDescriptor) {
      delete (globalThis as { document?: unknown }).document;
    }
  }
}

test('isTypewriterContentMode recognizes quotes, photostory, and onthisday only', async () => {
  const { isTypewriterContentMode } = await loadQuoteRenderer();
  assert.equal(isTypewriterContentMode('quotes'), true);
  assert.equal(isTypewriterContentMode('photostory'), true);
  assert.equal(isTypewriterContentMode('onthisday'), true);
  assert.equal(isTypewriterContentMode('lyrics'), false);
  assert.equal(isTypewriterContentMode('none'), false);
});

test('formatTypewriterLines escapes HTML and wraps headline and footer in <strong> tags', async () => {
  const { formatTypewriterLines } = await loadQuoteRenderer();
  const lines = formatTypewriterLines({
    headline: 'A & B <Temple>',
    body: 'Built in 1093 "CE".',
    footer: '— © Jane & Co'
  });
  assert.deepEqual(lines, [
    { html: '<strong>A &amp; B &lt;Temple&gt;</strong>' },
    { html: 'Built in 1093 &quot;CE&quot;.' },
    { html: '<strong>— © Jane &amp; Co</strong>' }
  ]);

  // Omitted body (offline photo story fallback) emits only headline + footer
  const minimal = formatTypewriterLines({
    headline: 'Moraine Lake',
    footer: '— © Getty'
  });
  assert.deepEqual(minimal, [
    { html: '<strong>Moraine Lake</strong>' },
    { html: '<strong>— © Getty</strong>' }
  ]);
});

test('project.json maincontentmode defines all 5 options and preserves locked Workshop keys', () => {
  const raw = fs.readFileSync(path.join(process.cwd(), 'project.json'), 'utf8');
  const project = JSON.parse(raw);
  const options = project.general.properties.maincontentmode.options;
  assert.deepEqual(
    options.map((o: { value: string }) => o.value),
    ['quotes', 'photostory', 'onthisday', 'lyrics', 'none']
  );
  assert.equal(project.type, 'Web');
  assert.equal(project.file, 'index.html');
  assert.deepEqual(project.tags, ['Nature']);
  assert.equal(project.contentrating, 'Everyone');
});
