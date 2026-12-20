import test, {afterEach} from 'node:test';
import assert from 'node:assert/strict';
import {DemoStore} from '../public/js/demo-store.js';
import {LiveStore} from '../public/js/live-store.js';
afterEach(()=>{delete globalThis.localStorage;});
async function fixture() {
 globalThis.localStorage={getItem:()=>null,setItem:()=>{}};
 const s=new DemoStore(); await s.init();
 return s;
}
const activity='demo-act-oslo-walk';
test('nonparticipants can comment without joining; joined people receive notifications',async()=>{
 const s=await fixture();s.state.profile.id='visitor';s.state.profile.display_name='Visitor';
 const before=s.state.participants.length;
 const c=await s.addActivityComment(activity,'Where do we meet?','client-1');
 assert.equal(s.state.participants.length,before);
 assert.ok(s.state.activity_notifications.length>=2);
 assert.ok(s.state.activity_notifications.every(n=>n.actor_id==='visitor' && n.comment_id===c.id));
 assert.equal((await s.listActivityComments(activity))[0].body,'Where do we meet?');
});
test('comment retries are idempotent and cannot reuse another author’s id',async()=>{
 const s=await fixture();
 await s.addActivityComment(activity,'Hello','once');const n=s.state.activity_notifications.length;
 await s.addActivityComment(activity,'Hello','once');
 assert.equal(s.state.activity_comments.length,1);assert.equal(s.state.activity_notifications.length,n);
 s.state.profile.id='other';await assert.rejects(s.addActivityComment(activity,'Hello','once'),/could not be sent/);
});
test('own comments can be edited/deleted; other users cannot change them',async()=>{
 const s=await fixture();const owner=s.state.profile.id;
 const c=await s.addActivityComment(activity,'Hello');
 s.state.profile.id='other';await assert.rejects(s.updateActivityComment(c.id,'No'),/own/);await assert.rejects(s.deleteActivityComment(c.id),/own/);
 s.state.profile.id=owner;await s.updateActivityComment(c.id,'Updated');
 assert.equal((await s.listActivityComments(activity))[0].body,'Updated');
 await s.deleteActivityComment(c.id);assert.equal(s.state.activity_comments.length,0);assert.equal(s.state.activity_notifications.length,0);
});
test('muted, left, blocked and self recipients receive no new comment notification',async()=>{
 const s=await fixture();s.state.participants=[
  ...['self','muted','left','blocked','joined'].map(user_id=>({user_id,activity_id:activity,status:user_id==='left'?'left':'joined'}))
 ];s.state.profile.id='muted';await s.setActivityMuted(activity,true);
 s.state.profile.id='self';s.state.blocked_users=[{blocker_id:'self',blocked_id:'blocked'}];
 await s.addActivityComment(activity,'Hello');
 assert.deepEqual(s.state.activity_notifications.map(n=>n.user_id),['joined']);
});
test('read cutoff leaves newer messages unread and only changes current recipient',async()=>{
 const s=await fixture();const uid=s.state.profile.id;
 s.state.activity_notifications=[
  {id:'a',user_id:uid,activity_id:activity,created_at:'2026-12-20T12:00:00Z',read_at:null},
  {id:'b',user_id:uid,activity_id:activity,created_at:'2026-12-20T12:01:00Z',read_at:null},
  {id:'c',user_id:'other',activity_id:activity,created_at:'2026-12-20T12:00:00Z',read_at:null}
 ];await s.markActivityCommentsRead(activity,'2026-12-20T12:00:00Z');
 assert.ok(s.state.activity_notifications[0].read_at);assert.equal(s.state.activity_notifications[1].read_at,null);assert.equal(s.state.activity_notifications[2].read_at,null);
 await s.leaveActivity(activity);assert.deepEqual(await s.listNotifications(),[]);
});
test('paginated comments preserve chronological order and timestamp ties',async()=>{
 const s=await fixture();s.state.activity_comments=['a','b','c','d'].map(id=>({id,author_id:'user',activity_id:activity,created_at:'2026-12-20T12:00:00Z'}));
 assert.deepEqual((await s.listActivityComments(activity,{limit:2})).map(c=>c.id),['c','d']);
 assert.deepEqual((await s.listActivityComments(activity,{limit:2,before:{id:'c',created_at:'2026-12-20T12:00:00Z'}})).map(c=>c.id),['a','b']);
});
test('validation rejects empty and overlong comments',async()=>{
 const s=await fixture();for(const text of ['  ','x'.repeat(2001)])await assert.rejects(s.addActivityComment(activity,text),/2000/);
});
test('live read cutoff and push registration call scoped RPCs',async()=>{
 const s=new LiveStore();s.user={id:'me'};s.profile={id:'me'};const calls=[];
 s.supabase={rpc:async(name,args)=>{calls.push({name,args});return {error:null};}};
 await s.markActivityCommentsRead('activity','2026-12-20T12:00:00Z');await s.setActivityMuted('activity',true);
 await s.registerPushDevice({platform:'android',token:'device'});await s.unregisterPushDevice({platform:'android',token:'device'});
 assert.deepEqual(calls,[
  {name:'mark_activity_comments_read',args:{p_activity_id:'activity',p_through_created_at:'2026-12-20T12:00:00Z'}},
  {name:'set_activity_comment_muted',args:{p_activity_id:'activity',p_muted:true}},
  {name:'register_push_device',args:{p_platform:'android',p_token:'device'}},
  {name:'unregister_push_device',args:{p_platform:'android',p_token:'device'}}
 ]);
});

