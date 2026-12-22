import { beforeEach, expect, it } from 'vitest';
import { intakeContract } from './contracts/intake';
import { coreFixture } from './core/fixture';

const fixture = coreFixture();
beforeEach(fixture.reset);
intakeContract(fixture);

it('gives a request with no review an empty list', async () => {
  const { intake } = await fixture.connect();
  expect(await intake.review(fixture.ids.request)).toEqual([]);
});
