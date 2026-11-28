/** Runs in a fresh process. Capture transport *before* importing Kiln or any SDK. */
import assert from 'node:assert/strict';

const modelRequests: Request[] = [];
const unexpected: string[] = [];
globalThis.fetch = Object.assign(async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
  const request = input instanceof Request ? new Request(input, init) : new Request(String(input), init);
  const { hostname, pathname } = new URL(request.url);
  if (hostname === '127.0.0.1' && ['/v1/models', '/api/tags'].includes(pathname)) return new Response(null, { status: 404 });
  if (hostname === 'openrouter.ai' && pathname === '/api/v1/chat/completions' && request.method === 'POST') {
    modelRequests.push(request);
    const chunk = { id: 'synthetic', choices: [{ index: 0, delta: { content: 'hello' }, finish_reason: 'stop' }],
      usage: { prompt_tokens: 19, completion_tokens: 2, total_tokens: 21 } };
    return new Response(`data: ${JSON.stringify(chunk)}\n\ndata: [DONE]\n\n`, { headers: { 'Content-Type': 'text/event-stream' } });
  }
  unexpected.push(`${request.method} ${request.url}`);
  return new Response(null, { status: 403 });
}, { preconnect: () => {} });

// Let production boot construct its actual registry, model set, storage and Harness options.
// Run one turn before starting the HTTP listener, scheduler or network catalogue refresh.
const { Harness, UsageDoc } = await import('@earendil-works/pi-durable');
const { NOOP_TELEMETRY_CONTEXT } = await import('@earendil-works/pi-telemetry');
const open = Harness.open;
const exercised = new Error('finished offline turn');
Harness.open = async (storage, options, context) => {
  const harness = await open(storage, options, context);
  try {
    const models = typeof options.models === 'function' ? options.models() : options.models;
    const model = models.getModels('openrouter').find(model => model.api === 'openai-completions');
    assert.ok(model);
    const chat = await harness.createConversation({ ownership: { kind: 'ownerless' }, agent: { model: { provider: model.provider, modelId: model.id } } }, context);
    await chat.submit({ type: 'input', content: 'Synthetic offline prompt' }, context);
    await chat.waitForIdle(context);
    assert.deepEqual(unexpected, []);
    assert.equal(modelRequests.length, 1, 'one model request, no exporter requests');
    const request = modelRequests[0]!;
    assert.equal(request.headers.get('authorization'), 'Bearer synthetic');
    for (const key of ['http-referer', 'x-openrouter-title', 'x-openrouter-categories', 'traceparent', 'baggage']) {
      assert.equal(request.headers.get(key), null, key);
    }
    assert.equal(request.headers.get('user-agent'), 'pi');
    const usage = await harness.snapshot(UsageDoc, chat.id, context);
    assert.equal(usage?.models[`${model.provider}/${model.id}`]?.totalTokens, 21, 'local usage ledger still works');
    assert.equal(context.telemetry, NOOP_TELEMETRY_CONTEXT);
    assert.equal(options.telemetry, NOOP_TELEMETRY_CONTEXT);
  } finally { await harness.close(context); }
  throw exercised;
};
const { runKiln } = await import('../../src/index');
try {
  await runKiln();
  assert.fail('expected one offline turn');
} catch (error) {
  if (error !== exercised) throw error;
}
assert.deepEqual(unexpected, []);
