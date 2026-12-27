import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { again, ours } from '../src/again';

const line = new EventTarget();
beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('addEventListener', line.addEventListener.bind(line));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
const failing = (times: number) => {
  const ask = vi.fn(async () => {
    if (ask.mock.calls.length <= times) throw new Error('lost');
    return 'here';
  });
  return ask;
};

it('asks again after a second, then two, and gives up after the third time', async () => {
  const ask = failing(2);
  const got = again(ask);
  await vi.advanceTimersByTimeAsync(999);
  expect(ask).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(2001);
  expect(await got).toBe('here');
  const never = expect(again(failing(9))).rejects.toThrow('lost');
  await vi.advanceTimersByTimeAsync(3000);
  await never;
});

it('waits no longer once the line is back', async () => {
  const ask = failing(1);
  const got = again(ask);
  await vi.advanceTimersByTimeAsync(10);
  line.dispatchEvent(new Event('online'));
  expect(await got).toBe('here');
});

describe('our own server in a crowd', () => {
  const says = (...codes: number[]) => {
    const ask = vi.fn(async () => new Response('', { status: codes.shift() ?? 200 }));
    vi.stubGlobal('fetch', ask);
    return ask;
  };
  it('is asked until it answers', async () => {
    const ask = says(503, 503);
    const got = ours(new URL('http://x/hills/1/2/3.png'));
    await vi.advanceTimersByTimeAsync(20000);
    expect((await got).status).toBe(200);
    expect(ask).toHaveBeenCalledTimes(3);
  });
  it('is left alone once nobody waits', async () => {
    const ask = says(503, 503, 503, 503);
    let here = true;
    const got = expect(ours(new URL('http://x/around/1/2.webp'), () => here)).rejects.toThrow('nobody');
    await vi.advanceTimersByTimeAsync(10);
    here = false;
    await vi.advanceTimersByTimeAsync(80000);
    await got;
    expect(ask).toHaveBeenCalledTimes(1);
  });
});
