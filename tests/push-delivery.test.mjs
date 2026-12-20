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
