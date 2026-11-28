import { expect, test } from 'bun:test';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createSettingsFileController } from '../electron/settingsFile';
import { redactRemoteSettings, withoutDesktopOnlySettings } from '../electron/transport';
import { localUpdateCheckChoice, storedUpdateCheckConsent, UpdateCheckPermission } from '../electron/updateCheckConsent';

test('only an explicit new grant is consent; migrate a legacy refusal without inventing a grant', () => {
  for (const legacy of [undefined, null, true, 1, 'true', 'false']) {
    for (const choice of [undefined, 'skipped', 'Allowed', '', 1, true, false, null, { allowed: true }]) {
      expect(storedUpdateCheckConsent({ automaticUpdateChecks: legacy, updateCheckConsent: choice })).toBeUndefined();
    }
  }
  expect(storedUpdateCheckConsent({ automaticUpdateChecks: false })).toBe('declined');
  expect(storedUpdateCheckConsent({ automaticUpdateChecks: true, updateCheckConsent: 'declined' })).toBe('declined');
  expect(storedUpdateCheckConsent({ automaticUpdateChecks: false, updateCheckConsent: 'allowed' })).toBe('allowed');
});

test('a remote or unrelated settings patch cannot change the local update permission', () => {
  for (const choice of ['allowed', 'declined']) {
    expect(localUpdateCheckChoice({ updateCheckConsent: choice })).toBe(choice);
    expect(localUpdateCheckChoice({ updateCheckConsent: choice, theme: 'stone' })).toBeUndefined();
    expect(localUpdateCheckChoice(withoutDesktopOnlySettings({ updateCheckConsent: choice }))).toBeUndefined();
    expect(withoutDesktopOnlySettings({ updateCheckConsent: choice, automaticUpdateChecks: true, theme: 'stone' })).toEqual({ theme: 'stone' });
    expect(redactRemoteSettings({ updateCheckConsent: choice, piEndpoints: [] })).not.toHaveProperty('updateCheckConsent');
  }
  for (const patch of [{ automaticUpdateChecks: true }, { updateCheckConsent: true }, { onboardingDismissedAt: 123 }, null, {}]) {
    expect(localUpdateCheckChoice(patch)).toBeUndefined();
  }
});

test('a queued revoke takes effect before the write; earlier or failed saves cannot re-enable requests', async () => {
  let stored: 'allowed' | 'declined' = 'allowed';
  const permission = new UpdateCheckPermission(() => stored);
  let finishGrant!: () => void, finishRevoke!: () => void;
  const earlier = permission.save(() => new Promise<void>(r => { finishGrant = r; }));
  const later = permission.save(() => new Promise<void>(r => { finishRevoke = r; }));
  expect(permission.allowed()).toBe(false);
  finishGrant(); await earlier;
  expect(permission.allowed()).toBe(false);
  stored = 'declined'; finishRevoke(); await later;
  expect(permission.allowed()).toBe(false);
  await permission.save(async () => { stored = 'allowed'; });
  expect(permission.allowed()).toBe(true);
  await expect(permission.save(async () => { throw Error('disk full'); })).rejects.toThrow();
  expect(permission.allowed()).toBe(false);
});

test('a later onboarding health stamp never recreates a grant from a deleted settings file', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'ember-update-consent-'));
  const file = join(dir, 'settings.json');
  const settings = createSettingsFileController({ emberSettingsPath: () => file, openchamberSettingsPath: () => join(dir, 'hosts.json') });
  try {
    await settings.writeJson(file, { updateCheckConsent: 'allowed', theme: 'stone' });
    expect(settings.readEmberSettingsFile().updateCheckConsent).toBe('allowed');
    await rm(file);
    await settings.noteOnboarded(true);
    expect(JSON.parse(await readFile(file, 'utf8'))).not.toHaveProperty('updateCheckConsent');
  } finally { await rm(dir, { recursive: true, force: true }); }
});
