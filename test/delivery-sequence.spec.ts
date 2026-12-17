import { it } from 'vitest';
import { deliverySequence } from './contracts/delivery';
import { sampleFixture } from './sample-fixture';

it('shows the Delivery sequence to all three sample roles', async () => {
  const fixture = sampleFixture();
  await fixture.reset();
  await deliverySequence(fixture, { parallel: 'RQ-125', correction: 'RQ-128', missing: 'languages', missingProduct: 'catalog', done: 'RQ-119' });
});
