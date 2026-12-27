import { expect, it } from 'vitest';
import { rows } from '../data/agree';
import kept from '../ios/EclipseTimes/Tests/EclipseTimesTests/same.json';

// Fails after a change to the site's sums: run node data/agree.ts, then the app's own tests.
it('the app is tested against what the site says today', () => expect(kept).toEqual(rows));
