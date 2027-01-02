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

const photonPlace = (name, city, countrycode = 'NO') => ({
  properties: { name, city, countrycode, country: 'Norway' }, geometry: { coordinates: [10.75, 59.92] },
});
test('selected Oslo is a strict result boundary, not merely a proximity bias', async () => {
  const { parsePhotonResults } = await import('../public/js/address-search.js');
  const geo = { features: [photonPlace('Kirkeveien 22', 'Slattum'), photonPlace('Oslo café', ''), photonPlace('Oslo elsewhere', 'Oslo', 'US'), {...photonPlace('Conflicting area', 'Oslo'), properties:{name:'Conflicting area', city:'Oslo', municipality:'Nittedal', countrycode:'NO'}}, photonPlace('Kirkeveien 1', 'Oslo'), photonPlace('Park gate', ' Oslo ')] };
  const results = parsePhotonResults(geo, { city: 'Oslo', limit: 2 });
  assert.deepEqual(results.map(r => r.primary), ['Kirkeveien 1', 'Park gate']);
  assert.equal(parsePhotonResults(geo, { city: 'Bergen' }).length, 0);
});
test('Oslo municipality scope is also checked on returned official records', () => {
  const data = { adresser: [address, {...address, kommunenummer:'3232', poststed:'SLATTUM'}] };
  assert.equal(parseKartverketResults(data, {municipality:'0301'}).length, 1);
});
test('mobile address input normalizes the missing space and keeps exact house numbers', async () => {
  const { buildOsloAddressParams, normalizeAddressQuery } = await import('../public/js/address-search.js');
  assert.equal(normalizeAddressQuery('  Kirkeveien22  '), 'Kirkeveien 22');
  const numbered = buildOsloAddressParams('Kirkeveien22');
  assert.equal(numbered.get('sok'), 'Kirkeveien 22*');
  assert.equal(numbered.get('nummer'), '22');
  assert.equal(numbered.get('kommunenummer'), '0301');
  assert.equal(buildOsloAddressParams('Kirkeveien1B').get('bokstav'), 'B');
  const prefix = buildOsloAddressParams('Karl Johans ga');
  assert.equal(prefix.get('sok'), 'Karl Johans ga*');
  assert.equal(prefix.has('nummer'), false);
});
test('missing exact Oslo address stays empty instead of falling back to Slattum', async () => {
  const urls=[];
  const result = await searchAddresses('Kirkeveien22', {city:'Oslo', fetchImpl:async url=>{
    urls.push(new URL(url));
    return {ok:true,json:async()=>url.includes('kartverket') ? {adresser:[]} : {features:[photonPlace('Kirkeveien 22','Slattum')]}};
  }});
  assert.deepEqual(result,[]);
  assert.equal(urls.find(u=>u.hostname==='photon.komoot.io').searchParams.get('q'),'Kirkeveien 22 Oslo');
});
test('valid Oslo addresses survive mixed external results and cache by city', async () => {
  const request = async url=>({ok:true,json:async()=>url.includes('kartverket') ? {adresser:[{...address,adressetekst:'Bogstadveien 12'}]} : {features:[photonPlace('Bogstadveien 12','Slattum')]}});
  const oslo = await searchAddresses('Bogstadveien12', {city:'Oslo',fetchImpl:request});
  assert.equal(oslo.length,1); assert.equal(oslo[0].city,'Oslo');
  const bergen = await searchAddresses('Bogstadveien12', {city:'Bergen',fetchImpl:request});
  assert.deepEqual(bergen,[]);
});

test('official Oslo results arrive before a slow named-place provider', async () => {
  let finishPhoton;
  let firstResults;
  const early = new Promise(resolve => { firstResults = resolve; });
  const search = searchAddresses('Progress Street 7', {city:'Oslo',onResults:items=>{if(items.length) firstResults(items);},fetchImpl:async url=>{
    if (url.includes('kartverket')) return {ok:true,json:async()=>({adresser:[{...address,adressetekst:'Progress Street 7'}]})};
    return new Promise(resolve => { finishPhoton=()=>resolve({ok:false}); });
  }});
  const results = await early;
  assert.equal(results[0].spotLabel,'Progress Street 7');
  finishPhoton();
  assert.equal((await search)[0].city,'Oslo');
});

test('street-level Photon matches are labelled without inventing a house number', async () => {
  const { parsePhotonResults, formatPhotonFeature } = await import('../public/js/address-search.js');
  const street = {...photonPlace('Kirkeveien', 'Oslo'), properties:{name:'Kirkeveien',city:'Oslo',country:'Norway',osm_key:'highway',osm_value:'residential'}};
  const house = {...street, properties:{...street.properties,name:'',street:'Kirkeveien',housenumber:'1'}};
  const stop = {...street, properties:{...street.properties,name:'Kirkeveien bus stop',osm_value:'bus_stop'}};
  const [roadResult, houseResult, stopResult] = parsePhotonResults({features:[street,house,stop]}, {city:'Oslo'});
  assert.equal(roadResult.spotLabel,'Kirkeveien');
  assert.match(roadResult.secondary,/^Street · Oslo · Norway$/);
  assert.doesNotMatch(roadResult.spotLabel,/22/);
  assert.equal(houseResult.spotLabel,'Kirkeveien 1');
  assert.doesNotMatch(houseResult.secondary,/^Street/);
  assert.doesNotMatch(stopResult.secondary,/^Street/);
  assert.doesNotMatch(formatPhotonFeature(street).secondary,/^Street/);
});
