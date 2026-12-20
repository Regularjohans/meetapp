import test from 'node:test';
import assert from 'node:assert/strict';
import { initNativeNotifications, getNativeNotificationStatus, registerPushAfterJoin, unregisterNativeNotifications, cleanupNativeNotifications } from '../public/js/notifications.js';

test('native push prompts only following Join and removes device binding before unregistering', async()=>{
 const listeners={},calls=[],data=new Map();let permission='prompt';
 globalThis.localStorage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
 const push={addListener:async(name,fn)=>{listeners[name]=fn;return {remove:async()=>{}};},createChannel:async()=>{},checkPermissions:async()=>({receive:permission}),requestPermissions:async()=>{calls.push('prompt');permission='granted';return {receive:permission};},register:async()=>{calls.push('register');listeners.registration({value:'x'.repeat(60)});},unregister:async()=>{calls.push('unregister');},removeAllDeliveredNotifications:async()=>{}};
 globalThis.window={Capacitor:{isNativePlatform:()=>true,getPlatform:()=>'android',Plugins:{PushNotifications:push}}};
 const store={getSessionUser:async()=>({id:'me'}),isDemoMode:()=>false,getNotificationPreferences:async()=>({enabled:true}),registerPushDevice:async d=>{assert.equal(d.platform,'android');calls.push('bind');},unregisterPushDevice:async()=>{calls.push('unbind');},notify:()=>{}};
 let opened, openedOptions;
 try {
  await initNativeNotifications({store,onOpenActivity:(id,options)=>{opened=id;openedOptions=options;}});
  assert.deepEqual(calls,[]);
  assert.equal((await registerPushAfterJoin(store)).status,'registered');
  assert.deepEqual(calls.slice(0,2),['prompt','register']);
  const activity='00000000-0000-0000-0000-000000000001';
  listeners.pushNotificationActionPerformed({notification:{data:{activity_id:activity}}});
  assert.equal(opened,activity);
  assert.equal(openedOptions.kind,'comment');
  listeners.pushNotificationActionPerformed({notification:{data:{activity_id:activity,notification_kind:'activity_updated'}}});
  assert.equal(openedOptions.kind,'activity_updated');
  for(const kind of ['activity_liked','activity_joined','activity_created']) {
   listeners.pushNotificationActionPerformed({notification:{data:{activity_id:activity,notification_kind:kind}}});
   assert.equal(openedOptions.kind,kind);
  }
  listeners.pushNotificationActionPerformed({notification:{data:{activity_id:activity,notification_kind:'unknown'}}});
  assert.equal(openedOptions.kind,'comment');
  await unregisterNativeNotifications(store);
  assert.ok(calls.indexOf('unbind')<calls.indexOf('unregister'));
  assert.equal(data.size,0);
 } finally {await cleanupNativeNotifications();delete globalThis.window;delete globalThis.localStorage;}
});

test('web environments never request native permissions',async()=>{
 assert.deepEqual(await registerPushAfterJoin({}),{status:'unavailable'});
 assert.deepEqual(await getNativeNotificationStatus({}),{status:'unavailable'});
});

function lifecycleFixture({ signedIn = false, permission = 'granted' } = {}) {
 const state={signedIn,permission,failBinding:false,emitToken:true};
 const calls=[],listeners={},appListeners={},data=new Map();
 globalThis.localStorage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
 const push={
  addListener:async(name,fn)=>{listeners[name]=fn;return {remove:async()=>{}};},
  createChannel:async()=>{},checkPermissions:async()=>({receive:state.permission}),
  requestPermissions:async()=>{calls.push('prompt');return {receive:state.permission};},
  register:async()=>{calls.push('register');if(state.emitToken)listeners.registration({value:'token'.repeat(16)});},
  unregister:async()=>{calls.push('unregister');},removeAllDeliveredNotifications:async()=>{},
 };
 const app={addListener:async(name,fn)=>{appListeners[name]=fn;return {remove:async()=>{}};}};
 globalThis.window={Capacitor:{isNativePlatform:()=>true,getPlatform:()=>'android',Plugins:{PushNotifications:push,App:app}}};
 const store={getSessionUser:async()=>state.signedIn?{id:'me'}:null,isDemoMode:()=>false,
  registerPushDevice:async()=>{calls.push('bind');if(state.failBinding)throw new Error('Offline');},
  unregisterPushDevice:async()=>{calls.push('unbind');},notify:()=>{}};
 return {state,calls,listeners,appListeners,store};
}

