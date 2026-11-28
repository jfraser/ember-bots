import { expect, test } from 'bun:test';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { BACKGROUND_CONTEXT as ctx } from '@earendil-works/chord/context';
import { createModels } from '@earendil-works/pi-ai/models';
import { fauxAssistantMessage, fauxProvider } from '@earendil-works/pi-ai/providers/faux';
import { createRegistry, Harness, InboxDoc, type ConversationId } from '@earendil-works/pi-durable';
import { openNodeSqliteStorage } from '@earendil-works/pi-durable/storage/sqlite/node';
import { AskTool, QuestionsDoc, pendingQuestions, replyQuestion } from '../src/ask';
import { MetaDoc } from '../src/meta';
import { SessionsDoc } from '../src/sessions';

// Do not seed using the SDK under test. This dump includes a running v3 pi.tool,
// its waiting v2 generation, and the original durable requests/entries/revisions.
const fixture = join(import.meta.dir, 'fixtures/pi-durable-1.5.0/legacy.sql');
const inFixture = async (run: (path: string, dir: string) => Promise<void>) => {
  const dir = mkdtempSync(join(tmpdir(), 'kiln-v150-read-'));
  const path = join(dir, 'hearth.sqlite');
  try {
    const db = new DatabaseSync(path);
    try { db.exec(readFileSync(fixture, 'utf8')); } finally { db.close(); }
    await run(path, dir);
  } finally { rmSync(dir, { recursive: true, force: true }); }
};

const leader = 2 as ConversationId;
const worker = 8 as ConversationId;
const open = async (path: string) => {
  const storage = await openNodeSqliteStorage(path);
  const models = createModels();
  const faux = fauxProvider({ api: 'faux-labels' });
  models.setProvider(faux.provider);
  const registry = createRegistry();
  registry.install({ name: 'ask', tools: [AskTool] });
  const harness = await Harness.open(storage, { registry, models }, ctx);
  const conversation = (await harness.conversation(worker, ctx))!;
  const submissions = async () => (await storage.scanSubmissions({ conversationId: worker }, 100, undefined, ctx)).items;
  const entries = async () => (await conversation.entries({ order: 'ascending' }, 100, undefined, ctx)).items;
  return { harness, storage, conversation, faux, submissions, entries };
};

test('1.5.0 worker and blocking ask recover with both queued directions exactly once', async () => {
  await inFixture(async path => {
    const first = await open(path);
    const { harness } = first;
    const readState = async (reader: typeof first) => ({ entries: await reader.entries(), submissions: await reader.submissions() });
    let finished: Awaited<ReturnType<typeof readState>>;
    try {
      expect((await harness.snapshot(SessionsDoc, leader, ctx))?.items.labels).toMatchObject({ conversationId: worker, state: 'running', taskLifecycle: 'explicit' });
      expect(await harness.snapshot(MetaDoc, worker, ctx)).toMatchObject({ kind: 'worker', lead: { conversationId: leader } });
      const before = await first.submissions();
      expect(before.map(row => [row.requestId, row.status])).toEqual([['brief', 'placed'], ['steer', 'queued'], ['follow-up', 'queued']]);
      expect((await harness.snapshot(InboxDoc, worker, ctx))?.items).toEqual([
        { id: before[1].id, mode: 'steer', content: 'Use plain text' },
        { id: before[2].id, mode: 'followUp', content: 'Summarize the label' },
      ]);
      const questions = await pendingQuestions(harness, [worker], ctx);
      expect(questions).toHaveLength(1);
      const question = questions[0];
      const tasks = (await first.storage.scanTasks({ conversationId: worker }, 10, undefined, ctx)).items;
      expect(tasks.map(t => t.kind)).toEqual(['pi.generation', 'pi.tool']);
      expect(question.key).toBe(String(tasks[1].id));
      expect(question.question).toBe('Which synthetic label?');
      expect(first.faux.state.callCount).toBe(0);

      first.faux.setResponses([fauxAssistantMessage('Plain label: orange'), fauxAssistantMessage('Summary: orange')]);
      harness.resume();
      expect(await replyQuestion(harness, worker, question.key, 'orange', ctx)).toBe(true);
      await first.conversation.waitForIdle(ctx);
      expect(first.faux.state.callCount).toBe(2);
      expect(await harness.snapshot(InboxDoc, worker, ctx)).toEqual({ items: [] });
      expect(await pendingQuestions(harness, [worker], ctx)).toEqual([]);
      // The unrelated async question must not be answered by a worker's recovery.
      expect((await harness.snapshot(QuestionsDoc, leader, ctx))?.items.color.status).toBe('pending');
      finished = await readState(first);
      expect(finished.submissions.map(s => [s.id, s.status])).toEqual(before.map(s => [s.id, 'done']));
      const userEntries = finished.entries.filter(e => e.kind === 'pi.user');
      expect(userEntries.map(e => e.model?.[0].content)).toEqual(['Choose a label', 'Use plain text', 'Summarize the label']);
      expect(finished.submissions.map(s => s.entry)).toEqual(userEntries.map(e => e.id));
      const toolResults = finished.entries.flatMap(e => e.model ?? []).filter(m => m.role === 'toolResult');
      expect(toolResults).toHaveLength(1);
      expect(toolResults[0]).toMatchObject({ toolCallId: 'label-call', content: [{ type: 'text', text: expect.stringContaining('orange') }] });
      for (const task of tasks) {
        expect((await harness.getTask(task.id, ctx))?.state).toMatchObject({ status: 'terminal', outcome: { status: 'completed' } });
      }
    } finally { await harness.close(ctx); }

    // Fresh scheduler, provider, and storage handle on the upgraded file. Even a
    // retry with the original client request ID should reuse its receipt, not run.
    const next = await open(path);
    try {
      next.harness.resume();
      const retry = await next.conversation.submit({ type: 'input', requestId: 'follow-up', content: 'Summarize the label' }, ctx);
      expect(retry.id).toBe(finished.submissions[2].id);
      await next.conversation.waitForIdle(ctx);
      expect(next.faux.state.callCount).toBe(0);
      expect(await readState(next)).toEqual(finished);
    } finally { await next.harness.close(ctx); }
  });
});

test('prune dry run recognizes real SDK documents, active work and an idle archive candidate', async () => {
  await inFixture(async (path, dir) => {
    const opened = await open(path);
    await opened.harness.close(ctx); // 1.7 has opened/recovered it; no other DB owner while pruning.
    const initial = readFileSync(path);
    const report = execFileSync('python3', [join(import.meta.dir, '../scripts/hearth-prune.py'), '--home', dir, '--db', path], {
      encoding: 'utf8', env: { ...process.env, HOME: dir, HEARTH_HOME: dir },
    });
    expect(report).toContain('DRY RUN');
    expect(report).toContain('[images] 1 entries across 1 conversations');
    // Worker is waiting; leader has no live task but an async pending question.
    // Only the single old image entry in the idle control may be archived.
    expect(report).toContain('[archive] 1 conversations, 1 entries');
    expect(readFileSync(path).equals(initial)).toBe(true);
  });
});
