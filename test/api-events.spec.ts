import { beforeEach } from 'vitest';
import { eventsContract } from './contracts/events';
import { coreFixture } from './core/fixture';

const fixture = coreFixture();
beforeEach(fixture.reset);
eventsContract(fixture);
