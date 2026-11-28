// Manual regeneration from the repo root (NOT part of test setup). Use the old Kiln's
// lockfile, doc definitions and blocking AskTool; do not rebuild with the SDK under test.
//   fixture=$PWD/packages/kiln/test/fixtures/pi-durable-1.5.0
//   (set -eu; tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
//    git archive fba40d433e4e5d6cc70b13e90836232b910480ca packages/kiln | tar -x -C "$tmp"
//    cd "$tmp/packages/kiln"; cp "$fixture/generate.mjs" .; bun install --frozen-lockfile
//    mkdir "$tmp/home"; HOME="$tmp/home" HEARTH_HOME="$tmp/home" bun generate.mjs > "$tmp/legacy.sql"
//    cp "$tmp/legacy.sql" "$fixture/legacy.sql")
// `bun install --offline --frozen-lockfile` works with the historical packages cached.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BACKGROUND_CONTEXT as ctx } from '@earendil-works/chord/context';
import { createModels } from '@earendil-works/pi-ai/models';
import { fauxAssistantMessage, fauxProvider, fauxToolCall } from '@earendil-works/pi-ai/providers/faux';
import { createRegistry, Harness, ProviderDoc } from '@earendil-works/pi-durable';
import { openNodeSqliteStorage } from '@earendil-works/pi-durable/storage/sqlite/node';
import { AskTool, pendingQuestions, QuestionsDoc } from './src/ask.ts';
import { MetaDoc } from './src/meta.ts';
import { SessionsDoc } from './src/sessions.ts';

assert.equal(JSON.parse(readFileSync(new URL('./node_modules/@earendil-works/pi-durable/package.json', import.meta.url))).version, '1.5.0');
const epoch = Date.UTC(2001, 0, 1);
Date.now = () => epoch; // All timestamps (including the faux provider's) are historical.
const models = createModels();
const faux = fauxProvider({ api: 'faux-labels' });
models.setProvider(faux.provider);
faux.setResponses([{ ...fauxAssistantMessage([fauxToolCall('ask', { question: 'Which synthetic label?' },
  { id: 'label-call' })], { stopReason: 'toolUse' }), durationMs: 1 }]);
const registry = createRegistry();
registry.install({ name: 'ask', tools: [AskTool] });
const dir = mkdtempSync(join(tmpdir(), 'kiln-v150-writer-'));
const db = join(dir, 'hearth.sqlite');
const harness = await Harness.open(await openNodeSqliteStorage(db), { models, registry, now: () => epoch }, ctx);
try {
  const create = () => harness.createConversation({ ownership: { kind: 'ownerless' },
    agent: { model: { provider: 'faux', modelId: 'faux-1' } },
    init: async (tx, id) => { (await tx.doc(ProviderDoc, id)).sessionId = `fixture-${id}`; },
  }, ctx);
  const leader = await create();
  const worker = await create();
  const idle = await create();
  await harness.commit(async tx => {
    Object.assign(await tx.doc(MetaDoc, worker.id), { kind: 'worker', title: 'Label worker', lead: { host: 'local', conversationId: leader.id } });
    const crew = await tx.doc(SessionsDoc, leader.id);
    crew.generation = 1;
    crew.spawnedAt = [epoch];
    crew.items.labels = { kind: 'worker', conversationId: worker.id, title: 'Label worker', spawnedAt: epoch,
      state: 'running', generation: 1, briefRequestId: 'brief', delivery: 'thread', taskLifecycle: 'explicit' };
    // No nonterminal SDK task/submission in the leader: only its Questions doc protects it.
    (await tx.doc(QuestionsDoc, leader.id)).items.color = { conversationId: String(leader.id), key: 'color',
      question: 'Choose a color?', mode: 'async', options: [], status: 'pending', revision: 1 };
    await tx.appendEntry(leader.id, { kind: 'pi.user', model: [{ role: 'user', content: 'Pick a color', timestamp: epoch }] });
    await tx.appendEntry(leader.id, { kind: 'hearth.note', data: { text: 'Awaiting a color' } });
    // Old and genuinely idle: a positive control for BOTH prune policies.
    await tx.appendEntry(idle.id, { kind: 'pi.user', model: [{ role: 'user', timestamp: epoch,
      content: [{ type: 'image', mimeType: 'image/png', data: 'AQID' }] }] });
  }, ctx);
  await worker.submit({ type: 'input', requestId: 'brief', content: 'Choose a label' }, ctx);
  // Wait for the old tool's durable commit, not a timing guess about the scheduler.
  for (let attempt = 0; !(await pendingQuestions(harness, [worker.id], ctx)).length; attempt++) {
    assert(attempt < 500, 'legacy ask never reached its durable wait');
    await Bun.sleep(10);
  }
  for (const [requestId, content, whenBusy] of [['steer', 'Use plain text', 'steer'], ['follow-up', 'Summarize the label', 'followUp']]) {
    const sub = await worker.submit({ type: 'input', requestId, content, whenBusy }, ctx);
    assert.equal((await sub.status(ctx)).status, 'queued');
  }
  // A consistent logical SQLite dump, including committed WAL data. Closing the harness
  // first would cancel the in-flight invocation and no longer model an interrupted process.
  process.stdout.write(execFileSync('python3', ['-c', `import sqlite3, sys
from pathlib import Path
conn = sqlite3.connect(Path(sys.argv[1]).as_uri() + '?mode=ro', uri=True)
conn.execute('BEGIN')
print('\\n'.join(conn.iterdump()))`, db]));
} finally {
  await harness.close(ctx);
  rmSync(dir, { recursive: true, force: true });
}
