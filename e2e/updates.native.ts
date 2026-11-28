import { isolatedNativeEnvironment } from './fixtures/nativeEnvironment';
import { _electron as electron, expect, test, type ElectronApplication } from '@playwright/test';
import { constants, copyFile, mkdtemp, mkdir, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { createRequire } from 'node:module';

import { createHash } from 'node:crypto';
import { createServer, type ServerResponse } from 'node:http';
import type {} from '../src/types';

const loadPackage = createRequire(resolve('package.json'));
test('update IPC is disabled in development and rejects an untrusted renderer', async () => {
  const home = await mkdtemp(join(tmpdir(), 'ember-updates-native-'));
  await mkdir(join(home, '.ember'));
  await mkdir(join(home, 'openchamber'));
  await writeFile(join(home, '.ember/settings.json'), JSON.stringify({ localHarnessEnabled: false, piEndpoints: [] }));
  await writeFile(join(home, 'openchamber/settings.json'), JSON.stringify({ desktopHosts: [] }));
  const bootstrap = join(home, 'bootstrap.cjs');
  await writeFile(bootstrap, `const { app } = require('electron');
if (require('node:os').homedir() !== process.env.HOME) throw new Error('Test home is not isolated');
app.setPath('userData', process.env.EMBER_TEST_PROFILE);
app.setPath('sessionData', process.env.EMBER_TEST_PROFILE);
require(process.env.EMBER_TEST_ENTRY);`);
  const env = { ...isolatedNativeEnvironment(home), HOME: home, EMBER_DATA_DIR: join(home, '.ember'), OPENCHAMBER_DATA_DIR: join(home, 'openchamber'), EMBER_TEST_PROFILE: join(home, 'profile'), EMBER_TEST_ENTRY: resolve('dist-electron/main.js') };
  const app = await electron.launch({ executablePath: loadPackage('electron') as string, args: [bootstrap], env });
  try {
    const page = await app.firstWindow();
    await expect.poll(() => page.evaluate(async () => (await window.ember.getUpdateState?.())?.phase)).toBe('disabled');
    expect(await page.evaluate(async () => (await window.ember.updateAction?.('restart'))?.phase)).toBe('disabled');
    const rejected = await app.evaluate(async ({ BrowserWindow }, preload) => {
      const probe = new BrowserWindow({ show: false, webPreferences: { preload, contextIsolation: true, nodeIntegration: false } });
      try {
        await probe.loadURL('data:text/html,<title>Untrusted update IPC probe</title>');
        return await probe.webContents.executeJavaScript(`Promise.all([
          ...['check','download','restart'].map(action => window.ember.updateAction(action)),
          window.ember.setSettings({ updateCheckConsent: 'allowed' }),
        ].map(call => call.then(() => false, error => /Untrusted IPC sender/i.test(error.message))))`);
      } finally { probe.destroy(); }
    }, resolve('dist-electron/preload.js'));
    expect(rejected).toEqual([true, true, true, true]);
  } finally { await app.close(); await rm(home, { recursive: true, force: true }); }
});

const metadataPath = `/latest-linux${process.arch === 'x64' ? '' : `-${process.arch}`}.yml`;
const redirectPath = '/redirected-metadata.yml';
const artifactPath = '/fixture.AppImage';
const oldImage = 'untouched local fixture';
const newImage = Buffer.from('#!/bin/sh\n# Inert, even if an install-on-quit regression runs it.\nexit 0\n');
const sha512 = createHash('sha512').update(newImage).digest('base64');
const metadata = JSON.stringify({ version: '1.1.0', files: [{ url: artifactPath, sha512, size: newImage.length }] });

/** Stage the stable distribution marker and generic feed *only* under this test's resources.
 * Electron detects a packaged Linux app by its executable; don't patch isPackaged, force a dev
 * update config, replace autoUpdater, or intercept traffic on its dedicated Electron session. */
async function stageApp(home: string, feed: string) {
  const runtime = join(home, 'runtime');
  const source = loadPackage('electron') as string;
  const executable = join(runtime, 'ember-fixture');
  const resources = join(runtime, 'resources');
  const app = join(resources, 'app');
  await mkdir(app, { recursive: true });
  await copyFile(source, executable, constants.COPYFILE_FICLONE);
  for (const name of await readdir(dirname(source))) {
    if (name !== basename(source) && name !== 'resources') await symlink(join(dirname(source), name), join(runtime, name));
  }
  for (const name of ['dist-electron', 'dist', 'node_modules']) await symlink(resolve(name), join(app, name));
  await writeFile(join(app, 'package.json'), JSON.stringify({ name: 'ember-fixture', version: '1.0.0', main: 'dist-electron/main.js', emberUpdateChannel: 'stable' }));
  await writeFile(join(resources, 'app-update.yml'), `provider: generic\nurl: ${feed}/\nupdaterCacheDirName: fixture-updater\n`);
  return executable;
}

/** Observe requests where disclosure happens. No production code knows about this fixture. */
async function createFixture(home: string) {
  const requests: { path: string; stagingIdSent: boolean }[] = [];
  let redirect: 'none' | 'hold-first' | 'follow' = 'none';
  let held: ServerResponse | undefined;
  const sendRedirect = (res: ServerResponse) => res.writeHead(302, { Location: `${feed}${redirectPath}` }).end();
  const server = createServer((req, res) => {
    const path = new URL(req.url!, 'http://127.0.0.1').pathname;
    requests.push({ path, stagingIdSent: 'x-user-staging-id' in req.headers });
    if (path === metadataPath && redirect === 'hold-first' && !held) held = res;
    else if (path === metadataPath && redirect !== 'none') sendRedirect(res);
    else if (path === metadataPath || path === redirectPath) res.end(metadata);
    else if (path === artifactPath) res.end(newImage);
    else res.writeHead(404).end();
  });
  await new Promise<void>((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('No loopback feed port');
  const feed = `http://127.0.0.1:${address.port}`;
  let app: ElectronApplication | undefined;
  const close = async () => { if (app) { await app.close(); app = undefined; } };
  const settings = join(home, '.ember/settings.json');
  const receipt = join(home, '.ember/update-checks.json');
  const env = isolatedNativeEnvironment(home);
  // EMBER_DATA_DIR denotes a Canary. Stable uses ~/.ember in the throwaway HOME.
  delete env.EMBER_DATA_DIR;
  env.APPIMAGE = join(home, 'original.AppImage');
  return {
    async prepare(legacy?: boolean) {
      await mkdir(join(home, '.ember'));
      await mkdir(join(home, 'openchamber'));
      await writeFile(settings, JSON.stringify({ automaticUpdateChecks: legacy, localHarnessEnabled: false, piEndpoints: [], remoteAccessEnabled: false }));
      await writeFile(join(home, 'openchamber/settings.json'), '{"desktopHosts":[]}');
      await writeFile(env.APPIMAGE, oldImage);
      return stageApp(home, feed);
    },
    async open(executable: string) {
      app = await electron.launch({ executablePath: executable, env, args: [
        `--user-data-dir=${join(home, 'profile')}`, '--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
      ] });
      const page = await app.firstWindow();
      expect(await app.evaluate(({ app }) => app.isPackaged)).toBe(true);
      await expect.poll(() => page.evaluate(async () => (await window.ember.getUpdateState!())?.supported)).toBe(true);
      return page;
    },
    close, receipt, image: env.APPIMAGE,
    wake: () => app!.evaluate(({ powerMonitor }) => powerMonitor.emit('resume')),
    paths: () => requests.map(request => request.path),
    holdRedirect: () => { redirect = 'hold-first'; },
    releaseRedirect: () => { redirect = 'follow'; sendRedirect(held!); },
    async dispose() {
      held?.destroy();
      try { await close(); } finally {
        server.closeAllConnections();
        await new Promise<void>(resolve => server.close(() => resolve()));
      }
    },
    checkPrivacy: () => expect(requests.filter(request => request.stagingIdSent)).toEqual([]),
  };
}

const packaged = test.extend<{ feed: Awaited<ReturnType<typeof createFixture>> }>({
  // eslint-disable-next-line no-empty-pattern -- Playwright requires a destructured fixture argument.
  feed: async ({}, use) => {
    test.skip(process.platform !== 'linux', 'This fixture exercises the Linux AppImage provider.');
    const home = await mkdtemp(join(tmpdir(), 'ember-update-consent-'));
    try {
      const feed = await createFixture(home);
      try { await use(feed); } finally { await feed.dispose(); }
    } finally { await rm(home, { recursive: true, force: true }); }
  },
});

for (const legacy of [undefined, true, false]) {
  packaged(`eligible startup and unrelated writes never grant permission (legacy ${legacy ?? 'absent'})`, async ({ feed }) => {
    const executable = await feed.prepare(legacy);
    let page = await feed.open(executable);
    const before = await page.evaluate(async () => (await window.ember.getSettings()).updateCheckConsent);
    expect(before).toBe(legacy === false ? 'declined' : undefined);
    await page.evaluate(() => window.ember.setSettings({ theme: 'clay' }));
    // Even a stale desktop snapshot containing 'allowed' isn't the single-key consent action.
    await page.evaluate(() => window.ember.setSettings({ updateCheckConsent: 'allowed', theme: 'graphite' }));
    await feed.close();
    page = await feed.open(executable);
    expect(await page.evaluate(async () => (await window.ember.getSettings()).theme)).toBe('graphite');
    expect(await feed.wake()).toBe(true);
    // No cooldown can mask a buggy grant: this is a fresh profile with no attempt receipt.
    await expect(readFile(feed.receipt)).rejects.toMatchObject({ code: 'ENOENT' });
    expect(feed.paths()).toEqual([]);
    expect(await page.evaluate(() => window.ember.updateAction!('check'))).toMatchObject({ phase: 'available', version: '1.1.0' });
    expect(await page.evaluate(async () => (await window.ember.getSettings()).updateCheckConsent)).toBe(before);
    await feed.close();
    expect(feed.paths()).toEqual([metadataPath]);
    feed.checkPrivacy();
  });
}

packaged('local opt-in survives restart; metadata is not a download, and quit is not install', async ({ feed }) => {
  const executable = await feed.prepare(false);
  let page = await feed.open(executable);
  await page.evaluate(() => window.ember.setSettings({ updateCheckConsent: 'allowed' }));
  await feed.wake();
  await expect.poll(() => page.evaluate(async () => (await window.ember.getUpdateState!()).phase)).toBe('available');
  await feed.close();
  expect(feed.paths()).toEqual([metadataPath]);
  // Reset only the cadence fixture (while Ember is stopped), not the consent record.
  await rm(feed.receipt);
  page = await feed.open(executable);
  await expect.poll(() => page.evaluate(async () => (await window.ember.getUpdateState!()).phase)).toBe('available');
  expect(feed.paths()).toEqual([metadataPath, metadataPath]);
  expect(await page.evaluate(() => window.ember.updateAction!('download'))).toMatchObject({ phase: 'downloaded' });
  expect(feed.paths().slice(2)).toContain(artifactPath);
  await feed.close();
  expect(await readFile(feed.image, 'utf8')).toBe(oldImage);
  feed.checkPrivacy();
});

packaged('revoking a background check blocks its next network hop but not a later manual check', async ({ feed }) => {
  const executable = await feed.prepare();
  let page = await feed.open(executable);
  feed.holdRedirect();
  await page.evaluate(() => window.ember.setSettings({ updateCheckConsent: 'allowed' }));
  await feed.wake();
  await expect.poll(feed.paths).toEqual([metadataPath]);
  await page.evaluate(() => window.ember.setSettings({ updateCheckConsent: 'declined' }));
  feed.releaseRedirect();
  // Manual is serialized behind the quiet check. It must successfully follow the same redirect
  // that background checking could no longer follow, without granting ongoing permission.
  expect(await page.evaluate(() => window.ember.updateAction!('check'))).toMatchObject({ phase: 'available' });
  await feed.close();
  const manualOnlyFollowed = [metadataPath, metadataPath, redirectPath];
  expect(feed.paths()).toEqual(manualOnlyFollowed);
  await rm(feed.receipt);
  page = await feed.open(executable);
  expect(await page.evaluate(async () => (await window.ember.getSettings()).updateCheckConsent)).toBe('declined');
  await feed.wake();
  await feed.close();
  expect(feed.paths()).toEqual(manualOnlyFollowed);
  await expect(readFile(feed.receipt)).rejects.toMatchObject({ code: 'ENOENT' });
  feed.checkPrivacy();
});
