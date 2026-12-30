import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('moderation modal uses plain customer support copy without urgent or emergency claims', async () => {
  const src = await readFile(new URL('../public/js/ui/moderation-modal.js', import.meta.url), 'utf8');
  assert.match(src, /Customer support: wannajoinsupport@gmail\.com\./);
  assert.doesNotMatch(src, /urgent/i);
  assert.doesNotMatch(src, /emergency/i);
});

test('explore cards import openModerationModal and expose Report / Block for non-hosts', async () => {
  const src = await readFile(new URL('../public/js/ui/explore.js', import.meta.url), 'utf8');
  assert.match(src, /import\s*\{\s*openModerationModal\s*\}\s*from\s*'\.\/moderation-modal\.js'/);
  assert.match(src, /data-report-activity="/);
});

test('activity details expose Report / Block directly in the action bar', async () => {
  const src = await readFile(new URL('../public/js/ui/comments.js', import.meta.url), 'utf8');
  assert.match(src, /data-comments-report-activity/);
  assert.match(src, /#comments-report-activity,\s*\[data-comments-report-activity\]/);
});

test('moderation modal offers optional screenshot upload and passes reportedUserId', async () => {
  const src = await readFile(new URL('../public/js/ui/moderation-modal.js', import.meta.url), 'utf8');
  assert.match(src, /id="report-screenshot"/);
  assert.match(src, /type="file"/);
  assert.match(src, /accept="image\//);
  assert.match(src, /screenshotFile/);
  assert.match(src, /reportedUserId:\s*authorId \|\| null/);
});

test('live store uploads optional report screenshots to private report-evidence bucket', async () => {
  const src = await readFile(new URL('../public/js/live-store.js', import.meta.url), 'utf8');
  assert.match(src, /\.from\('report-evidence'\)/);
  assert.match(src, /screenshot_path:\s*screenshotPath/);
  assert.match(src, /reported_user_id:\s*reportedUserId \|\| null/);
});

