import test from 'node:test';
import assert from 'node:assert/strict';
import { requestLiveGPS, getDemoGPS } from '../public/js/safety.js';

const position = { coords: { latitude: 59.91273456, longitude: 10.74609876, accuracy: 8.6 }, timestamp: Date.UTC(2026, 11, 20, 18) };
const expectedOptions = { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 };

function globals(t, values) {
  const originals = Object.fromEntries(Object.keys(values).map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  for (const [key, value] of Object.entries(values)) Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  t.after(() => {
    for (const [key, descriptor] of Object.entries(originals)) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  });
}

function nativeFixture(t, { platform = 'ios', permissions = { location: 'granted' }, permissionError, positionError } = {}) {
  const calls = [];
  const geolocation = {
    requestPermissions: async () => { calls.push(['permission']); if (permissionError) throw permissionError; return permissions; },
    getCurrentPosition: async options => { calls.push(['position', options]); if (positionError) throw positionError; return position; },
  };
  const capacitor = { isNativePlatform: () => true, getPlatform: () => platform, isPluginAvailable: () => true, Plugins: { Geolocation: geolocation } };
  globals(t, { window: { Capacitor: capacitor }, navigator: { geolocation: { getCurrentPosition: () => { throw new Error('Native GPS must not fall back to WebView GPS'); } } } });
  return { calls, geolocation, capacitor };
}

for (const platform of ['ios', 'android']) {
  test(`${platform} requests one precise current fix and preserves its accuracy and timestamp`, async t => {
    const { calls } = nativeFixture(t, { platform });
    const cleared = t.mock.method(globalThis, 'clearTimeout');
    const result = await requestLiveGPS();
    assert.deepEqual(calls, [['permission'], ['position', expectedOptions]]);
    assert.deepEqual(result, { lat: 59.912735, lng: 10.746099, accuracy: 9, capturedAt: '2026-12-20T18:00:00.000Z' });
    assert.equal(cleared.mock.callCount(), 1, 'Successful position must clear its deadline');
    assert.equal('simulated' in result, false);
  });

  for (const stage of ['permission-status', 'permission-request', 'position-request']) {
    test(`${platform} ${stage} denial gives its own platform settings path`, async t => {
      const pluginError = { code: 'OS-PLUG-GLOC-0003', message: 'Location permission request was denied.' };
      const { calls } = nativeFixture(t, {
        platform,
        ...(stage === 'permission-status' ? { permissions: { location: 'denied' } } : {}),
        ...(stage === 'permission-request' ? { permissionError: pluginError } : {}),
        ...(stage === 'position-request' ? { positionError: pluginError } : {}),
      });
      await assert.rejects(requestLiveGPS(), error => {
        assert.equal(error.code, 'PERMISSION_DENIED');
        assert.equal(error.title, 'Location permission was denied');
        if (platform === 'ios') {
          assert.match(error.recovery, /Settings → Privacy & Security → Location Services → Wanna Join\?/);
          assert.match(error.recovery, /While Using the App/);
          assert.match(error.recovery, /Precise Location/);
          assert.doesNotMatch(error.recovery, /Apps|Permissions|browser/);
        } else {
          assert.match(error.recovery, /Settings → Apps → Wanna Join\? → Permissions → Location/);
          assert.match(error.recovery, /precise location/);
          assert.doesNotMatch(error.recovery, /Privacy & Security|browser/);
        }
        return true;
      });
      assert.equal(calls.filter(call => call[0] === 'position').length, stage === 'position-request' ? 1 : 0);
    });
  }
}

test('Android approximate-only permission asks for precise access before requesting a fix', async t => {
  const { calls } = nativeFixture(t, { platform: 'android', permissions: { location: 'denied', coarseLocation: 'granted' } });
  await assert.rejects(requestLiveGPS(), error => error.code === 'PRECISE_LOCATION_REQUIRED' && /Use precise location/.test(error.recovery));
  assert.deepEqual(calls, [['permission']]);
});

for (const [platform, pluginCode, expectedCode] of [
  ['ios', 'OS-PLUG-GLOC-0007', 'LOCATION_SERVICES_DISABLED'],
  ['android', 'OS-PLUG-GLOC-0007', 'LOCATION_SERVICES_DISABLED'],
  ['android', 'OS-PLUG-GLOC-0009', 'LOCATION_SERVICES_DISABLED'],
  ['ios', 'OS-PLUG-GLOC-0008', 'PERMISSION_RESTRICTED'],
  ['android', 'OS-PLUG-GLOC-0010', 'TIMEOUT'],
  ['android', 'OS-PLUG-GLOC-0016', 'LOCATION_SETTINGS_ERROR'],
  ['ios', 'OS-PLUG-GLOC-0002', 'POSITION_UNAVAILABLE'],
]) {
  test(`${platform} ${pluginCode} stays distinct from permission denial`, async t => {
    nativeFixture(t, { platform, ...(pluginCode === 'OS-PLUG-GLOC-0007' ? { permissionError: { code: pluginCode } } : { positionError: { code: pluginCode } }) });
    await assert.rejects(requestLiveGPS(), error => {
      assert.equal(error.code, expectedCode);
      assert.ok(error.title && error.recovery);
      if (expectedCode === 'LOCATION_SERVICES_DISABLED') {
        assert.match(error.recovery, platform === 'ios' ? /Privacy & Security → Location Services/ : /Turn on Location/);
        assert.doesNotMatch(error.recovery, /Apps →|Wanna Join\? →/);
      }
      if (expectedCode === 'PERMISSION_RESTRICTED') assert.match(error.recovery, /Screen Time|administrator/);
      if (expectedCode === 'TIMEOUT') assert.match(error.recovery, /window or outdoors/);
      return true;
    });
  });
}

for (const missing of ['plugin', 'method', 'availability', 'bridge-error']) {
  test(`native ${missing} failure never falls back to WebView or simulated GPS`, async t => {
    const { capacitor, geolocation } = nativeFixture(t);
    if (missing === 'plugin') delete capacitor.Plugins.Geolocation;
    if (missing === 'method') delete geolocation.requestPermissions;
    if (missing === 'availability') capacitor.isPluginAvailable = () => false;
    if (missing === 'bridge-error') geolocation.getCurrentPosition = async () => { throw { code: 'UNIMPLEMENTED' }; };
    await assert.rejects(requestLiveGPS(), error => error.code === 'UNSUPPORTED' && /reopen/.test(error.recovery) && /update/.test(error.recovery));
  });
}

for (const late of ['resolve', 'reject']) {
  test(`native deadline starts after permission and consumes a late ${late} without returning coordinates`, async t => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const { geolocation, calls } = nativeFixture(t);
    let grantPermission, finishPosition;
    geolocation.requestPermissions = () => new Promise(resolve => { grantPermission = resolve; });
    geolocation.getCurrentPosition = options => {
      calls.push(['position', options]);
      return new Promise((resolve, reject) => { finishPosition = late === 'resolve' ? resolve : reject; });
    };
    let settled = false;
    const pending = requestLiveGPS().then(value => ({ value }), error => ({ error })).then(result => { settled = true; return result; });
    t.mock.timers.tick(30000);
    await Promise.resolve();
    assert.equal(settled, false, 'System permission dialog must not time out');
    assert.deepEqual(calls, []);
    grantPermission({ location: 'granted' });
    await Promise.resolve();
    assert.deepEqual(calls, [['position', expectedOptions]]);
    t.mock.timers.tick(11999);
    await Promise.resolve();
    assert.equal(settled, false);
    t.mock.timers.tick(1);
    const result = await pending;
    assert.equal(result.error.code, 'TIMEOUT');
    finishPosition(late === 'resolve' ? position : new Error('Late native failure'));
    await Promise.resolve();
    await Promise.resolve();
    assert.equal(await pending, result);
    assert.equal(result.value, undefined);
  });
}

