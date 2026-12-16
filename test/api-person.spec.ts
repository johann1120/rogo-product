import { beforeEach } from 'vitest';
import { personContract } from './contracts/person';
import { coreFixture } from './core/fixture';

const fixture = coreFixture();
beforeEach(fixture.reset);
personContract(fixture);
