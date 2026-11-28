// In Bun 1.4.2 a nonempty custom crash URL takes precedence even over the native
// reporting flag. Keep it empty so a workspace .env can't supply a destination.
export const bunReportingOff = {
  BUN_CRASH_REPORT_URL: '',
  BUN_ENABLE_CRASH_REPORTING: '0',
  DO_NOT_TRACK: '1',
} as const;

// Private argv markers consumed by the standalone bootstrap, never read from .env.
export const nativeEnvArg = '--kiln-native-env-ready';
export const nativeEnvReexecArg = '--kiln-native-env-reexec';

export function withoutBunReporting(base: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const env = { ...base };
  // Environment names on Windows are case-insensitive, plain JS object keys aren't.
  for (const key of Object.keys(env)) {
    if (Object.hasOwn(bunReportingOff, key.toUpperCase())) delete env[key];
  }
  return { ...env, ...bunReportingOff };
}
