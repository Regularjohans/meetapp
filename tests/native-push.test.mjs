import test from 'node:test';
import assert from 'node:assert/strict';
import { initNativeNotifications, registerPushAfterJoin, unregisterNativeNotifications, cleanupNativeNotifications } from '../public/js/notifications.js';

test('native push prompts only following Join and removes device binding before unregistering', async()=>{
 const listeners={},calls=[],data=new Map();let permission='prompt';
 globalThis.localStorage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
 const push={addListener:async(name,fn)=>{listeners[name]=fn;return {remove:async()=>{}};},createChannel:async()=>{},checkPermissions:async()=>({receive:permission}),requestPermissions:async()=>{calls.push('prompt');permission='granted';return {receive:permission};},register:async()=>{calls.push('register');listeners.registration({value:'x'.repeat(60)});},unregister:async()=>{calls.push('unregister');},removeAllDeliveredNotifications:async()=>{}};
 globalThis.window={Capacitor:{isNativePlatform:()=>true,getPlatform:()=>'android',Plugins:{PushNotifications:push}}};
 const store={getSessionUser:async()=>({id:'me'}),isDemoMode:()=>false,registerPushDevice:async d=>{assert.equal(d.platform,'android');calls.push('bind');},unregisterPushDevice:async()=>{calls.push('unbind');},notify:()=>{}};
 let opened;
 try {
  await initNativeNotifications({store,onOpenActivity:id=>{opened=id;}});
  assert.deepEqual(calls,[]);
  assert.equal((await registerPushAfterJoin(store)).status,'registered');
  assert.deepEqual(calls.slice(0,2),['prompt','register']);
  const activity='00000000-0000-0000-0000-000000000001';
  listeners.pushNotificationActionPerformed({notification:{data:{activity_id:activity}}});
  assert.equal(opened,activity);
  await unregisterNativeNotifications(store);
  assert.ok(calls.indexOf('unbind')<calls.indexOf('unregister'));
  assert.equal(data.size,0);
 } finally {await cleanupNativeNotifications();delete globalThis.window;delete globalThis.localStorage;}
});

test('web environments never request native permissions',async()=>{
 assert.deepEqual(await registerPushAfterJoin({}),{status:'unavailable'});
});
