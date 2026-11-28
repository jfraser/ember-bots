import { expect, test } from 'bun:test';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import type { RequestOptions } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { NsisUpdater } from 'electron-updater';
import { UpdateController } from '../electron/updates';

// Exercise electron-updater's real header merge, GitHub feed, release metadata and local
// staged-rollout check. The only fake is the I/O boundary: no Electron or GitHub service.
test('GitHub update checks never send the installation ID, but still honor local rollout eligibility', async () => {
  const home = await mkdtemp(join(tmpdir(), 'ember-update-privacy-'));
  const id = 'd73407c6-7159-48df-bfcc-35d7ffffeeee'; // valid UUID; above the 50% rollout threshold
  try {
    await writeFile(join(home, '.updaterId'), id);
    const updater = new NsisUpdater(null, {
      name: 'test', version: '1.0.0', isPackaged: true, userDataPath: home, baseCachePath: home,
      appUpdateConfigPath: join(home, 'unused'), whenReady: async () => {}, onQuit() {}, quit() {}, relaunch() {},
    });
    updater.logger = null;
    const requests: RequestOptions[] = [];
    Object.assign(updater, { httpExecutor: { request: async (options: RequestOptions) => {
      requests.push(options);
      if (options.path?.endsWith('.atom')) return '<feed><entry><link href="/test/test/releases/tag/v2.0.0"/></entry></feed>';
      if (options.path?.endsWith('/latest')) return JSON.stringify({ tag_name: 'v2.0.0' });
      if (options.path?.endsWith('.yml')) return 'version: 2.0.0\nstagingPercentage: 50\n';
      throw new Error(`Unexpected update request: ${options.path}`);
    } } });
    updater.setFeedURL({ provider: 'github', owner: 'test', repo: 'test' });
    const controller = new UpdateController(updater, '1.0.0', { enabled: true, supported: true }, () => {}, () => {});
    expect(await controller.action('check')).toMatchObject({ phase: 'idle', lastCheckResult: 'current' });
    expect(requests).toHaveLength(3);
    for (const request of requests) {
      expect(JSON.stringify(request)).not.toContain(id);
      expect(request.headers?.['x-user-staging-id'] || '').toBe('');
    }
    controller.dispose();
  } finally { await rm(home, { recursive: true, force: true }); }
});
