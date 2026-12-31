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
  assert.match(src, /querySelectorAll\('\[data-comments-report-activity\]'\)/);
  assert.doesNotMatch(src, /id="comments-report-activity"/);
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

test('legal pages match current posting, Photon search, Resend alerts, and optional report screenshots', async () => {
  const privacy = await readFile(new URL('../public/legal/privacy.html', import.meta.url), 'utf8');
  const terms = await readFile(new URL('../public/legal/terms.html', import.meta.url), 'utf8');
  const child = await readFile(new URL('../public/legal/child-safety.html', import.meta.url), 'utf8');
  assert.doesNotMatch(privacy, /does not collect or upload photos|after every included participant approves/i);
  assert.match(privacy, /photon\.komoot\.io/i);
  assert.match(privacy, /Resend/i);
  assert.match(privacy, /optional.*screenshot|attach a screenshot/i);
  assert.doesNotMatch(terms, /Photos and videos are not supported|only after all included participants approve/i);
  assert.doesNotMatch(child, /Photos and videos are not supported/i);
});

test('delete-account removes private report-evidence screenshots before deleting the auth user', async () => {
  const src = await readFile(new URL('../supabase/functions/delete-account/index.ts', import.meta.url), 'utf8');
  const evidenceIdx = src.indexOf("from('report-evidence')");
  const deleteIdx = src.indexOf('deleteUser(uid)');
  assert.ok(evidenceIdx > -1 && deleteIdx > evidenceIdx);
});

