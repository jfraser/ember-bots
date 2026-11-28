import { nativeEnvArg, nativeEnvReexecArg, withoutBunReporting } from './bunReporting';

declare const KILN_STANDALONE: boolean; // Defined only by the standalone build.

// A workspace .env can make JS *look* configured without changing native getenv.
// Only skip the re-exec when our launcher supplied the policies before process
// creation. A crash before this first import on a direct launch is out of reach.
export function shouldReexecNativeEnv(
  argv: readonly string[],
  env: NodeJS.ProcessEnv,
): { stripArg: boolean; reexec: boolean } {
  const reexeced = argv[2] === nativeEnvReexecArg;
  const prepared = argv[2] === nativeEnvArg;
  // Never re-exec a second time: on Windows, empty env vars are unset so a workspace
  // .env can still populate BUN_CRASH_REPORT_URL in JS after we already launched cleanly.
  if (reexeced) return { stripArg: true, reexec: false };
  const needsPolicy =
    !prepared ||
    env.BUN_ENABLE_CRASH_REPORTING !== '0' ||
    env.DO_NOT_TRACK !== '1' ||
    Boolean(env.BUN_CRASH_REPORT_URL) ||
    env.NODE_USE_SYSTEM_CA === undefined;
  return { stripArg: prepared, reexec: needsPolicy };
}

if (typeof KILN_STANDALONE !== 'undefined' && KILN_STANDALONE) {
  const { stripArg, reexec } = shouldReexecNativeEnv(process.argv, process.env);
  if (stripArg) process.argv.splice(2, 1);
  if (reexec) launchWithNativeEnv();
  else if (process.env.BUN_CRASH_REPORT_URL) process.env.BUN_CRASH_REPORT_URL = '';
}

function launchWithNativeEnv(): void {
  const argv = [process.execPath, nativeEnvReexecArg, ...process.argv.slice(2)];
  const env = { ...withoutBunReporting(process.env), NODE_USE_SYSTEM_CA: process.env.NODE_USE_SYSTEM_CA ?? '1' };
  if (process.platform !== 'win32') {
    // POSIX replacement keeps PID, signals, stdio and the supervisor's exit status.
    process.execve!(process.execPath, argv, env);
  } else {
    // Windows has no execve. For a direct launch, wait for the same console program;
    // Ctrl+C is delivered to both processes by the console, and its exit code is ours.
    const child = Bun.spawnSync(argv, { env, detached: false, stdin: 'inherit', stdout: 'inherit', stderr: 'inherit' });
    process.exit(child.exitCode ?? 1);
  }
}
