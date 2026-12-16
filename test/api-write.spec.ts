import { beforeEach } from 'vitest';
import { writeContract } from './contracts/writes';
import { coreFixture } from './core/fixture';

const fixture = coreFixture();
beforeEach(fixture.reset);
writeContract(fixture);
