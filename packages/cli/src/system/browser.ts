import { spawn } from 'node:child_process';

/**
 * Whether a browser can be opened: macOS and Windows outside an SSH session; on Linux and other
 * Unix systems, only with an X11 or Wayland display.
 */
export function hasGraphicalEnvironment(
  platform: NodeJS.Platform,
  env: Readonly<Record<string, string | undefined>>,
): boolean {
  const remote = env.SSH_CONNECTION !== undefined || env.SSH_TTY !== undefined;
  if (platform === 'darwin' || platform === 'win32') return !remote;
  return Boolean(env.DISPLAY) || Boolean(env.WAYLAND_DISPLAY);
}

/** Characters a claim URL may contain to be handed to the OS opener (no shell metacharacters). */
const SAFE_URL = /^https?:\/\/[A-Za-z0-9._~:/?#[\]@!$'()*+,;=%-]+$/;

/** Command that opens a URL with the default browser on each platform. */
export function openerCommand(
  platform: NodeJS.Platform,
  url: string,
): { readonly command: string; readonly args: readonly string[] } {
  if (platform === 'darwin') return { command: 'open', args: [url] };
  if (platform === 'win32')
    return { command: 'rundll32', args: ['url.dll,FileProtocolHandler', url] };
  return { command: 'xdg-open', args: [url] };
}

/**
 * Opens a URL with the system opener, without a shell and detached from the CLI. Rejects if the
 * URL has unexpected characters or the opener cannot be started.
 */
export function openUrl(url: string, platform: NodeJS.Platform = process.platform): Promise<void> {
  if (!SAFE_URL.test(url) || url.includes('&'))
    return Promise.reject(new Error('refusing to open an unexpected URL'));
  const { command, args } = openerCommand(platform, url);
  return new Promise((resolve, reject) => {
    const child = spawn(command, [...args], { stdio: 'ignore', detached: true, shell: false });
    child.once('error', reject);
    child.once('spawn', () => {
      child.unref();
      resolve();
    });
  });
}
