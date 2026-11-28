import { expect, test } from 'bun:test';
import { BACKGROUND_CONTEXT } from '@earendil-works/chord/context';
import type { TaskId, ToolExecutionApi, ToolPark, ToolRegistration } from '@earendil-works/pi-durable';
import { NodeExecutionEnv } from '@earendil-works/pi-durable/env/node';
import { withCodemodeProvenance, withFileToolProvenance } from '../src/documents';
import { withAbortRace } from '../src/interrupt';
import { watchBash } from '../src/leftovers';

// The SDK accepts a park from a wrapped tool only if the base returned that very object.
// In particular, a park is not a successful file access and has no details or output to enrich.
const parks: ToolPark[] = [
  { kind: 'sleep', until: 100, checkpoint: 'sleeping' },
  { kind: 'wait', on: [2 as TaskId], policy: 'any', checkpoint: 'waiting' },
];
for (const park of parks) {
  test(`result wrappers forward the base tool’s ${park.kind} park unchanged`, async () => {
    const base = (name: string): ToolRegistration => ({
      name, description: 'Parking fixture', parameters: { type: 'object' }, execute: async () => park,
    });
    let snapshots = 0;
    const api = {
      conversationId: 1, env: new NodeExecutionEnv({ cwd: process.cwd() }),
      snapshot: async () => { snapshots++; return { items: [{ callId: '1', absolutePath: '/example.md' }] }; },
    } as unknown as ToolExecutionApi;
    const result = (tool: ToolRegistration) => tool.execute({ path: 'example.md' }, api, BACKGROUND_CONTEXT);
    expect(await result(withAbortRace(withFileToolProvenance(base('write'))))).toBe(park);
    expect(await result(withCodemodeProvenance(base('codemode')))).toBe(park);
    expect(snapshots).toBe(0);
    let scans = 0;
    expect(await result(watchBash(base('bash'), {
      platform: 'linux', scan: () => { scans++; return { all: [], byConversation: new Map() }; },
    }))).toBe(park);
    expect(scans).toBe(1); // Before execute, not after a non-result.
  });
}
