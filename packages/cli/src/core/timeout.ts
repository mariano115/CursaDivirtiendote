export type TimedResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: unknown; readonly timedOut: boolean };

/**
 * Runs an async task with a time limit. The task receives an `AbortSignal` that is aborted when
 * the limit is reached; the result does not wait for a task that ignores the signal.
 */
export async function withTimeout<T>(
  task: (signal: AbortSignal) => T | Promise<T>,
  timeoutMs: number,
): Promise<TimedResult<T>> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<TimedResult<T>>((resolve) => {
    timer = setTimeout(() => {
      controller.abort(new DOMException('The operation timed out.', 'TimeoutError'));
      resolve({ ok: false, error: controller.signal.reason, timedOut: true });
    }, timeoutMs);
  });
  const run = (async (): Promise<TimedResult<T>> => {
    try {
      return { ok: true, value: await task(controller.signal) };
    } catch (error) {
      return { ok: false, error, timedOut: controller.signal.aborted };
    }
  })();
  try {
    return await Promise.race([run, timeout]);
  } finally {
    clearTimeout(timer);
  }
}