test('a failed native request clears its deadline and the next attempt can succeed', async t => {
  const { geolocation } = nativeFixture(t, { positionError: { code: 'OS-PLUG-GLOC-0010' } });
  const cleared = t.mock.method(globalThis, 'clearTimeout');
  await assert.rejects(requestLiveGPS(), error => error.code === 'TIMEOUT');
  assert.equal(cleared.mock.callCount(), 1);
  geolocation.getCurrentPosition = async () => position;
  assert.equal((await requestLiveGPS()).lat, 59.912735);
  assert.equal(cleared.mock.callCount(), 2);
});

test('web GPS retains its one-shot options and browser-specific permission recovery', async t => {
  let options;
  const geolocation = { getCurrentPosition: (success, _failure, supplied) => { options = supplied; success(position); } };
  globals(t, { window: { Capacitor: { isNativePlatform: () => false, Plugins: {} } }, navigator: { geolocation } });
  assert.equal((await requestLiveGPS()).lng, 10.746099);
  assert.deepEqual(options, expectedOptions);
  for (const [code, expected] of [[1, 'PERMISSION_DENIED'], [2, 'POSITION_UNAVAILABLE'], [3, 'TIMEOUT'], [99, 'POSITION_UNAVAILABLE']]) {
    geolocation.getCurrentPosition = (_success, failure) => failure({ code });
    await assert.rejects(requestLiveGPS(), error => {
      assert.equal(error.code, expected);
      if (code === 1) assert.match(error.recovery, /browser address bar/);
      return true;
    });
  }
});

test('unsupported web GPS rejects and only the explicit demo helper returns simulated coordinates', async t => {
  globals(t, { window: {}, navigator: {} });
  await assert.rejects(requestLiveGPS(), error => error.code === 'UNSUPPORTED');
  const demo = getDemoGPS('Oslo');
  assert.equal(demo.simulated, true);
  assert.equal(demo.accuracy, 12);
  assert.ok(Number.isFinite(demo.lat) && Number.isFinite(demo.lng));
});
