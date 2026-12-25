import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_MOBILE_CONFIG,
  buildAndroidBuildScript,
  buildCapacitorConfigTs,
  buildIosBuildScript,
  buildIosExportOptionsPlist,
  buildMobileGitHubWorkflow,
  buildStoreSubmissionGuide,
  validateMobileConfig,
} from './mobileConfig';

test('validateMobileConfig accepts default production configuration', () => {
  const res = validateMobileConfig(DEFAULT_MOBILE_CONFIG);
  assert.equal(res.valid, true);
  assert.equal(Object.keys(res.errors).length, 0);
});

test('validateMobileConfig rejects invalid bundleId, shortName length, version, and http URL', () => {
  const res = validateMobileConfig({
    ...DEFAULT_MOBILE_CONFIG,
    shortName: 'SentinelWinTooLongName',
    bundleId: 'sentinelwin',
    version: '1.0',
    buildNumber: 0,
    apiBaseUrl: 'http://insecure.example.com',
    backgroundColor: 'dark',
    allowCleartext: false,
  });

  assert.equal(res.valid, false);
  assert.ok(res.errors.shortName);
  assert.ok(res.errors.bundleId);
  assert.ok(res.errors.version);
  assert.ok(res.errors.buildNumber);
  assert.ok(res.errors.apiBaseUrl);
  assert.ok(res.errors.backgroundColor);
});

test('validateMobileConfig allows http URL when allowCleartext is enabled', () => {
  const res = validateMobileConfig({
    ...DEFAULT_MOBILE_CONFIG,
    apiBaseUrl: 'http://192.168.1.50:3000',
    allowCleartext: true,
  });
  assert.equal(res.valid, true);
});

test('generators produce consistent bundleId, version, and build number across targets', () => {
  const cfg = {
    ...DEFAULT_MOBILE_CONFIG,
    bundleId: 'com.acme.sentinel',
    version: '2.4.1',
    buildNumber: 42,
  };

  const cap = buildCapacitorConfigTs(cfg);
  assert.ok(cap.includes("appId: 'com.acme.sentinel'"));
  assert.ok(cap.includes("releaseType: 'AAB'"));

  const android = buildAndroidBuildScript(cfg);
  assert.ok(android.includes('bundleRelease'));
  assert.ok(android.includes('versionCode 42'));
  assert.ok(android.includes('versionName \\"2.4.1\\"') || android.includes('2.4.1'));

  const ios = buildIosBuildScript(cfg);
  assert.ok(ios.includes('agvtool new-marketing-version "2.4.1"'));
  assert.ok(ios.includes('agvtool new-version -all "42"'));

  const plist = buildIosExportOptionsPlist(cfg);
  assert.ok(plist.includes('<key>com.acme.sentinel</key>'));

  const wf = buildMobileGitHubWorkflow(cfg);
  assert.ok(wf.includes('ubuntu-latest'));
  assert.ok(wf.includes('macos-15'));

  const guide = buildStoreSubmissionGuide(cfg);
  assert.ok(guide.includes('com.acme.sentinel'));
  assert.ok(guide.includes('app-icon-1024.png'));
});
