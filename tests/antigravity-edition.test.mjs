import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const AG_DIR = path.join(ROOT, 'public', 'antigravity');

const AG_FILES = [
  'app.js',
  'views/explore.js',
  'views/create.js',
  'views/meetups.js',
  'views/calendar.js',
  'views/posts.js',
  'views/profile.js',
];

test('Antigravity Edition modules parse cleanly and every relative import exists', async () => {
  for (const rel of AG_FILES) {
    const abs = path.join(AG_DIR, rel);
    assert.ok(existsSync(abs), `Missing file: ${rel}`);
    execFileSync(process.execPath, ['--check', abs]);
    const src = await readFile(abs, 'utf8');
    const imports = [...src.matchAll(/from\s+['"](\.[^'"]+)['"]/g)].map(m => m[1]);
    for (const spec of imports) {
      const target = path.resolve(path.dirname(abs), spec);
      assert.ok(existsSync(target), `Broken import "${spec}" in ${rel} -> ${target}`);
    }
  }
});

test('Antigravity Edition shell includes core navigation and links back to Johan v162', async () => {
  const [html, sw, profile, createSrc, exploreSrc, postsSrc, meetupsSrc] = await Promise.all([
    readFile(path.join(AG_DIR, 'index.html'), 'utf8'),
    readFile(path.join(ROOT, 'public', 'sw.js'), 'utf8'),
    readFile(path.join(AG_DIR, 'views', 'profile.js'), 'utf8'),
    readFile(path.join(AG_DIR, 'views', 'create.js'), 'utf8'),
    readFile(path.join(AG_DIR, 'views', 'explore.js'), 'utf8'),
    readFile(path.join(AG_DIR, 'views', 'posts.js'), 'utf8'),
    readFile(path.join(AG_DIR, 'views', 'meetups.js'), 'utf8'),
  ]);
  assert.match(html, /href="\.\/styles\.css"/);
  assert.match(html, /src="\.\/app\.js"/);
  assert.match(html, /data-tab="explore"/);
  assert.match(html, /data-tab="meetups"/);
  assert.match(html, /data-tab="posts"/);
  assert.match(html, /data-tab="create"/);
  assert.match(html, /id="ag-calendar-btn"/);
  assert.match(html, /id="ag-profile-btn"/);
  assert.match(sw, /url\.pathname\.includes\('\/antigravity\/'\)/);
  assert.match(profile, /href="\.\.\/"/);
  assert.match(profile, /ag-try-preview/);
  assert.match(createSrc, /renderTimeControls/);
  assert.match(createSrc, /mountTimeControls/);
  assert.doesNotMatch(createSrc, /type="time"/);
  assert.match(exploreSrc, /mountLoopingCategoryStrip/);
  assert.match(exploreSrc, /updateActivityComment/);
  assert.match(exploreSrc, /setActivityMuted/);
  assert.match(exploreSrc, /commentDrafts/);
  assert.match(meetupsSrc, /buildHostAgainParams/);
  assert.match(profile, /activity_categories/);
  for (const src of [createSrc, exploreSrc, postsSrc, profile, meetupsSrc]) {
    assert.doesNotMatch(src, /window\.(prompt|confirm)\(/);
  }
});