test('sign-in restores granted push after signed-out startup and after signing out, without a new join',async()=>{
 const {refreshNativeNotifications}=await import('../public/js/notifications.js');
 const f=lifecycleFixture();
 try {
  await initNativeNotifications({store:f.store});
  assert.deepEqual(f.calls,[]);
  f.state.signedIn=true;
  await refreshNativeNotifications(f.store,{resume:true});
  assert.ok(f.calls.includes('bind'));
  await unregisterNativeNotifications(f.store);
  const unboundAt=f.calls.length;
  // A late OS token event during sign-out must not bind the former account again.
  f.listeners.registration({value:'late-token'.repeat(8)});
  f.appListeners.appStateChange({isActive:true});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(f.calls.length,unboundAt);
  f.state.signedIn=false;
  await refreshNativeNotifications(f.store,{resume:true});
  assert.equal(f.calls.length,unboundAt);
  f.state.signedIn=true;
  await refreshNativeNotifications(f.store,{resume:true});
  assert.ok(f.calls.slice(unboundAt).includes('bind'));
  assert.equal(f.calls.includes('prompt'),false);
 } finally {await cleanupNativeNotifications();delete globalThis.window;delete globalThis.localStorage;}
});

test('foreground retries saved-token binding after a transient backend failure without prompting',async()=>{
 const {refreshNativeNotifications}=await import('../public/js/notifications.js');
 const f=lifecycleFixture({signedIn:true});f.state.failBinding=true;
 try {
  await initNativeNotifications({store:f.store});
  assert.equal(f.calls.filter(call=>call==='bind').length,1);
  f.state.failBinding=false;f.state.emitToken=false;
  f.appListeners.appStateChange({isActive:true});
  await refreshNativeNotifications(f.store);
  assert.equal(f.calls.filter(call=>call==='bind').length,2);
  assert.equal(f.calls.includes('prompt'),false);
 } finally {await cleanupNativeNotifications();delete globalThis.window;delete globalThis.localStorage;}
});

test('sign-in and foreground preserve a not-yet-granted notification permission',async()=>{
 const {refreshNativeNotifications}=await import('../public/js/notifications.js');
 const f=lifecycleFixture({signedIn:true,permission:'prompt'});
 try {
  await initNativeNotifications({store:f.store});
  await refreshNativeNotifications(f.store,{resume:true});
  f.appListeners.appStateChange({isActive:true});
  await refreshNativeNotifications(f.store);
  assert.deepEqual(f.calls,[]);
 } finally {await cleanupNativeNotifications();delete globalThis.window;delete globalThis.localStorage;}
});

test('Profile permission checks never prompt, register or bind a device',async()=>{
 const f=lifecycleFixture({signedIn:true,permission:'prompt'});
 try {
  for(const status of ['prompt','prompt-with-rationale','denied','granted']) {
   f.state.permission=status;
   assert.deepEqual(await getNativeNotificationStatus(f.store),{status});
  }
  assert.deepEqual(f.calls,[]);
  f.state.signedIn=false;
  assert.deepEqual(await getNativeNotificationStatus(f.store),{status:'signed-out'});
  f.state.signedIn=true;
  globalThis.window.Capacitor.Plugins.PushNotifications.checkPermissions=async()=>{throw new Error('OS unavailable');};
  assert.deepEqual(await getNativeNotificationStatus(f.store),{status:'unavailable'});
  assert.deepEqual(f.calls,[]);
 } finally {await cleanupNativeNotifications();delete globalThis.window;delete globalThis.localStorage;}
});

