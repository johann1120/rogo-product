import { beforeEach } from 'vitest';
import { progressContract } from './contracts/progress';
import { coreFixture } from './core/fixture';

const fixture = coreFixture();
beforeEach(fixture.reset);
progressContract(fixture);
