/** Thrown by every stub of the red run. Not product code: remove it once no module uses it. */
export class NotImplementedError extends Error {
  override readonly name = "NotImplementedError";
  constructor(fn: string) { super(`NotImplementedError: ${fn}`); }
}
