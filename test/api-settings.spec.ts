import { beforeEach } from 'vitest';
import { settingsContract } from './contracts/settings';
import { coreFixture } from './core/fixture';

const fixture = coreFixture();
beforeEach(fixture.reset);
settingsContract(fixture);
