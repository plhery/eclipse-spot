import { readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

it('has nothing in it that an iPhone before iOS 16.4 cannot read', () => {
  for (const file of readdirSync('src', {
    recursive: true,
    encoding: 'utf8',
  }).filter((f) => /\.tsx?$/.test(f))) {
    const code = readFileSync(`src/${file}`, 'utf8').replace(/^\s*(\/\/|\/?\*).*$/gm, '');
    expect(code, file).not.toMatch(/\(\?<[=!]|new OffscreenCanvas/);
  }
});
