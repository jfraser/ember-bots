import { nativeEnvArg, withoutBunReporting } from './bunReporting';

declare const KILN_STANDALONE: boolean; // Defined only by the standalone build.

// A workspace .env can make JS *look* configured without changing native getenv.
// Only skip the re-exec when our launcher supplied the policies before process
// creation. A crash before this first import on a direct launch is out of reach.
if (typeof KILN_STANDALONE !== 'undefined' && KILN_STANDALONE) {
  const prepared = process.argv[2] === nativeEnvArg;
  if (prepared) process.argv.splice(2, 1);
  if (!prepared || process.env.BUN_ENABLE_CRASH_REPORTING !== '0' || process.env.DO_NOT_TRACK !== '1' ||
      process.env.BUN_CRASH_REPORT_URL || process.env.NODE_USE_SYSTEM_CA === undefined) launchWithNativeEnv();
}

function launchWithNativeEnv(): void {
  const argv = [process.execPath, nativeEnvArg, ...process.argv.slice(2)];
  const env = { ...withoutBunReporting(process.env), NODE_USE_SYSTEM_CA: process.env.NODE_USE_SYSTEM_CA ?? '1' };
  if (process.platform !== 'win32') {
    // POSIX replacement keeps PID, signals, stdio and the supervisor's exit status.
    process.execve!(process.execPath, argv, env);
  } else {
    // Windows has no execve. For a direct launch, wait for the same console program;
    // Ctrl+C is delivered to both processes by the console, and its exit code is ours.
    const child = Bun.spawnSync(argv, { env, detached: false, stdin: 'inherit', stdout: 'inherit', stderr: 'inherit' });
    process.exit(child.exitCode);
  }
}
