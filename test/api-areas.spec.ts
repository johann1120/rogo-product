import { beforeEach } from 'vitest';
import { areasContract } from './contracts/areas';
import { coreFixture } from './core/fixture';

const fixture = coreFixture();
beforeEach(fixture.reset);
areasContract(fixture);
