import { beforeEach } from 'vitest';
import { intakeContract } from './contracts/intake';
import { coreFixture } from './core/fixture';

const fixture = coreFixture();
beforeEach(fixture.reset);
intakeContract(fixture);
