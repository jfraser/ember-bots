import * as React from 'react';
import type { UpdateSnapshot } from '../types';

/** Reads local updater status only. A bridge's presence isn't proof this installation can check. */
export function useDesktopUpdateSnapshot() {
  const enabled = globalThis.window?.ember?.capabilities?.desktopUpdates === true;
  // null: waiting for IPC; undefined: updater didn't answer, so support is still unknown.
  const [snapshot, setSnapshot] = React.useState<UpdateSnapshot | null | undefined>(null);
  const revision = React.useRef(0);
  React.useEffect(() => {
    if (!enabled) return;
    let active = true;
    const unsubscribe = window.ember.onUpdateState?.((state) => {
      if (!active) return;
      revision.current += 1;
      setSnapshot(state);
    });
    const started = revision.current;
    void Promise.resolve(window.ember.getUpdateState?.()).then((state) => {
      if (active && revision.current === started && state) setSnapshot(state);
    }).catch(() => {
      if (active && revision.current === started) setSnapshot(undefined);
    });
    return () => { active = false; unsubscribe?.(); };
  }, [enabled]);
  const supportsChecks = enabled && snapshot?.supported === true && snapshot.phase !== 'disabled';
  return { enabled, supportsChecks, snapshot, setSnapshot, revision };
}
