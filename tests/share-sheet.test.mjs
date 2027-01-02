import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { SHARE_PLATFORMS, buildPlatformShareUrl, summarizeMultiShare } from '../public/js/ui/share-sheet.js';

const sample = {
  title: 'Evening sauna',
  text: 'Evening sauna\n📅 Tonight · 19:00–20:30\nWanna join?',
  url: 'https://regularjohans.github.io/wannajoin/?activity=abc-123',
};

test('SHARE_PLATFORMS includes all requested standard platforms with unique IDs and labels', () => {
  const ids = SHARE_PLATFORMS.map(p => p.id);
  for (const required of ['instagram', 'snapchat', 'facebook', 'x', 'tiktok', 'whatsapp', 'sms', 'gmail', 'messenger', 'telegram', 'email', 'linkedin', 'reddit', 'copy']) {
    assert.ok(ids.includes(required), `Missing platform: ${required}`);
  }
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(new Set(SHARE_PLATFORMS.map(p => p.label)).size, SHARE_PLATFORMS.length);
});

test('buildPlatformShareUrl returns encoded URLs for direct platforms and null for copy-only apps', () => {
  const wa = buildPlatformShareUrl('whatsapp', sample);
  assert.match(wa, /^https:\/\/wa\.me\/\?text=/);
  assert.ok(wa.includes(encodeURIComponent(sample.url)));

  const sms = buildPlatformShareUrl('sms', sample);
  assert.match(sms, /^sms:\?&body=/);

  const fb = buildPlatformShareUrl('facebook', sample);
  assert.match(fb, /^https:\/\/www\.facebook\.com\/sharer\/sharer\.php\?u=/);

  const x = buildPlatformShareUrl('x', sample);
  assert.match(x, /^https:\/\/twitter\.com\/intent\/tweet\?text=/);

  const gmail = buildPlatformShareUrl('gmail', sample);
  assert.match(gmail, /^https:\/\/mail\.google\.com\/mail\/\?view=cm/);
  assert.ok(gmail.includes(encodeURIComponent(sample.title)));

  assert.match(buildPlatformShareUrl('telegram', sample), /^https:\/\/t\.me\/share\/url\?url=/);
  assert.match(buildPlatformShareUrl('email', sample), /^mailto:\?subject=/);
  assert.match(buildPlatformShareUrl('linkedin', sample), /^https:\/\/www\.linkedin\.com\/sharing\/share-offsite\/\?url=/);
  assert.match(buildPlatformShareUrl('reddit', sample), /^https:\/\/www\.reddit\.com\/submit\?url=/);

  for (const copyOnly of ['instagram', 'snapchat', 'tiktok', 'messenger', 'copy', 'unknown']) {
    assert.equal(buildPlatformShareUrl(copyOnly, sample), null, copyOnly);
  }
});

test('summarizeMultiShare formats single, multiple, copy-only, mixed and blocked outcomes clearly', () => {
  const byId = Object.fromEntries(SHARE_PLATFORMS.map(p => [p.id, p]));
  assert.equal(summarizeMultiShare([byId.whatsapp], { opened: ['WhatsApp'] }), 'Opened WhatsApp.');
  assert.equal(
    summarizeMultiShare([byId.instagram, byId.tiktok], { copied: true }),
    'Copied for Instagram & TikTok — paste to share!',
  );
  assert.equal(
    summarizeMultiShare([byId.whatsapp, byId.facebook, byId.instagram], { opened: ['WhatsApp', 'Facebook'], copied: true }),
    'Opened WhatsApp & Facebook · Copied for Instagram.',
  );
  assert.equal(
    summarizeMultiShare([byId.whatsapp, byId.x], { opened: ['WhatsApp'], blocked: ['X'], copied: true }),
    'Opened WhatsApp · Tap below for X.',
  );
  assert.equal(summarizeMultiShare([byId.copy], { copied: true }), 'Link copied.');
});

test('share sheet supports multi-select removable pills on the looping wheel and is cached by sw.js', async () => {
  const [sheetSrc, swSrc] = await Promise.all([
    readFile(new URL('../public/js/ui/share-sheet.js', import.meta.url), 'utf8'),
    readFile(new URL('../public/sw.js', import.meta.url), 'utf8'),
  ]);
  assert.match(sheetSrc, /mountLoopingCategoryStrip/);
  assert.match(sheetSrc, /strip\.setAvailable/);
  assert.match(sheetSrc, /data-remove-platform/);
  assert.match(sheetSrc, /Share to \$\{selected\.length\} platforms/);
  assert.match(sheetSrc, /closest\?\.\('\[data-share-platform\]'\)/);
  assert.match(swSrc, /'\.\/js\/ui\/share-sheet\.js'/);
});
