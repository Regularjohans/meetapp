import test from 'node:test';
import assert from 'node:assert/strict';
import { revokeGoogleSignIn } from '../supabase/functions/_shared/google-auth.js';
const client='1043045235060-ufa9iu91vjel8e5or1722jfvjecbnq92.apps.googleusercontent.com';
const user={id:'account',identities:[{provider:'google',identity_data:{sub:'google-sub'}}]};
async function withFetch(responses,run){
  const original=globalThis.fetch; const calls=[];
  globalThis.fetch=async(url,options)=>{calls.push({url,options}); const response=responses.shift(); if(response instanceof Error)throw response; return response;};
  try{await run(calls);}finally{globalThis.fetch=original;}
}
const response=(body,status=200)=>new Response(JSON.stringify(body),{status});
const valid=()=>response({sub:'google-sub',aud:client,expires_in:1000});
test('Google token revocation verifies owner and OAuth client before acting',async()=>{
  await withFetch([valid(),response({})],async calls=>{
    assert.deepEqual(await revokeGoogleSignIn('existing-token',user),{manualRevocation:false});
    assert.equal(calls.length,2);
    assert.equal(calls[0].url,'https://oauth2.googleapis.com/tokeninfo');
    assert.equal(calls[0].options.headers.Authorization,'Bearer existing-token');
    assert.equal(calls[1].url,'https://oauth2.googleapis.com/revoke');
    assert.equal(calls[1].options.body.get('token'),'existing-token');
    assert.ok(calls.every(call=>!call.url.includes('existing-token')));
  });
});
test('unrelated Google subjects or audiences are never revoked',async()=>{
  for(const info of [{sub:'someone-else',aud:client},{sub:'google-sub',aud:'another-client'}]){
    await withFetch([response({...info,expires_in:1000})],async calls=>{
      await assert.rejects(revokeGoogleSignIn('unrelated-token',user),/does not match/);
      assert.equal(calls.length,1);
    });
  }
});
test('missing, malformed or expired Google tokens use manual disconnection',async()=>{
  for(const token of [undefined,null,'','x'.repeat(8193)]){
    await withFetch([],async calls=>{assert.deepEqual(await revokeGoogleSignIn(token,user),{manualRevocation:true});assert.equal(calls.length,0);});
  }
  await withFetch([response({},400)],async calls=>{assert.deepEqual(await revokeGoogleSignIn('expired',user),{manualRevocation:true});assert.equal(calls.length,1);});
});
test('Google outages are reported without falsely claiming disconnection',async()=>{
  for(const responses of [[response({},503)],[valid(),response({},503)],[new Error('network token details')]]){
    await withFetch(responses,async()=>{await assert.rejects(revokeGoogleSignIn('existing-token',user),err=>!/token details/.test(err.message)&&/Please try again/.test(err.message));});
  }
});
test('non-Google users never send a provider token to Google',async()=>{
  await withFetch([],async calls=>{assert.equal(await revokeGoogleSignIn('apple-token',{identities:[{provider:'apple'}]}),undefined);assert.equal(calls.length,0);});
});
