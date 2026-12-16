import { beforeEach } from 'vitest';
import { workContract } from './contracts/work';
import { coreFixture } from './core/fixture';

const fixture = coreFixture();
beforeEach(fixture.reset);
workContract(fixture);
