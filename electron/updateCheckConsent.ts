export type UpdateCheckConsent = 'allowed' | 'declined';

/** Older Ember releases persisted true even when the person had never been asked. */
export function storedUpdateCheckConsent(root: Record<string, unknown>): UpdateCheckConsent | undefined {
  if (root.updateCheckConsent === 'allowed' || root.updateCheckConsent === 'declined') return root.updateCheckConsent;
  return root.automaticUpdateChecks === false ? 'declined' : undefined;
}

/** Only called by the trusted desktop settings IPC handler. A whole settings snapshot (even a
 * stale snapshot containing 'allowed') isn't an intentional change to this permission. */
export function localUpdateCheckChoice(patch: unknown): UpdateCheckConsent | undefined {
  if (!patch || typeof patch !== 'object' || Object.keys(patch).length !== 1 || !Object.hasOwn(patch, 'updateCheckConsent')) return;
  const { updateCheckConsent } = patch as Record<string, unknown>;
  if (updateCheckConsent === 'allowed' || updateCheckConsent === 'declined') return updateCheckConsent;
}

/** A revoke takes effect on receipt, not when a queued atomic settings write finishes. A failed
 * write leaves this process fail-closed. Earlier saves can't reopen the gate after a later choice. */
export class UpdateCheckPermission {
  private latestChoice = 0;
  private pending = false;

  constructor(private readonly readStored: () => UpdateCheckConsent | undefined) {}

  allowed(): boolean { return !this.pending && this.readStored() === 'allowed'; }

  async save<T>(write: () => Promise<T>): Promise<T> {
    const choice = ++this.latestChoice;
    this.pending = true;
    const result = await write();
    if (choice === this.latestChoice) this.pending = false;
    return result;
  }
}
