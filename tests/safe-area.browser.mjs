// Run against public/ with PLAYWRIGHT_MODULE, CHROME_PATH and optional APP_ORIGIN/SCREENSHOT_DIR.
import assert from 'node:assert/strict';
import { readFile, mkdir } from 'node:fs/promises';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const config = JSON.parse(await readFile(new URL('../capacitor.config.json', import.meta.url), 'utf8'));
assert.equal(config.ios.contentInset, 'never', 'CSS must own insets without a second native scroll-view inset.');
assert.equal(config.plugins.StatusBar.overlaysWebView, true, 'The web viewport must include the status-bar safe area.');
const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' });
await context.route('**/config.js', route => route.fulfill({ contentType: 'text/javascript', body: "export const SUPABASE_URL='';export const SUPABASE_ANON_KEY='';export const isLiveConfigured=()=>false;" }));
const page = await context.newPage();
const errors = [];
page.on('pageerror', error => errors.push(error.message));
const cdp = await context.newCDPSession(page);
const origin = process.env.APP_ORIGIN || 'http://127.0.0.1:3010';
const screenshotDir = process.env.SCREENSHOT_DIR;
if (screenshotDir) await mkdir(screenshotDir, { recursive: true });
const rects = () => page.evaluate(() => {
  const rect = selector => {
    const { x, y, width, height, right, bottom } = document.querySelector(selector).getBoundingClientRect();
    return { x, y, width, height, right, bottom };
  };
  const headerStyle = getComputedStyle(document.querySelector('.app-header'));
  return {
    header: rect('.app-header'), profile: rect('#profile-button'), brand: rect('.brand'), view: rect('.app-view'),
    tabs: [...document.querySelectorAll('.nav-tab')].map(el => {
      const { x, y, right, bottom, width, height } = el.getBoundingClientRect();
      return { x, y, right, bottom, width, height };
    }),
    headerTopPadding: parseFloat(headerStyle.paddingTop),
    leftPadding: parseFloat(headerStyle.paddingLeft), rightPadding: parseFloat(headerStyle.paddingRight),
    horizontalOverflow: document.documentElement.scrollWidth > innerWidth,
  };
});
const approximately = (actual, expected, message) => assert.ok(Math.abs(actual - expected) < 1, `${message}: ${actual} vs ${expected}`);
try {
  await page.goto(origin);
  await page.locator('#create-activity').waitFor();
  // Hide the development-only badge so the shell matches the signed-in production layout.
  await page.locator('#mode-badge').evaluate(el => el.classList.add('hidden'));
  const baseline = await rects();
  approximately(baseline.header.y, 0, 'Desktop header begins at the top');
  approximately(baseline.headerTopPadding, 12, 'Desktop retains its original top padding');
  approximately(baseline.profile.y, 12, 'Desktop profile has no added gap');
  assert.equal(baseline.horizontalOverflow, false);
  console.log('PASS: zero-inset desktop keeps the original header spacing.');

  // Values below exercise device-reported env() values; no device heights are hardcoded in the app.
  const scenarios = [
    { name: 'portrait', width: 390, height: 844, top: 59, bottom: 34, left: 0, right: 0 },
    { name: 'small-phone', width: 320, height: 568, top: 20, bottom: 0, left: 0, right: 0 },
    { name: 'large-phone', width: 430, height: 932, top: 59, bottom: 34, left: 0, right: 0 },
    { name: 'landscape', width: 844, height: 390, top: 0, bottom: 21, left: 59, right: 59 },
  ];
  for (const scenario of scenarios) {
    const { name, width, height, top, bottom, left, right } = scenario;
    await page.setViewportSize({ width, height });
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top, bottom, left, right } });
    await page.evaluate(() => window.scrollTo(0, 0));
    const state = await rects();
    approximately(state.headerTopPadding, 12 + top, `${name}: top inset is applied once`);
    approximately(state.header.height - baseline.header.height, top, `${name}: header grows only by the inset`);
    approximately(state.profile.y, 12 + top, `${name}: profile clears status bar`);
    approximately(state.leftPadding, Math.max(16, left), `${name}: left safe area`);
    approximately(state.rightPadding, Math.max(16, right), `${name}: right safe area`);
    assert.ok(state.brand.y >= top && state.profile.y >= top, `${name}: branding and profile clear unsafe top`);
    assert.ok(state.brand.x >= left && state.profile.right <= width - right, `${name}: header clears side safe areas`);
    assert.ok(state.view.y >= state.header.bottom - 1, `${name}: content starts below the header`);
    assert.equal(state.horizontalOverflow, false, `${name}: no horizontal overflow`);
    for (const tab of state.tabs) {
      assert.ok(tab.x >= left && tab.right <= width - right, `${name}: navigation clears side safe areas`);
      assert.ok(tab.bottom <= height - bottom + 1, `${name}: navigation clears home indicator`);
      assert.ok(tab.width >= 44 && tab.height >= 44, `${name}: navigation keeps touch targets`);
    }
    await page.evaluate(() => window.scrollTo(0, 250));
    const scrolled = await rects();
    approximately(scrolled.header.y, 0, `${name}: header stays at the viewport top while scrolling`);
    approximately(scrolled.profile.y, 12 + top, `${name}: profile remains below status bar while scrolling`);
    await page.locator('#profile-button').click();
    await page.locator('#me-meetups').waitFor();
    for (const tab of ['feed', 'active', 'explore']) {
      await page.locator(`[data-tab="${tab}"]`).click();
      await page.locator(`[data-tab="${tab}"].is-active`).waitFor();
    }
    await page.evaluate(() => window.scrollTo(0, 0));
    if (screenshotDir && ['portrait', 'landscape'].includes(name)) await page.screenshot({ path: `${screenshotDir}/safe-area-${name}-emulated.png` });
    console.log(`PASS: ${name} safe areas protect header and navigation before/after scroll.`);
  }
  // Rotation back to a normal viewport must clear the inset without reloading the page.
  await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 0, right: 0, bottom: 0, left: 0 } });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.evaluate(() => window.scrollTo(0, 0));
  approximately((await rects()).header.height, baseline.header.height, 'Removing safe-area insets restores original header');
  assert.deepEqual(errors, []);
  console.log('PASS: inset changes are reactive; profile and all three tabs stay usable with no runtime errors.');
} finally {
  await browser.close();
}
