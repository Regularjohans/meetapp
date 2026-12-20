import test from 'node:test';
import assert from 'node:assert/strict';
import { createPushSender, deliverClaimedPush } from '../supabase/functions/activity-push/delivery.js';
const row = { delivery_id:'job',lease_id:'lease',notification_id:'notice',activity_id:'activity',token:'private-device-token',platform:'android',title:'River walk',body:'Sam: At the bridge' };
function sender(fetchImpl) {
  return createPushSender({ fcmProject:'test-project',apnsTopic:'app.wannajoin.mobile',getFcmAccessToken:async()=>'fcm-access',getApnsAccessToken:async()=>'apns-access',fetchImpl });
}
test('Android push carries the shared activity deep link and notification identity',async()=>{
 let request;
 const result=await sender(async(url,options)=>{request={url,options};return new Response('{}',{status:200});})(row);
 assert.equal(result.outcome,'sent');
 assert.equal(request.url,'https://fcm.googleapis.com/v1/projects/test-project/messages:send');
 const payload=JSON.parse(request.options.body);
 assert.equal(payload.message.data.activity_id,'activity');
 assert.equal(payload.message.android.notification.channel_id,'activity-comments');
 assert.equal(payload.message.android.notification.tag,'notice');
});
test('iOS push uses production APNs, alert headers and the same activity deep link',async()=>{
 let request;
 const result=await sender(async(url,options)=>{request={url,options};return new Response('',{status:200});})({...row,platform:'ios'});
 assert.equal(result.outcome,'sent');
 assert.match(request.url,/^https:\/\/api.push.apple.com\/3\/device\//);
 assert.equal(request.options.headers['apns-topic'],'app.wannajoin.mobile');
 assert.equal(request.options.headers['apns-push-type'],'alert');
 assert.equal(JSON.parse(request.options.body).activity_id,'activity');
});
test('activity edits preserve their summary and details destination on both phone platforms',async()=>{
 for(const platform of ['android','ios']) {
  let request;
  await sender(async(url,options)=>{request={url,options};return new Response('{}',{status:200});})({...row,platform,kind:'activity_updated',body:'Changed date, time and location'});
  const payload=JSON.parse(request.options.body);
  const data=platform==='android'?payload.message.data:payload;
  const alert=platform==='android'?payload.message.notification:payload.aps.alert;
  assert.equal(data.notification_kind,'activity_updated');
  assert.equal(data.activity_id,row.activity_id);
  assert.equal(alert.body,'Changed date, time and location');
 }
});
test('every activity event preserves its kind, supplied body and activity destination on both providers',async()=>{
 for(const platform of ['android','ios']) for(const kind of ['comment','activity_updated','activity_liked','activity_joined','activity_created']) {
  let payload;
  const result=await sender(async(_url,options)=>{payload=JSON.parse(options.body);return new Response('{}',{status:200});})({...row,platform,kind,post_id:'unrelated-post'});
  assert.equal(result.outcome,'sent');
  const data=platform==='android'?payload.message.data:payload;
  const alert=platform==='android'?payload.message.notification:payload.aps.alert;
  assert.equal(data.notification_kind,kind);
  assert.equal(data.activity_id,row.activity_id);
  assert.equal(data.post_id,undefined);
  assert.equal(alert.body,row.body);
 }
});
test('published posts carry their post destination without null FCM data, with or without an activity',async()=>{
 for(const platform of ['android','ios']) for(const activity_id of ['activity',null]) {
  let payload;
  await sender(async(_url,options)=>{payload=JSON.parse(options.body);return new Response('{}',{status:200});})({...row,platform,kind:'post_published',post_id:'published-post',activity_id});
  const data=platform==='android'?payload.message.data:payload;
  assert.equal(data.notification_kind,'post_published');
  assert.equal(data.post_id,'published-post');
  assert.equal(data.activity_id,activity_id||undefined);
  assert.equal(data.notification_id,row.notification_id);
  if(platform==='android') assert.ok(Object.values(data).every(value=>typeof value==='string'));
  else assert.equal(payload.aps['thread-id'],'published-post');
 }
});
test('approval requests open their private post and never include its reflection in provider payloads',async()=>{
 for(const platform of ['android','ios']) for(const activity_id of ['activity',null]) {
  let payload;
  const reflection='Private shared-experience reflection';
  const result=await sender(async(_url,options)=>{payload=JSON.parse(options.body);return new Response('{}',{status:200});})({...row,platform,kind:'post_approval_requested',post_id:'private-post',activity_id,body:reflection});
  assert.equal(result.outcome,'sent');
  const data=platform==='android'?payload.message.data:payload;
  const alert=platform==='android'?payload.message.notification:payload.aps.alert;
  assert.equal(data.notification_kind,'post_approval_requested');
  assert.equal(data.post_id,'private-post');
  assert.equal(data.activity_id,activity_id||undefined);
  assert.equal(alert.body,'Review a shared experience');
  assert.equal(JSON.stringify(payload).includes(reflection),false);
  if(platform==='android') assert.ok(Object.values(data).every(value=>typeof value==='string'));
  else assert.equal(payload.aps['thread-id'],'private-post');
 }
});
test('missing message bodies use event-specific fallback text on both providers',async()=>{
 const expected={comment:'New activity comment',activity_updated:'Activity details changed',activity_liked:'Someone liked your activity',activity_joined:'Someone joined your activity',activity_created:'New activity to join',post_published:'New post from an activity',post_approval_requested:'Review a shared experience'};
 for(const platform of ['android','ios']) for(const [kind,body] of Object.entries(expected)) {
  let payload;
  await sender(async(_url,options)=>{payload=JSON.parse(options.body);return new Response('{}',{status:200});})({...row,platform,kind,post_id:'published-post',body:''});
  assert.equal((platform==='android'?payload.message.notification:payload.aps.alert).body,body);
 }
});
test('missing destinations are retried without sending an unopenable alert',async()=>{
 for(const invalid of [{kind:'post_published',post_id:null},{kind:'post_approval_requested',post_id:null},{kind:'activity_created',activity_id:null}]) {
  const result=await sender(async()=>{throw new Error('Provider must not be called');})({...row,...invalid});
  assert.deepEqual(result,{outcome:'retry',error:'INVALID_DESTINATION'});
 }
});
test('unregistered devices are pruned but temporary provider errors are retried',async()=>{
 const unregistered=sender(async()=>new Response(JSON.stringify({error:{details:[{'@type':'type.googleapis.com/google.firebase.fcm.v1.FcmError',errorCode:'UNREGISTERED'}]}}),{status:404}));
 assert.equal((await unregistered(row)).outcome,'invalid');
 assert.equal((await sender(async()=>new Response('{}',{status:503}))(row)).outcome,'retry');
 assert.equal((await sender(async()=>{throw new Error('token=private');})(row)).error,'DELIVERY_UNAVAILABLE');
});
test('iOS bad tokens are pruned; a topic mismatch does not delete a device',async()=>{
 assert.equal((await sender(async()=>new Response(JSON.stringify({reason:'BadDeviceToken'}),{status:400}))({...row,platform:'ios'})).outcome,'invalid');
 assert.equal((await sender(async()=>new Response(JSON.stringify({reason:'DeviceTokenNotForTopic'}),{status:400}))({...row,platform:'ios'})).outcome,'retry');
});
test('delivery outcomes are committed against their lease; claim failure never sends',async()=>{
 const calls=[];
 const admin={rpc:async(name,args)=>{calls.push({name,args});return {data:name==='claim_activity_push'?[row]:null,error:null};}};
 assert.deepEqual(await deliverClaimedPush(admin,async()=>({outcome:'sent',error:null}),['android']),{sent:1,retry:0,invalid:0});
 assert.equal(calls[1].args.p_lease,'lease');
 await assert.rejects(deliverClaimedPush({rpc:async()=>({error:new Error('unavailable')})},()=>{throw new Error('must not send');},['ios']),/claim/);
});
