import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { formatExternalUrlDomain, normalizeExternalUrl, normalizeVenueTag } from '../public/js/activity-data.js';
import { matchesActivitySearch } from '../public/js/categories.js';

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
  const tagline = 'Other apps provide the activity. Wanna Join? provides the company.';
  assert.match(profile, /Other apps provide the activity\.(?:<br \/>|\s+)Wanna Join\? provides the company\./);
  assert.ok(createSrc.includes(tagline), 'Missing tagline in create.js');
  assert.match(createSrc, /venue_tag:/);
  assert.match(createSrc, /external_url:/);
  assert.match(exploreSrc, /data-venue-chip=/);
  assert.match(exploreSrc, /formatExternalUrlDomain/);
});

test('@Place venue tags and HTTPS event links normalize safely and are searchable', async () => {
  assert.equal(normalizeVenueTag(''), null);
  assert.equal(normalizeVenueTag('@@SATS   Solli '), 'SATS Solli');
  assert.throws(() => normalizeVenueTag('a'.repeat(81)));

  assert.equal(normalizeExternalUrl(''), null);
  assert.equal(normalizeExternalUrl('sats.no/classes/hiit'), 'https://sats.no/classes/hiit');
  assert.equal(normalizeExternalUrl('https://www.deichman.no/'), 'https://www.deichman.no/');
  assert.throws(() => normalizeExternalUrl('http://insecure.example.com'));
  assert.throws(() => normalizeExternalUrl('javascript:alert(1)'));
  assert.throws(() => normalizeExternalUrl('https://example.com/has space'));
  assert.throws(() => normalizeExternalUrl(`https://example.com/${'a'.repeat(500)}`));

  assert.equal(formatExternalUrlDomain('https://www.sats.no/classes'), 'sats.no');
  assert.equal(formatExternalUrlDomain('javascript:alert(1)'), '');

  const sample = { title: 'Hot Yoga', venue_tag: 'SATS Solli', city: 'Oslo', categories: ['Yoga'] };
  assert.equal(matchesActivitySearch(sample, '@sats'), true);
  assert.equal(matchesActivitySearch(sample, 'solli'), true);

  const liveStoreSrc = await readFile(path.join(ROOT, 'public', 'js', 'live-store.js'), 'utf8');
  assert.match(liveStoreSrc, /venue_tag, external_url/);
});

