import { beforeEach } from 'vitest';
import { layoutContract, settingsContract } from './contracts/settings';
import { coreFixture } from './core/fixture';

const fixture = coreFixture();
beforeEach(fixture.reset);
settingsContract(fixture);
layoutContract(fixture);
