import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT_DIR = process.cwd();

test('STEAM-DESC.md exists, stays within Workshop limits, and matches project.json title and plain-text description', () => {
  const steamDescPath = path.join(ROOT_DIR, 'STEAM-DESC.md');
  assert.ok(fs.existsSync(steamDescPath), 'expected STEAM-DESC.md at repository root');

  const steamDesc = fs.readFileSync(steamDescPath, 'utf8');
  const project = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'project.json'), 'utf8')) as {
    title: string;
    description: string;
  };

  assert.ok(project.title.length > 0 && project.title.length <= 128, 'project.json title must be 1..128 chars');
  assert.ok(
    Buffer.byteLength(project.description, 'utf8') <= 8000,
    'project.json description must be <= 8000 UTF-8 bytes'
  );

  const normalizedSteamDesc = steamDesc.replace(/\r\n/g, '\n');
  const normalizedProjectDesc = project.description.replace(/\r\n/g, '\n').trim();

  assert.ok(normalizedSteamDesc.includes(project.title), 'STEAM-DESC.md must contain project.json title');
  assert.ok(
    normalizedSteamDesc.includes(normalizedProjectDesc),
    'STEAM-DESC.md must mirror project.json plain-text description'
  );

  const bbcodeMatch = normalizedSteamDesc.match(/```bbcode\n([\s\S]*?)\n```/);
  assert.ok(bbcodeMatch, 'STEAM-DESC.md must contain a ```bbcode block');
  const bbcode = bbcodeMatch[1];
  assert.ok(Buffer.byteLength(bbcode, 'utf8') <= 8000, 'Steam BBCode description must be <= 8000 UTF-8 bytes');
  assert.ok(bbcode.includes('[list]') && bbcode.includes('[*]'), 'BBCode block must use Steam [list]/[*] tags');
  assert.ok(bbcode.includes('About This Wallpaper'), 'BBCode block must list About This Wallpaper mode');
  assert.ok(bbcode.includes('On This Day in History'), 'BBCode block must list On This Day in History mode');
  assert.ok(bbcode.includes('Synced Lyrics'), 'BBCode block must list Synced Lyrics mode');
  assert.ok(bbcode.includes('Stickman Dancer'), 'BBCode block must list Stickman Dancer visualizer');
});

test('AGENTS.md requires updating STEAM-DESC.md after feature changes and dist excludes STEAM-DESC.md', () => {
  const agentsMd = fs.readFileSync(path.join(ROOT_DIR, 'AGENTS.md'), 'utf8');
  assert.ok(agentsMd.includes('STEAM-DESC.md'), 'AGENTS.md must reference STEAM-DESC.md');
  assert.equal(
    fs.existsSync(path.join(ROOT_DIR, 'dist', 'STEAM-DESC.md')),
    false,
    'STEAM-DESC.md must not be copied into dist/'
  );
});
