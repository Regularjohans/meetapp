import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { escapeHtml } from '../public/js/constants.js';

const source=(await readFile(new URL('../public/js/comment-notifications.js',import.meta.url),'utf8'))
 .replace(/^import .*;\n/gm,'').replace('export function createCommentNotifications','function createCommentNotifications');
const deferred=()=>{let resolve,reject;const promise=new Promise((r,j)=>{resolve=r;reject=j;});return{promise,resolve,reject};};
const settle=async()=>{for(let i=0;i<8;i++)await Promise.resolve();};
function fixture() {
 const timers=new Map(),events=new Map(),toasts=[],navigations=[],subscriptions=[];
 let timerId=0;
 const element=()=>({textContent:'',attributes:{},classList:{hidden:false,toggle(name,value){this[name]=value;}},setAttribute(name,value){this.attributes[name]=value;}});
 const nav=element(),badge=element(),card=element();badge.closest=()=>nav;card.dataset={commentCount:'activity-a'};
 const updateBadge=element();updateBadge.dataset={commentBadge:'activity-a'};
 const conversation=element();conversation.dataset={conversationUnread:'activity-a'};
 const otherConversation=element();otherConversation.dataset={conversationUnread:'activity-b'};
 const list={innerHTML:'',buttons:[],querySelectorAll(){this.buttons=Array.from(this.innerHTML.matchAll(/data-notification-activity="([^"]+)"/g),m=>({dataset:{notificationActivity:m[1]}}));return this.buttons;}};
 const document={hidden:false,getElementById(id){return id==='active-tab-dot'?badge:id==='meetup-notices'?list:null;},querySelectorAll(selector){return selector==='[data-comment-count]'?[card]:selector==='[data-comment-badge]'?[updateBadge]:selector==='[data-conversation-unread]'?[conversation,otherConversation]:[];},addEventListener(name,fn){events.set(name,fn);},removeEventListener(name){events.delete(name);}};
 const store={getSessionUser:async()=>({id:'user-a'}),listNotifications:async()=>[],subscribeNotifications(callback){const sub={callback,closed:false};subscriptions.push(sub);return()=>{sub.closed=true;};}};
 const context={store,escapeHtml,document,Map,Set,setInterval(fn){const id=++timerId;timers.set(id,fn);return id;},clearInterval(id){timers.delete(id);}};
 vm.runInNewContext(source,context);
 let current=null;
 const controller=context.createCommentNotifications({navigate:(...args)=>navigations.push(args),showToast:(...args)=>toasts.push(args),currentActivity:()=>current});
 return{controller,store,timers,events,toasts,navigations,subscriptions,badge,card,updateBadge,conversation,otherConversation,list,nav,document,setCurrent(value){current=value;}};
}
const note=(id,activity_id='activity-a',read_at=null)=>({id,activity_id,read_at,actor_name:'Julie',activity_title:'River walk',body:'Meet at the bridge'});

test('conversation badges count unread comments only while activity update totals remain unchanged',async()=>{
 const f=fixture();
 f.store.listNotifications=async()=>[
  {...note('comment'),kind:'comment'},note('legacy-comment'),
  {...note('already-read','activity-a','2027-01-01T12:00:00Z'),kind:'comment'},
  {...note('other-comment','activity-b'),kind:'comment'},
  ...['activity_updated','activity_liked','activity_joined','activity_created','post_published','post_approval_requested'].map(kind=>({...note(kind),kind,post_id:kind})),
 ];
 await f.controller.start();
 assert.equal(f.conversation.textContent,'2 new');
 assert.equal(f.conversation.attributes['aria-label'],'2 unread comments');
 assert.equal(f.conversation.classList.hidden,false);
 assert.equal(f.otherConversation.textContent,'1 new');
 assert.equal(f.otherConversation.attributes['aria-label'],'1 unread comment');
 assert.equal(f.card.textContent,'6','existing activity total still includes its comment/edit/like/join/discovery notices');
 assert.equal(f.updateBadge.textContent,'6 updates');
 assert.equal(f.badge.textContent,'9','the overall total still includes other activities and posts');
 f.controller.destroy();
});

test('read-comment refresh clears the conversation badge without hiding unread activity updates',async()=>{
 const f=fixture();
 let data=[{...note('comment'),kind:'comment'},{...note('update'),kind:'activity_updated'}];
 f.store.listNotifications=async()=>data;
 await f.controller.start();
 assert.equal(f.conversation.classList.hidden,false);
 data=data.map(item=>item.kind==='comment'?{...item,read_at:'2027-01-01T12:00:00Z'}:item);
 await f.controller.refresh();
 assert.equal(f.conversation.classList.hidden,true);
 assert.equal(f.conversation.attributes['aria-label'],'0 unread comments');
 assert.equal(f.card.textContent,'1');
 assert.equal(f.card.classList.hidden,false);
 assert.equal(f.updateBadge.textContent,'1 update');
 assert.equal(f.badge.textContent,'1');
 f.controller.destroy();
});

test('conversation badges cap visual counts but keep the full accessible count',async()=>{
 const f=fixture();
 f.store.listNotifications=async()=>Array.from({length:105},(_,index)=>({...note(`comment-${index}`),kind:'comment'}));
 await f.controller.start();
 assert.equal(f.conversation.textContent,'99+ new');
 assert.equal(f.conversation.attributes['aria-label'],'105 unread comments');
 assert.equal(f.otherConversation.classList.hidden,true);
 f.controller.stop();
 assert.equal(f.conversation.classList.hidden,true);
 f.controller.destroy();
});

test('activity update notices show the changed details and open the activity without comment scroll',async()=>{
 const f=fixture();await f.controller.start();
 f.store.listNotifications=async()=>[{...note('updated'),kind:'activity_updated',summary:'Changed date, time and location'},note('comment')];
 await f.controller.refresh();
 assert.equal(f.badge.textContent,'2');assert.equal(f.nav.attributes['aria-label'],'Meetups, 2 unread updates');
 assert.match(f.list.innerHTML,/Changed date, time and location/);
 assert.equal(f.toasts.length,1);assert.match(f.toasts[0][0],/River walk: Changed date, time and location/);
 f.toasts[0][2]();assert.equal(f.navigations[0][1].focusComments,false);
 f.list.buttons[0].onclick();assert.equal(f.navigations[1][1].focusComments,false);
 f.store.listNotifications=async()=>[note('new-comment'),{...note('updated'),kind:'activity_updated',summary:'Changed date'}];
 await f.controller.refresh();f.list.buttons[0].onclick();assert.equal(f.navigations[2][1].focusComments,true);
 f.controller.destroy();
});

test('host like and join notices name the action and open activity details without scrolling to comments',async()=>{
 for(const [kind,verb] of [['activity_liked','liked'],['activity_joined','joined']]) {
  const f=fixture();await f.controller.start();
  f.store.listNotifications=async()=>[{...note(kind),kind,summary:`${verb} your activity.`}];
  await f.controller.refresh();
  assert.equal(f.badge.textContent,'1');
  assert.ok(f.list.innerHTML.includes(`Julie ${verb} your activity.`));
  assert.equal(f.toasts[0][0],`Julie ${verb} River walk`);
  assert.ok(!f.toasts[0][0].includes('commented'));
  f.toasts[0][2]();f.list.buttons[0].onclick();
  assert.ok(f.navigations.every(([,params])=>params.activityId==='activity-a' && params.focusComments===false));
  await f.controller.refresh();assert.equal(f.toasts.length,1);
  f.controller.destroy();
 }
});

test('new activity and post notices keep distinct destinations even when they share an activity',async()=>{
 const f=fixture();await f.controller.start();
 const activity={...note('created'),kind:'activity_created'};
 const post={...note('published'),kind:'post_published',post_id:'post-a'};
 f.store.listNotifications=async()=>[post,activity];
 await f.controller.refresh();
 assert.equal(f.badge.textContent,'2');assert.equal(f.list.buttons.length,2);
 assert.match(f.list.innerHTML,/shared a new post/);assert.match(f.list.innerHTML,/posted a new activity/);
 f.list.buttons[0].onclick();assert.deepEqual(f.navigations[0][0],'feed');assert.equal(f.navigations[0][1].postId,'post-a');
 f.list.buttons[1].onclick();assert.equal(f.navigations[1][0],'comments');assert.equal(f.navigations[1][1].focusComments,false);
 assert.equal(f.toasts[0][0],'Julie shared a new post');f.toasts[0][2]();assert.equal(f.navigations[2][0],'feed');
 f.controller.destroy();
});

test('private approval requests name the author and open the post even while its activity is open',async()=>{
 const f=fixture();await f.controller.start();f.setCurrent('activity-a');
 const request={...note('approval'),kind:'post_approval_requested',post_id:'proposal-a'};
 f.store.listNotifications=async()=>[request,note('comment')];
 await f.controller.refresh();
 assert.equal(f.badge.textContent,'2');assert.equal(f.list.buttons.length,2);
 assert.match(f.list.innerHTML,/Julie wants your approval for a post\./);
 assert.equal(f.toasts[0][0],'Julie wants your approval for a post');
 f.toasts[0][2]();f.list.buttons[0].onclick();
 assert.ok(f.navigations.every(([route,params])=>route==='feed'&&params.postId==='proposal-a'));
 assert.equal(f.card.textContent,'1','Approval requests must not be grouped as activity comments');
 f.controller.destroy();
});

test('startup groups unread counts, escapes content, and opens the correct activity without replaying old toasts',async()=>{
 const f=fixture();f.store.listNotifications=async()=>[{...note('2'),body:'<img src=x onerror=alert(1)>'},note('1'),note('0','activity-b','read')];
 await f.controller.start();
 assert.equal(f.badge.textContent,'2');assert.equal(f.card.textContent,'2');assert.equal(f.toasts.length,0);
 assert.match(f.list.innerHTML,/River walk/);assert.match(f.list.innerHTML,/2 new/);assert.ok(!f.list.innerHTML.includes('<img'));assert.match(f.list.innerHTML,/&lt;img/);
 f.list.buttons[0].onclick();assert.equal(f.navigations[0][0],'comments');assert.equal(f.navigations[0][1].activityId,'activity-a');
 assert.equal(f.timers.size,1);f.controller.destroy();assert.equal(f.timers.size,0);
});
test('fresh comments toast once, suppress the open activity and hidden document',async()=>{
 const f=fixture();let data=[];f.store.listNotifications=async()=>data;await f.controller.start();
 data=[note('1')];await f.controller.refresh();assert.equal(f.toasts.length,1);
 await f.controller.refresh();assert.equal(f.toasts.length,1);
 f.setCurrent('activity-a');data=[note('2'),...data];await f.controller.refresh();assert.equal(f.toasts.length,1);
 f.setCurrent(null);f.document.hidden=true;data=[note('3'),...data];await f.controller.refresh();assert.equal(f.toasts.length,1);
 f.controller.destroy();
});
test('a queued read refresh replaces an in-flight stale unread response',async()=>{
 const f=fixture();f.store.listNotifications=async()=>[note('1')];await f.controller.start();
 const pending=deferred();let count=0;f.store.listNotifications=()=>++count===1?pending.promise:Promise.resolve([note('1','activity-a','read')]);
 const first=f.controller.refresh();await f.controller.refresh();pending.resolve([note('1')]);await first;await settle();
 assert.equal(count,2);assert.equal(f.badge.classList.hidden,true);assert.equal(f.card.classList.hidden,true);f.controller.destroy();
});
test('stop while session lookup is pending cannot reactivate an old account',async()=>{
 const f=fixture(),session=deferred();f.store.getSessionUser=()=>session.promise;
 const start=f.controller.start();f.controller.stop();session.resolve({id:'old-user'});await start;
 assert.equal(f.subscriptions.length,0);assert.equal(f.timers.size,0);assert.equal(f.badge.classList.hidden,true);f.controller.destroy();
});
test('the newest concurrent start wins and a late old lookup cannot replace it',async()=>{
 const f=fixture(),old=deferred();let calls=0;f.store.getSessionUser=()=>++calls===1?old.promise:Promise.resolve({id:'new-user'});
 const first=f.controller.start();await f.controller.start();old.resolve({id:'old-user'});await first;
 assert.equal(f.subscriptions.length,1);assert.equal(f.subscriptions[0].closed,false);assert.equal(f.timers.size,1);f.controller.destroy();
});
test('stop during initial fetch discards stale notifications and cannot install a timer',async()=>{
 const f=fixture(),pending=deferred();f.store.listNotifications=()=>pending.promise;
 const start=f.controller.start();await settle();assert.equal(f.subscriptions.length,1);
 f.controller.stop();pending.resolve([note('old-account')]);await start;
 assert.equal(f.badge.classList.hidden,true);assert.equal(f.timers.size,0);assert.equal(f.subscriptions[0].closed,true);assert.equal(f.toasts.length,0);f.controller.destroy();
});
test('a subscription setup failure can be retried and destroy cancels late async setup',async()=>{
 const f=fixture();let fail=true;f.store.subscribeNotifications=()=>{if(fail)throw new Error('Offline');return()=>{};};
 await assert.rejects(f.controller.start(),/Offline/);fail=false;await f.controller.start();assert.equal(f.timers.size,1);
 f.controller.destroy();await f.controller.start();assert.equal(f.timers.size,0);assert.equal(f.events.size,0);
});

test('overlapping starts for the same account retain one subscription and refresh timer',async()=>{
 const f=fixture(),subscription=deferred();let closes=0;
 f.store.subscribeNotifications=()=>subscription.promise;
 const first=f.controller.start();await settle();
 await f.controller.start();subscription.resolve(()=>{closes++;});await first;
 assert.equal(f.timers.size,1);assert.equal(closes,0);
 f.controller.stop();assert.equal(closes,1);assert.equal(f.timers.size,0);f.controller.destroy();
});
