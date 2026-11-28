import { expect, test } from 'bun:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// An ambient collector must not silently opt the harness (including Tinder serve) into export.
test('Kiln keeps SDK tracing and optional provider attribution off even with exporter env vars', async () => {
  const home = mkdtempSync(join(tmpdir(), 'kiln-private-model-'));
  const uploads: string[] = [];
  const collector = Bun.serve({ hostname: '127.0.0.1', port: 0, fetch(request) {
    uploads.push(request.url);
    return new Response(null, { status: 204 });
  } });
  try {
    const endpoint = collector.url.origin;
    const child = Bun.spawn([process.execPath, '--no-env-file', join(import.meta.dir, 'fixtures/telemetryProbe.ts')], {
      cwd: home, env: { HOME: home, USERPROFILE: home, HEARTH_HOME: home, HEARTH_SCOPE_SHELL: '0',
        DO_NOT_TRACK: '1', BUN_ENABLE_CRASH_REPORTING: '0', SystemRoot: process.env.SystemRoot,
        OPENROUTER_API_KEY: 'synthetic', OTEL_SDK_DISABLED: 'false', OTEL_TRACES_EXPORTER: 'otlp',
        OTEL_METRICS_EXPORTER: 'otlp', OTEL_LOGS_EXPORTER: 'otlp', OTEL_EXPORTER_OTLP_ENDPOINT: endpoint,
        OTEL_EXPORTER_OTLP_PROTOCOL: 'http/protobuf', OTEL_BSP_SCHEDULE_DELAY: '10', OTEL_METRIC_EXPORT_INTERVAL: '10',
        SENTRY_DSN: `http://synthetic@127.0.0.1:${collector.port}/1` },
      timeout: 10000, stderr: 'pipe', stdout: 'ignore',
    });
    const [code, stderr] = await Promise.all([child.exited, new Response(child.stderr).text()]);
    expect(code, stderr).toBe(0);
    expect(uploads).toEqual([]);
  } finally { await collector.stop(true); rmSync(home, { recursive: true, force: true }); }
}, 15000);
