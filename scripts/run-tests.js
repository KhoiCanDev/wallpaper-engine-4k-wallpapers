const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const esbuild = require('esbuild');

function collectByExt(dir, suffix) {
  if (!fs.existsSync(dir)) return [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...collectByExt(full, suffix));
    else if (entry.name.endsWith(suffix)) files.push(full);
  }
  return files;
}

async function main() {
  const rootDir = path.join(__dirname, '..');
  const cliArgs = process.argv.slice(2);
  const entryPoints =
    cliArgs.length > 0
      ? cliArgs.map((p) => path.resolve(rootDir, p))
      : collectByExt(path.join(rootDir, 'tests'), '.test.ts');

  if (entryPoints.length === 0) {
    console.error('No .test.ts files found.');
    process.exit(1);
  }

  const outdir = fs.mkdtempSync(path.join(os.tmpdir(), 'we4kw-tests-'));
  try {
    await esbuild.build({
      entryPoints,
      outdir,
      bundle: true,
      platform: 'node',
      format: 'cjs',
      target: 'node22',
      sourcemap: 'inline'
    });
    const builtFiles = collectByExt(outdir, '.js');
    execFileSync(process.execPath, ['--test', ...builtFiles], { stdio: 'inherit' });
  } finally {
    fs.rmSync(outdir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
