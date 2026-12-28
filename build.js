const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const esbuild = require('esbuild');

const distDir = path.join(__dirname, 'dist');
const fontsSrcDir = path.join(__dirname, 'fonts');
const fontsDistDir = path.join(distDir, 'fonts');
const quotesJsonPath = path.join(__dirname, 'catalogs/quotes-catalog.json');
const onThisDayJsonPath = path.join(__dirname, 'catalogs/on-this-day-catalog.json');

function loadOnThisDayCatalog(filePath) {
  if (!fs.existsSync(filePath)) {
    return {};
  }
  const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }
  const out = {};
  for (const [key, list] of Object.entries(raw)) {
    if (!/^\d{2}-\d{2}$/.test(key) || !Array.isArray(list)) continue;
    const valid = list
      .filter((it) => it && typeof it.year === 'number' && Number.isFinite(it.year) && typeof it.text === 'string' && it.text.trim())
      .map((it) => ({ year: Math.trunc(it.year), text: it.text.trim() }));
    if (valid.length > 0) out[key] = valid;
  }
  return out;
}

function loadRuntimeCatalog(filePath, mapEntry) {
  if (!fs.existsSync(filePath)) {
    return [];
  }
  const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.map(mapEntry).filter(Boolean);
}

async function build() {
  console.log('Starting build...');

  // 0. Load local quotes catalog from disk (run "npm run enrich" separately to scrape new entries)
  const quotesPool = loadRuntimeCatalog(quotesJsonPath, (item) =>
    item && typeof item.quote === 'string' && typeof item.author === 'string'
      ? { quote: item.quote, author: item.author }
      : null
  );
  const quotesPoolGz =
    quotesPool.length > 0
      ? zlib.gzipSync(Buffer.from(JSON.stringify(quotesPool), 'utf8'), { level: 9 }).toString('base64')
      : '';
  console.log(
    `Loaded quotes catalog: ${quotesPool.length} quotes (${quotesPoolGz.length} base64 gzip bytes).`
  );

  const onThisDayMap = loadOnThisDayCatalog(onThisDayJsonPath);
  const onThisDayCount = Object.keys(onThisDayMap).length;
  const onThisDayPoolGz =
    onThisDayCount > 0
      ? zlib.gzipSync(Buffer.from(JSON.stringify(onThisDayMap), 'utf8'), { level: 9 }).toString('base64')
      : '';
  console.log(
    `Loaded On This Day catalog: ${onThisDayCount} dates (${onThisDayPoolGz.length} base64 gzip bytes).`
  );

  // 1. Recreate dist directory
  if (fs.existsSync(distDir)) {
    fs.rmSync(distDir, { recursive: true, force: true });
  }
  fs.mkdirSync(distDir);

  // 2. Bundle and minify TypeScript entry via esbuild
  console.log('Bundling TypeScript files...');
  await esbuild.build({
    entryPoints: [path.join(__dirname, 'script.ts')],
    bundle: true,
    format: 'iife',
    target: 'es2020',
    minify: true,
    legalComments: 'none',
    outfile: path.join(distDir, 'bundle.js'),
    banner: {
      js:
        `const GOODREADS_QUOTES_POOL_GZ = ${JSON.stringify(quotesPoolGz)};` +
        `const ON_THIS_DAY_POOL_GZ = ${JSON.stringify(onThisDayPoolGz)};`
    }
  });

  // 3. Minify CSS
  console.log('Minifying CSS...');
  const cssPath = path.join(__dirname, 'style.css');
  const cssContent = fs.readFileSync(cssPath, 'utf8');
  const cssResult = await esbuild.transform(cssContent, {
    minify: true,
    legalComments: 'none',
    loader: 'css'
  });
  fs.writeFileSync(path.join(distDir, 'style.css'), cssResult.code);

  // 4. Copy local fonts
  if (fs.existsSync(fontsSrcDir)) {
    console.log('Copying local fonts...');
    fs.mkdirSync(fontsDistDir, { recursive: true });
    for (const file of fs.readdirSync(fontsSrcDir)) {
      if (file.endsWith('.woff2')) {
        fs.copyFileSync(path.join(fontsSrcDir, file), path.join(fontsDistDir, file));
      }
    }
  }

  // 5. Minify project.json and copy preview.jpg
  console.log('Copying and minifying metadata and assets...');
  const projectJsonRaw = fs.readFileSync(path.join(__dirname, 'project.json'), 'utf8');
  const projectJsonMinified = JSON.stringify(JSON.parse(projectJsonRaw));
  fs.writeFileSync(path.join(distDir, 'project.json'), projectJsonMinified);
  if (fs.existsSync(path.join(__dirname, 'preview.jpg'))) {
    fs.copyFileSync(
      path.join(__dirname, 'preview.jpg'),
      path.join(distDir, 'preview.jpg')
    );
  }

  // 6. Generate and minify dist/index.html
  console.log('Generating minified index.html...');
  let htmlContent = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');

  const bundleScriptRegex = /<script\s+src="bundle\.js"><\/script>/i;
  const legacyScriptRegex = /<script\s+src="typeit\.js"><\/script>[\s\S]*?<script\s+src="script\.js"><\/script>/i;

  if (bundleScriptRegex.test(htmlContent)) {
    // Already references bundle.js directly
  } else if (legacyScriptRegex.test(htmlContent)) {
    htmlContent = htmlContent.replace(legacyScriptRegex, '<script src="bundle.js"></script>');
  } else {
    console.warn('Could not find standard script tags sequence, attempting fallback replacement...');
    const genericScriptRegex = /<script\s+src="[^"]+\.js"><\/script>\s*/gi;
    htmlContent = htmlContent.replace(genericScriptRegex, '');
    htmlContent = htmlContent.replace('</body>', '<script src="bundle.js"></script></body>');
  }

  htmlContent = htmlContent
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/>\s+</g, '><')
    .replace(/\s{2,}/g, ' ')
    .trim();

  fs.writeFileSync(path.join(distDir, 'index.html'), htmlContent);

  console.log('Build completed successfully! Output is in dist/');
}

build().catch((err) => {
  console.error('Build failed:', err);
  process.exit(1);
});