test('host engagement read acknowledgements keep their exact fetched cutoff and separate RPC',async()=>{
 const s=new LiveStore();s.user={id:'host'};const calls=[];
 s.supabase={rpc:async(name,args)=>{calls.push({name,args});return {error:null};}};
 await s.markActivityEngagementRead('activity','2026-12-20T12:00:00.123456+00:00');
 assert.deepEqual(calls,[{name:'mark_activity_engagement_read',args:{p_activity_id:'activity',p_through_created_at:'2026-12-20T12:00:00.123456+00:00'}}]);
 s.user=null;await s.markActivityEngagementRead('activity','2026-12-20T12:01:00Z');
 assert.equal(calls.length,1);
});

test('read notifications never hide older unread comments from another activity',async()=>{
 const s=await fixture();const uid=s.state.profile.id;
 s.state.activity_notifications=Array.from({length:120},(_,i)=>({id:`read-${i}`,user_id:uid,activity_id:activity,created_at:'2026-12-20T12:00:00Z',read_at:'2026-12-20T12:01:00Z'}));
 s.state.activity_notifications.push({id:'older-unread',user_id:uid,activity_id:activity,created_at:'2026-12-19T12:00:00Z',read_at:null});
 assert.deepEqual((await s.listNotifications()).map(n=>n.id),['older-unread']);
});

test('live unread notifications paginate beyond 100 without fetching read rows',async()=>{
 const s=new LiveStore();s.user={id:'me'};
 const timestamp='2026-12-20T12:00:00Z';
 const all=Array.from({length:120},(_,i)=>({id:String(120-i).padStart(3,'0'),activity_id:'a',actor_id:'someone',created_at:timestamp,read_at:null}));
 let requests=0;
 s.supabase={from(table){
  if(table==='blocked_users')return {select(){return this;},eq:async()=>({data:[],error:null})};
  assert.equal(table,'activity_notifications');
  const state={cursor:null,unread:false,orders:[]};
  return {
   select(){return this;},eq(field,value){assert.equal(field,'user_id');assert.equal(value,'me');return this;},
   is(field,value){assert.equal(field,'read_at');assert.equal(value,null);state.unread=true;return this;},
   order(field){state.orders.push(field);return this;},limit(value){assert.equal(value,100);return this;},
   or(value){state.cursor=value;return this;},
   then(resolve){requests++;assert.equal(state.unread,true);assert.deepEqual(state.orders,['created_at','id']);
    if(requests===2)assert.equal(state.cursor,`created_at.lt.${timestamp},and(created_at.eq.${timestamp},id.lt.021)`);
    return Promise.resolve({data:requests===1?all.slice(0,100):all.slice(100),error:null}).then(resolve);
   },
  };
 }};
 const notes=await s.listNotifications();
 assert.equal(requests,2);assert.equal(notes.length,120);assert.equal(notes.at(-1).id,'001');
});