test('an OS-denied enable attempt does not re-prompt, register or bind',async()=>{
 const f=lifecycleFixture({signedIn:true,permission:'denied'});
 try {
  assert.deepEqual(await registerPushAfterJoin(f.store),{status:'denied'});
  assert.deepEqual(f.calls,[]);
 } finally {await cleanupNativeNotifications();delete globalThis.window;delete globalThis.localStorage;}
});

test('master notifications off prevents action-triggered permission prompts and registration',async()=>{
 const f=lifecycleFixture({signedIn:true,permission:'prompt'});
 f.store.getNotificationPreferences=async()=>({enabled:false});
 try {
  assert.deepEqual(await registerPushAfterJoin(f.store),{status:'disabled'});
  assert.deepEqual(f.calls,[]);
 } finally {await cleanupNativeNotifications();delete globalThis.window;delete globalThis.localStorage;}
});

test('unavailable preferences do not interrupt the action or blindly request permission',async()=>{
 const f=lifecycleFixture({signedIn:true,permission:'prompt'});
 try {
  f.store.getNotificationPreferences=async()=>{throw new Error('Offline');};
  assert.deepEqual(await registerPushAfterJoin(f.store),{status:'unavailable'});
  f.store.getNotificationPreferences=async()=>null;
  assert.deepEqual(await registerPushAfterJoin(f.store),{status:'unavailable'});
  assert.deepEqual(f.calls,[]);
 } finally {await cleanupNativeNotifications();delete globalThis.window;delete globalThis.localStorage;}
});

test('published-post taps route to the post and ignore malformed destinations',async()=>{
 const f=lifecycleFixture({signedIn:true,permission:'prompt'});
 const opened=[];
 const activity='00000000-0000-0000-0000-000000000001',post='00000000-0000-0000-0000-000000000002';
 try {
  await initNativeNotifications({store:f.store,onOpenActivity:(id,options)=>opened.push({id,...options})});
  const tap=data=>f.listeners.pushNotificationActionPerformed({notification:{data}});
  tap({activity_id:activity,post_id:post,notification_kind:'post_published'});
  tap({post_id:post,notification_kind:'post_published'});
  assert.deepEqual(opened,[{id:activity,kind:'post_published',postId:post},{id:null,kind:'post_published',postId:post}]);
  tap({activity_id:activity,post_id:'not-a-uuid',notification_kind:'post_published'});
  tap({activity_id:activity,notification_kind:'post_published'});
  tap({activity_id:'-'.repeat(36),notification_kind:'activity_created'});
  assert.equal(opened.length,2);
  tap({activity_id:activity,post_id:post,notification_kind:'activity_created'});
  assert.deepEqual(opened.at(-1),{id:activity,kind:'activity_created'});
  assert.deepEqual(f.calls,[]);
 } finally {await cleanupNativeNotifications();delete globalThis.window;delete globalThis.localStorage;}
});

test('approval-request taps preserve the private-post destination and require a valid post ID',async()=>{
 const f=lifecycleFixture({signedIn:true,permission:'prompt'}),opened=[];
 const activity='00000000-0000-0000-0000-000000000001',post='00000000-0000-0000-0000-000000000002';
 try {
  await initNativeNotifications({store:f.store,onOpenActivity:(id,options)=>opened.push({id,...options})});
  const tap=data=>f.listeners.pushNotificationActionPerformed({notification:{data}});
  tap({activity_id:activity,post_id:post,notification_kind:'post_approval_requested'});
  assert.deepEqual(opened,[{id:activity,kind:'post_approval_requested',postId:post}]);
  tap({activity_id:activity,post_id:'invalid',notification_kind:'post_approval_requested'});
  tap({activity_id:activity,notification_kind:'post_approval_requested'});
  assert.equal(opened.length,1);
  assert.deepEqual(f.calls,[],'Opening a notice must not prompt or change device registration');
 } finally {await cleanupNativeNotifications();delete globalThis.window;delete globalThis.localStorage;}
});
