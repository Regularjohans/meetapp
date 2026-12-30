"""Reject an exported IPA that omits the app's privacy disclosure or release code."""
import json
import plistlib
import re
import sys
import zipfile
from pathlib import Path

repo = Path(__file__).resolve().parents[2]
ipas = list(Path(sys.argv[1]).glob('*.ipa'))
assert len(ipas) == 1, 'Expected exactly one exported IPA'
expected_privacy = plistlib.loads((repo / 'ios/App/App/PrivacyInfo.xcprivacy').read_bytes())
expected_info = plistlib.loads((repo / 'ios/App/App/Info.plist').read_bytes())
versions = set(re.findall(r'CURRENT_PROJECT_VERSION = (\d+);', (repo / 'ios/App/App.xcodeproj/project.pbxproj').read_text()))
assert len(versions) == 1, 'Debug/release build numbers must agree'
with zipfile.ZipFile(ipas[0]) as archive:
    info = plistlib.loads(archive.read('Payload/App.app/Info.plist'))
    assert info['CFBundleIdentifier'] == 'app.wannajoin.mobile'
    assert info['CFBundleVersion'] == next(iter(versions))
    # Geolocation's linked SDK requires both strings even though the plugin
    # requests only when-in-use access. The app must not enable background GPS.
    for key in ('NSLocationWhenInUseUsageDescription', 'NSLocationAlwaysAndWhenInUseUsageDescription'):
        assert isinstance(info.get(key), str) and info[key].strip(), f'Missing location purpose string: {key}'
        assert info[key] == expected_info[key], f'Bundled location purpose differs from source: {key}'
    assert 'location' not in info.get('UIBackgroundModes', []), 'Background location must remain disabled'
    config = json.loads(archive.read('Payload/App.app/capacitor.config.json'))
    assert config['ios']['contentInset'] == 'never', 'iOS safe-area spacing must be owned by CSS'
    assert config['plugins']['StatusBar']['overlaysWebView'] is True, 'Status bar overlay must match CSS safe-area layout'
    assert config['appendUserAgent'] == 'WannaJoin/1.0 (+https://regularjohans.github.io/wannajoin/)', 'Map requests must identify the app'
    privacy = plistlib.loads(archive.read('Payload/App.app/PrivacyInfo.xcprivacy'))
    assert privacy == expected_privacy, 'Bundled privacy manifest differs from release source'
    device_ids = [item for item in privacy['NSPrivacyCollectedDataTypes'] if item['NSPrivacyCollectedDataType'] == 'NSPrivacyCollectedDataTypeDeviceID']
    assert len(device_ids) == 1, 'App privacy manifest must declare push device identifiers'
    device = device_ids[0]
    assert device['NSPrivacyCollectedDataTypeLinked'] is True
    assert device['NSPrivacyCollectedDataTypeTracking'] is False
    assert device['NSPrivacyCollectedDataTypePurposes'] == ['NSPrivacyCollectedDataTypePurposeAppFunctionality']
    for relative in [
        'public/js/app.js', 'public/js/constants.js', 'public/js/categories.js',
        'public/js/activity-data.js', 'public/js/live-store.js', 'public/js/demo-store.js',
        'public/js/ui/category-picker.js', 'public/js/ui/post.js', 'public/js/ui/explore.js',
        'public/js/ui/me.js', 'public/js/ui/comments.js', 'public/js/ui/post-comments.js', 'public/js/ui/feed.js',
        'public/js/notifications.js', 'public/js/comment-notifications.js', 'public/js/store.js',
        'public/js/safety.js', 'public/js/ui/active.js',
        'public/styles.css', 'public/sw.js', 'public/legal/privacy.html',
        'public/js/ui/meeting-map.js', 'public/meeting-map.css',
        'public/vendor/leaflet/leaflet.js', 'public/vendor/leaflet/leaflet.css',
    ]:
        assert archive.read('Payload/App.app/' + relative) == (repo / relative).read_bytes(), f'Bundled release code differs: {relative}'
print('Verified exported IPA: both location purpose strings match source and background location is disabled; app privacy manifest includes linked, nontracking Device ID for app functionality; release version, categories, notification settings and deep links, account deletion, service worker and privacy policy match source.')
