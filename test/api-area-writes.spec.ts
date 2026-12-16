import { beforeEach } from 'vitest';
import { areaWritesContract } from './contracts/areas';
import { coreFixture } from './core/fixture';

const fixture = coreFixture();
beforeEach(fixture.reset);
areaWritesContract(fixture);
