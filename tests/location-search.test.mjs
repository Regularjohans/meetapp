import test from 'node:test';
import assert from 'node:assert/strict';
import { parseKartverketResults, osloEntranceResults, searchAddresses } from '../public/js/address-search.js';

const address = { adressetekst:'Kirkeveien 1', kommunenummer:'0301', postnummer:'0266', poststed:'OSLO', representasjonspunkt:{lat:59.922324,lon:10.7056835} };
test('official coordinates keep latitude/longitude order and reject missing coordinates', () => {
  const [item] = parseKartverketResults({adresser:[address,{...address,representasjonspunkt:{lat:null,lon:10}}, {...address,representasjonspunkt:{lat:999,lon:10}}]});
  assert.equal(parseKartverketResults({adresser:[address]}).length,1);
  assert.equal(item.lat,59.922324); assert.equal(item.lng,10.7056835); assert.equal(item.city,'Oslo');
  assert.equal(parseKartverketResults({adresser:[{...address,representasjonspunkt:{lat:null,lon:10}}]}).length,0);
});
test('named entrance is a pedestrian gate, only suggested for matching Oslo searches', () => {
  const [gate] = osloEntranceResults('Frognerparken main entrance','Oslo');
  assert.equal(gate.lat,59.9249038); assert.equal(gate.lng,10.707726);
  assert.match(gate.spotLabel,/Kirkeveien/);
  assert.equal(osloEntranceResults('Frognerparken','Bergen').length,0);
  assert.equal(osloEntranceResults('random coffee','Oslo').length,0);
  assert.equal(osloEntranceResults('fr','Oslo').length,0);
});
test('Oslo search uses official register even when named-place service fails', async () => {
  const urls=[];
  const results=await searchAddresses('Kirkeveien 1',{city:'Oslo',fetchImpl:async url=>{
    urls.push(new URL(url));
    return url.includes('kartverket') ? {ok:true,json:async()=>({adresser:[address]})} : {ok:false};
  }});
  assert.equal(results[0].spotLabel,'Kirkeveien 1');
  const u=urls.find(u=>u.hostname==='api.kartverket.no');
  assert.equal(u.searchParams.get('kommunenummer'),'0301');
  assert.equal(u.searchParams.get('utkoordsys'),'4326');
  assert.equal(u.searchParams.get('sok'),'Kirkeveien 1*');
});
test('city and outside-Oslo searches do not query the Oslo address register', async () => {
  for (const opts of [{city:'Bergen'},{city:'Oslo',mode:'city'}]) {
    const urls=[];
    await searchAddresses('unmatched-city-test',{...opts,fetchImpl:async u=>{urls.push(u);return {ok:false};}});
    assert.equal(urls.length,1); assert.match(urls[0],/photon/);
  }
});
test('failed searches can retry; aborted searches do not return results', async () => {
  let calls=0;
  for(let i=0;i<2;i++) await searchAddresses('retry-no-cache',{fetchImpl:async()=>{calls++;return {ok:false};}});
  assert.equal(calls,2);
  const c=new AbortController(); c.abort();
  assert.deepEqual(await searchAddresses('aborted-entrance',{signal:c.signal,fetchImpl:async()=>({ok:true,json:async()=>({adresser:[address]})})}),[]);
});

test('meeting-place links preserve exact pin and escape user labels', async () => {
  const { renderMeetingPlaceLink, buildMapsUrl } = await import('../public/js/ui/activity-actions.js');
  const a={meeting_spot:'<img src=x>',city:'Oslo',meeting_lat:59.9249038,meeting_lng:10.707726};
  assert.equal(new URL(buildMapsUrl(a)).searchParams.get('query'),'59.9249038,10.707726');
  const html=renderMeetingPlaceLink(a);
  assert.match(html,/&lt;img src=x&gt;/); assert.doesNotMatch(html,/<img/);
  assert.match(html,/target="_blank"/);
  assert.equal(new URL(buildMapsUrl({...a,meeting_lat:null,meeting_lng:null})).searchParams.get('query'),'<img src=x>, Oslo');
});
