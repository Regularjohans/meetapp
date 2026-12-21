import assert from 'node:assert/strict';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});
const context=await browser.newContext({viewport:{width:390,height:844},timezoneId:'Europe/Oslo',serviceWorkers:'block'});
await context.route('**/config.js',r=>r.fulfill({contentType:'text/javascript',body:"export const SUPABASE_URL='';export const SUPABASE_ANON_KEY='';export const isLiveConfigured=()=>false;"}));
const page=await context.newPage();
await page.clock.install({time:new Date('2026-12-20T12:00:00+01:00')});
const errors=[];page.on('pageerror',e=>errors.push(e.message));
const origin=process.env.APP_ORIGIN||'http://127.0.0.1:3010';
const out=process.env.SCREENSHOT_DIR;
const nav=tab=>page.locator(`[data-tab="${tab}"]`).click();
const openActivity=async id=>{ const card=page.locator('.activity-booking-card').filter({has:page.locator(`[data-open-activity="${id}"]`)}); if(!(await card.evaluate(el=>el.open)))await card.locator(':scope > summary').click(); await card.locator('[data-open-activity]').click(); };
try {
 await page.goto(origin);
 await page.locator('#create-activity').waitFor();
 assert.deepEqual(await page.locator('.bottom-nav .nav-tab > span:first-of-type').allTextContents().then(a=>a.map(x=>x.trim())),['Activities','Posts','Meetups']);
 assert.equal(await page.locator('.app-header #profile-button').count(),1);
 await page.locator('#profile-button').click();await page.locator('#me-meetups').waitFor();
 await nav('explore');
 await openActivity('demo-act-oslo-music');
 await page.locator('#comment-body').fill('Can a beginner join?');
 await page.locator('#comment-send').click();
 await page.getByText('Can a beginner join?',{exact:true}).waitFor();
 assert.equal(await page.locator('#comments-join').count(),1,'Commenting must not join');
 await page.locator('#comments-join').click();await page.locator('#comments-meetup').waitFor();
 await page.locator('#comments-meetup').click();
 const upcoming=page.locator('#upcoming-meetups [data-meetup]');
 assert.equal(await upcoming.first().getAttribute('data-meetup'),'demo-act-oslo-walk');
 console.log('PASS: three tabs, header profile, nonparticipant comment, joining, chronological upcoming.');
 const walk=page.locator('[data-meetup="demo-act-oslo-walk"]');
 if(!(await walk.evaluate(el=>el.open)))await walk.locator(':scope > summary').click();
 await walk.locator('[data-demo-confirm]').click();await walk.locator('[data-demo-partner]').click();
 await walk.locator('[data-complete]').click();
 await page.locator('[data-history-meetup="demo-act-oslo-walk"]').waitFor();
 assert.equal(await page.locator('#upcoming-meetups [data-meetup="demo-act-oslo-walk"]').count(),0);
 if(!(await page.locator('[data-share-prompt]').first().evaluate(el=>el.open))) await page.getByText('Share an experience',{exact:true}).click();
 await page.locator('[data-share-form] textarea').fill('A lovely walk.');
 await page.getByRole('button',{name:'Send for approval',exact:true}).click();
 await page.locator('#pending-posts').waitFor();
 assert.equal(await page.locator('[data-tab="feed"]').getAttribute('aria-current'),'page');
 if(!(await page.locator('#pending-posts').evaluate(el=>el.open))) await page.locator('#pending-posts summary').click();await page.locator('[data-sim-consent]').last().click();
 await page.locator('#published-posts').getByText('“A lovely walk.”',{exact:true}).waitFor();
 console.log('PASS: meetup confirmation retained; completion moves to history; shared experience appears in Posts.');
 // Model an already delivered server notification and comment for a joined activity.
 await page.evaluate(async()=>{
   const {store}=await import('/js/store.js');const s=store.impl;await s.listNotifications();
   const created=new Date().toISOString(), id='notification-test-comment';
   s.state.activity_comments.push({id,activity_id:'demo-act-oslo-music',author_id:'demo-host-sander',display_name:'Sander',body:'See you at the south bench.',created_at:created,updated_at:created});
   s.state.activity_notifications.push({id:'notification-test',user_id:'demo-user',activity_id:'demo-act-oslo-music',comment_id:id,actor_id:'demo-host-sander',actor_name:'Sander',activity_title:'Acoustic guitar & chord swap in the park',body:'See you at the south bench.',created_at:created,read_at:null});
   s.save();store.notify();
 });
 await page.locator('#active-tab-dot:not(.hidden)').waitFor();
 await nav('active');await page.locator('[data-notification-activity="demo-act-oslo-music"]').click();
 await page.getByText('See you at the south bench.',{exact:true}).waitFor();
 await page.locator('#comment-body').scrollIntoViewIfNeeded();
 await page.locator('#active-tab-dot').waitFor({state:'hidden'});
 assert.doesNotMatch(await page.locator('#app-view').innerText(),/visible to everyone signed in/i);
 console.log('PASS: unread notification opens correct thread and clears when read.');
 await page.locator('summary[aria-label="Activity options"]').click();await page.locator('#comments-mute').click();
 assert.equal(await page.evaluate(async()=>{const {store}=await import('/js/store.js');return store.getActivityMuted('demo-act-oslo-music');}),true);
 await nav('explore');await page.locator('#create-activity').click();await page.locator('#post-title').fill('Evening stroll');await page.locator('#post-spot').fill('Park gate');
 await page.getByRole('button',{name:'Post activity',exact:true}).click();await page.locator('#upcoming-meetups').waitFor();
 assert.match(await page.locator('#upcoming-meetups').innerText(),/Evening stroll/);
 console.log('PASS: mute and create activity remain accessible without additional tabs.');
 if(out) {
  await page.evaluate(async()=>{const {store}=await import('/js/store.js');store.isDemoMode=()=>false;document.querySelector('#mode-badge').classList.add('hidden');});
  await page.clock.fastForward(4000);
  for(const width of [320,390,430]) {
   await page.setViewportSize({width,height:844});
   for(const tab of ['explore','feed','active']) {
    await nav(tab);await page.locator('#app-view h1').waitFor();
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,`${tab} overflow ${width}`);
    if(width===390)await page.screenshot({path:`${out}/${{explore:'activities',feed:'posts',active:'meetups'}[tab]}-comments-update.png`});
   }
  }
  await page.setViewportSize({width:390,height:844});await nav('explore');await openActivity('demo-act-oslo-music');await page.locator('#comment-body').waitFor();
  await page.screenshot({path:`${out}/activity-comments-update.png`,fullPage:true});
 }
 await nav('explore');await page.locator('[data-open-activity="demo-act-oslo-music"]').waitFor({state:'attached'});
 await page.evaluate(async()=>{
   const {store}=await import('/js/store.js');const original=store.listActivities.bind(store);let reads=0;
   store.listActivities=async()=>{reads++;return reads===2?[]:original();};
 });
 await openActivity('demo-act-oslo-music');
 await page.locator('#create-activity').waitFor();
 await nav('feed');await page.locator('#share-experience').waitFor();
 console.log('PASS: an activity disappearing during initial thread render redirects without locking navigation.');
 assert.deepEqual(errors,[]);console.log('PASS: no runtime errors; phone layouts checked.');
} finally {await browser.close();}
