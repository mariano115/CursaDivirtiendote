import { EventEmitter } from 'node:events';

import { afterEach, describe, expect, it, vi } from 'vitest';

const spawned: { command: string; args: readonly string[]; options: unknown }[] = [];
let spawnOutcome: 'spawn' | 'error' = 'spawn';

vi.mock('node:child_process', () => ({
  spawn: (command: string, args: readonly string[], options: unknown) => {
    spawned.push({ command, args, options });
    const child = Object.assign(new EventEmitter(), { unref: vi.fn() });
    queueMicrotask(() => {
      if (spawnOutcome === 'spawn') child.emit('spawn');
      else child.emit('error', new Error('ENOENT'));
    });
    return child;
  },
}));

const { hasGraphicalEnvironment, openerCommand, openUrl } =
  await import('../src/system/browser.js');
const { main, processDeps } = await import('../src/main.js');

afterEach(() => {
  spawned.length = 0;
  spawnOutcome = 'spawn';
  vi.restoreAllMocks();
});

describe('browser opener', () => {
  it('detects a graphical environment', () => {
    expect(hasGraphicalEnvironment('linux', {})).toBe(false);
    expect(hasGraphicalEnvironment('linux', { DISPLAY: ':0' })).toBe(true);
    expect(hasGraphicalEnvironment('linux', { WAYLAND_DISPLAY: 'wayland-0' })).toBe(true);
    expect(hasGraphicalEnvironment('darwin', {})).toBe(true);
    expect(hasGraphicalEnvironment('win32', { SSH_CONNECTION: '1 2 3 4' })).toBe(false);
    expect(hasGraphicalEnvironment('darwin', { SSH_TTY: '/dev/pts/1' })).toBe(false);
  });

  it('uses the system opener of each platform, without a shell', async () => {
    expect(openerCommand('darwin', 'u')).toEqual({ command: 'open', args: ['u'] });
    expect(openerCommand('win32', 'u').command).toBe('rundll32');
    expect(openerCommand('linux', 'u')).toEqual({ command: 'xdg-open', args: ['u'] });

    const url = 'http://localhost:3000/claim#r=abc_-123';
    await openUrl(url, 'linux');
    expect(spawned).toEqual([
      {
        command: 'xdg-open',
        args: [url],
        options: { stdio: 'ignore', detached: true, shell: false },
      },
    ]);
  });

  it('rejects unexpected URLs and opener failures', async () => {
    await expect(openUrl('http://x.test/a b', 'linux')).rejects.toThrow(/unexpected URL/);
    await expect(openUrl('http://x.test/?a=1&b=2', 'linux')).rejects.toThrow(/unexpected URL/);
    await expect(openUrl('javascript:alert(1)', 'linux')).rejects.toThrow(/unexpected URL/);
    expect(spawned).toEqual([]);
    spawnOutcome = 'error';
    await expect(openUrl('http://x.test/', 'linux')).rejects.toThrow(/ENOENT/);
  });
});

describe('main and process wiring', () => {
  it('runs the binary entry point against the real process streams', async () => {
    const write = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    const code = await main(['--version']);
    expect(code).toBe(0);
    expect(write).toHaveBeenCalledWith('0.1.0\n');
  });

  it('writes errors to stderr with the empty default registry', async () => {
    const write = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    const code = await main(['list']);
    expect(code).toBe(2);
    expect(String(write.mock.calls[0]?.[0])).toContain('No hay ningún curso registrado');
  });

  it('wires real clock, crypto nonce, opener and graphical detection', async () => {
    const deps = processDeps([]);
    expect(deps.registry).toEqual([]);
    expect(deps.now()).toBeInstanceOf(Date);
    expect(deps.nonce()).toMatch(/^[A-Za-z0-9_-]{16,64}$/);
    expect(deps.nonce()).not.toBe(deps.nonce());
    expect(typeof deps.canOpenBrowser()).toBe('boolean');
    expect(deps.nodeVersion).toBe(process.versions.node);
    await deps.openUrl('http://localhost:3000/claim#r=x');
    expect(spawned).toHaveLength(1);
    const out = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    const err = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    deps.stdout.write('a');
    deps.stderr.write('b');
    expect(out).toHaveBeenCalledWith('a');
    expect(err).toHaveBeenCalledWith('b');
  });

  it('passes fetch calls through to the global fetch', async () => {
    const original = globalThis.fetch;
    const fake = vi.fn(() => Promise.resolve(new Response('ok')));
    globalThis.fetch = fake;
    try {
      await processDeps([]).fetch('https://a.test/', { method: 'GET' });
      expect(fake).toHaveBeenCalledWith('https://a.test/', { method: 'GET' });
    } finally {
      globalThis.fetch = original;
    }
  });
});
