import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { LiveStore } from '../public/js/live-store.js';
import { DemoStore } from '../public/js/demo-store.js';
afterEach(() => { delete globalThis.localStorage; });

function live(result = {data: {confirmed:true}, error:null}) {
  const s = new LiveStore(); s.user = {id:'me'};
  const calls=[];
  s.supabase={rpc:async(name,args)=>{calls.push({name,args});return result;}};
  return {s,calls};
}
test('check-in sends one fresh position to the server and no photo',async()=>{
 const {s,calls}=live(); const stamp=new Date().toISOString();
 assert.deepEqual(await s.submitCheckIn('activity',{lat:59.91,lng:10.75,accuracy:12,capturedAt:stamp,photoBlob:'ignored'}),{confirmed:true});
 assert.deepEqual(calls,[{name:'confirm_meetup',args:{p_activity_id:'activity',p_lat:59.91,p_lng:10.75,p_accuracy:12,p_captured_at:stamp}}]);
});
test('phone confirmation sends no coordinates',async()=>{
 const {s,calls}=live();await s.startPhoneCallSession('call');
 assert.equal(calls[0].args.p_lat,null);assert.equal(calls[0].args.p_captured_at,null);
});
test('failed confirmation and end meetup are surfaced',async()=>{
 const {s}=live({error:new Error('Network unavailable')});
 await assert.rejects(s.submitCheckIn('a'),/Network unavailable/);
 await assert.rejects(s.walkAwayActivity('a'),/Network unavailable/);
});
test('end meetup uses one atomic server operation',async()=>{
 const {s,calls}=live();await s.walkAwayActivity('a');
 assert.deepEqual(calls,[{name:'end_meetup',args:{p_activity_id:'a'}}]);
});
test('approval uses atomic consent RPC',async()=>{
 const {s,calls}=live();await s.approvePublicMoment('story','preview-revision');
 assert.deepEqual(calls,[{name:'approve_public_moment',args:{p_moment_id:'story',p_expected_revision:'preview-revision'}}]);
});
test('saved safety report does not falsely report successful ending',async()=>{
 const {s}=live({error:new Error('Unavailable')});
 s.supabase.from=()=>({insert:async()=>({error:null})});
 await assert.rejects(s.flagSafetyIssue('a',{reason:'Unsafe',endSession:true}),/report was saved.*could not be ended/);
});
async function demo() {
 globalThis.localStorage={getItem:()=>null,setItem:()=>{}};
 const s=new DemoStore();await s.init();return s;
}
test('photo-free demo requires both confirmations and both story approvals',async()=>{
 const s=await demo(), id='demo-act-oslo-walk';
 await assert.rejects(s.completeActivity(id),/Confirm/);
 const first=await s.submitCheckIn(id,{lat:59.91,lng:10.75,accuracy:10});
 assert.equal(first.confirmed,false);
 await s.simulatePartnerCheckIn(id);await s.completeActivity(id);
 const story=await s.createPublicMoment(id,{reflection:'Ken and I went to the gym. Wanna join?!'});
 assert.equal(story.is_published,false);assert.equal(story.location_confirmed,true);
 assert.equal('photo_url' in story,false);
 const approved=await s.simulatePartnerApproval(story.id);assert.equal(approved.is_published,true);
 assert.ok(s.state.participants.filter(p=>p.activity_id===id).every(p=>p.checkin_lat==null));
});
test('demo rejects stale and inaccurate positions',async()=>{
 const s=await demo();
 await assert.rejects(s.submitCheckIn('demo-act-oslo-walk',{lat:59,lng:10,accuracy:1000}),/accurate/);
 await assert.rejects(s.submitCheckIn('demo-act-oslo-walk',{lat:59,lng:10,capturedAt:new Date(0).toISOString()}),/fresh/);
});
