import { beforeEach } from 'vitest';
import { controlsContract, proposalsContract } from './contracts/controls';
import { coreFixture } from './core/fixture';

const fixture = coreFixture();
beforeEach(fixture.reset);
controlsContract(fixture, fixture.cases);
proposalsContract(fixture);
