import { beforeEach } from 'vitest';
import { assistantContract } from './contracts/assistant';
import { coreFixture } from './core/fixture';

const fixture = coreFixture();
beforeEach(fixture.reset);
assistantContract(fixture);
