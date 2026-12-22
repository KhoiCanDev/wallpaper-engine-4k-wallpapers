const path = require('path');
const vm = require('vm');
const esbuild = require('esbuild');

async function run() {
  const entry = path.join(__dirname, '..', 'scrapers', 'enrich.ts');
  const result = await esbuild.build({
    entryPoints: [entry],
    bundle: true,
    write: false,
    platform: 'node',
    format: 'cjs',
    target: 'node22',
  });
  const code = result.outputFiles[0].text;
  const wrapped = `(function(exports, require, module, __filename, __dirname) {\n${code}\n})`;
  const fn = vm.runInThisContext(wrapped, { filename: entry });
  const mod = { exports: {} };
  fn(mod.exports, require, mod, entry, path.dirname(entry));
}

run().catch((err) => {
  console.error('Failed to launch enrich script:', err);
  process.exit(1);
});
