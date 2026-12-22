const fs = require('fs');
const path = require('path');
const esbuild = require('esbuild');

// Define runtime JS files to bundle into dist/bundle.js (never includes scrapers/)
const jsFiles = [
  path.join(__dirname, 'node_modules/typeit/dist/index.umd.js'),
  path.join(__dirname, 'services/wallpaper-service.js'),
  path.join(__dirname, 'services/quote-service.js'),
  path.join(__dirname, 'services/lyrics-service.js'),
  path.join(__dirname, 'services/clock-service.js'),
  path.join(__dirname, 'services/drag-service.js'),
  path.join(__dirname, 'services/audio/visualizer-theme.js'),
  path.join(__dirname, 'services/audio/modes-bottom.js'),
  path.join(__dirname, 'services/audio/modes-radial.js'),
  path.join(__dirname, 'services/audio/modes-ambient.js'),
  path.join(__dirname, 'services/audio/modes-dancer.js'),
  path.join(__dirname, 'services/audio-visualizer.js'),
  path.join(__dirname, 'script.js')
];

const distDir = path.join(__dirname, 'dist');
const fontsSrcDir = path.join(__dirname, 'fonts');
const fontsDistDir = path.join(distDir, 'fonts');
const quotesJsonPath = path.join(__dirname, 'catalogs/quotes-catalog.json');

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
  console.log(`Loaded quotes catalog: ${quotesPool.length} quotes.`);

  // 1. Recreate dist directory
  if (fs.existsSync(distDir)) {
    fs.rmSync(distDir, { recursive: true, force: true });
  }
  fs.mkdirSync(distDir);

  // 2. Concatenate runtime JS files inside a scope wrapper so esbuild can mangle internal symbols
  console.log('Bundling JavaScript files...');
  let innerJs = `const GOODREADS_QUOTES_POOL = ${JSON.stringify(quotesPool)};\n;\n`;

  for (const filePath of jsFiles) {
    if (!fs.existsSync(filePath)) {
      throw new Error(`File not found: ${filePath}`);
    }
    innerJs += fs.readFileSync(filePath, 'utf8') + '\n;\n';
  }
  const concatenatedJs = `(function () {\n${innerJs}\n}).call(window);\n`;

  // 3. Minify JS
  console.log('Minifying JavaScript...');
  const jsResult = await esbuild.transform(concatenatedJs, {
    minify: true,
    legalComments: 'none',
    loader: 'js',
  });
  fs.writeFileSync(path.join(distDir, 'bundle.js'), jsResult.code);

  // 4. Minify CSS
  console.log('Minifying CSS...');
  const cssPath = path.join(__dirname, 'style.css');
  const cssContent = fs.readFileSync(cssPath, 'utf8');
  const cssResult = await esbuild.transform(cssContent, {
    minify: true,
    legalComments: 'none',
    loader: 'css',
  });
  fs.writeFileSync(path.join(distDir, 'style.css'), cssResult.code);

  // 5. Copy local fonts
  if (fs.existsSync(fontsSrcDir)) {
    console.log('Copying local fonts...');
    fs.mkdirSync(fontsDistDir, { recursive: true });
    for (const file of fs.readdirSync(fontsSrcDir)) {
      if (file.endsWith('.woff2')) {
        fs.copyFileSync(path.join(fontsSrcDir, file), path.join(fontsDistDir, file));
      }
    }
  }

  // 6. Minify project.json and copy preview.jpg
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

  // 7. Generate and minify dist/index.html
  console.log('Generating minified index.html...');
  let htmlContent = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');

  const scriptRegex = /<script\s+src="typeit\.js"><\/script>[\s\S]*?<script\s+src="script\.js"><\/script>/i;

  if (scriptRegex.test(htmlContent)) {
    htmlContent = htmlContent.replace(scriptRegex, '<script src="bundle.js"></script>');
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
