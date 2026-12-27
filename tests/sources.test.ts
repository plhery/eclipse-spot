import { afterEach, expect, it, vi } from 'vitest';
import { seen, trees } from '../server/sources';

afterEach(() => vi.unstubAllGlobals());
const says = (status: number, body: string) =>
  vi.stubGlobal('fetch', async () => new Response(body, { status }));

it('takes a sheet of trees that is not there for the sea', async () => {
  says(404, '<Error><Code>NoSuchKey</Code></Error>');
  expect((await trees('0/25000')).every((v) => v === 0)).toBe(true);
});
it('and a bucket that is closed or gone for a failure', async () => {
  says(404, '<Error><Code>NoSuchBucket</Code></Error>');
  await expect(trees('20000/25000')).rejects.toThrow();
  says(403, '<Error><Code>AccessDenied</Code></Error>');
  await expect(trees('10000/25000')).rejects.toThrow();
  const at = { lat: 25.69, lon: 32.64 };
  const heights = () => seen(512, at, { ...at, lon: at.lon + 0.0027 }, { ...at, lat: at.lat - 0.0024 });
  await expect(heights()).rejects.toThrow();
}, 60000);
