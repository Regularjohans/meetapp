import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';
const source=(await readFile(new URL('../.github/scripts/prepare-apple-push.mjs',import.meta.url),'utf8')).replace(/^import .*;\n/gm,'');
const bundle={type:'bundleIds',id:'bundle-wannajoin',attributes:{identifier:'app.wannajoin.mobile'}};
const profile={type:'profiles',id:'profile-push',attributes:{name:'WannaJoin_AppStore_Push',profileType:'IOS_APP_STORE',profileState:'ACTIVE',expirationDate:'2099-01-01T00:00:00Z',profileContent:Buffer.from('profile').toString('base64'),uuid:'uuid'},relationships:{bundleId:{data:{id:'bundle-wannajoin'}},certificates:{data:[{type:'certificates',id:'existing-cert'}]}}};
async function run({wrongBundle=false,alreadyReady=false}={}) {
 const writes=[],calls=[];
 class JWT {setProtectedHeader(){return this;}setIssuer(){return this;}setAudience(){return this;}setIssuedAt(){return this;}setExpirationTime(){return this;}async sign(){return 'test-token';}}
 const sandbox={Buffer,JSON,Date,Error,encodeURIComponent,AbortSignal,SignJWT:JWT,importPKCS8:async()=>({}),console:{log:()=>{}},process:{env:{APP_STORE_CONNECT_API_KEY_BASE64:Buffer.from('key').toString('base64'),APP_STORE_CONNECT_API_KEY_ID:'key-id',APP_STORE_CONNECT_ISSUER_ID:'issuer',APPLE_PROVISIONING_PROFILE_NAME:'WannaJoin_AppStore'}},mkdir:async()=>{},writeFile:async(path,content)=>writes.push({path,content}),execFileSync:(bin,args)=>bin==='security'?'':args[1].includes('aps-environment')?'production\n':'25WN6K2H3T.app.wannajoin.mobile\n',fetch:async(url,options)=>{
  calls.push({url,options});const path=new URL(url).pathname;
  let data;
  if(path==='/v1/bundleIds')data={data:[wrongBundle?{...bundle,attributes:{identifier:'another.app'}}:bundle]};
  else if(path.endsWith('/bundleIdCapabilities'))data={data:alreadyReady?[{attributes:{capabilityType:'PUSH_NOTIFICATIONS'}}]:[]};
  else if(options.method==='POST')data={data:profile};
  else if(new URL(url).searchParams.get('filter[name]')==='WannaJoin_AppStore')data={data:[profile],included:[{type:'certificates',id:'existing-cert',attributes:{expirationDate:'2099-01-01T00:00:00Z'}}]};
  else data={data:alreadyReady?[profile]:[]};
  return {ok:true,json:async()=>data};
 }};
 try{await vm.runInNewContext(`(async()=>{${source}})()`,sandbox);return {calls,writes};}catch(error){return {calls,writes,error};}
}
test('Apple setup scopes mutations to Wanna Join and reuses its existing certificate',async()=>{
 const {calls,writes,error}=await run();assert.equal(error,undefined);
 const mutations=calls.filter(c=>c.options.method==='POST');
 assert.equal(mutations.length,2);
 const capability=JSON.parse(mutations[0].options.body).data;
 assert.equal(capability.attributes.capabilityType,'PUSH_NOTIFICATIONS');
 assert.equal(capability.relationships.bundleId.data.id,'bundle-wannajoin');
 const provision=JSON.parse(mutations[1].options.body).data;
 assert.equal(provision.attributes.profileType,'IOS_APP_STORE');
 assert.deepEqual(provision.relationships.certificates.data,[{type:'certificates',id:'existing-cert'}]);
 assert.equal(writes.filter(w=>/p8|key/i.test(w.path)).length,0);
});
test('mismatched Apple bundle prevents every mutation',async()=>{
 const {calls,error}=await run({wrongBundle:true});assert.match(error.message,/matching Wanna Join/);
 assert.equal(calls.some(c=>c.options.method==='POST'),false);
});
test('Apple setup is idempotent once the push profile is active',async()=>{
 const {calls,error}=await run({alreadyReady:true});assert.equal(error,undefined);
 assert.equal(calls.some(c=>c.options.method==='POST'),false);
});
