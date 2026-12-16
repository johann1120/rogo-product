import { createConnection } from 'node:net';
import { dirname, join } from 'node:path';
import { beforeEach, describe } from 'vitest';
import { readConfig } from '@/platform/connection/config';
import { connection } from '@/platform/connection/connection';
import { corePlace } from '@/app/core-place';
import type { Fixture, Ids } from './contracts/fixture';
import { personContract } from './contracts/person';
import { areasContract, areaWritesContract } from './contracts/areas';
import { progressContract } from './contracts/progress';
import { settingsContract } from './contracts/settings';
import { workContract } from './contracts/work';
import { writeContract } from './contracts/writes';
import { eventsContract } from './contracts/events';
import { intakeContract } from './contracts/intake';
import { assistantContract } from './contracts/assistant';

const config = readConfig();
if (config.data !== 'core' || new URL(config.origin).hostname !== '127.0.0.1') {
  throw new Error('Run the local Core site and use its loopback Product settings.');
}
const dir = dirname(config.cert);

function control(command: 'ids' | 'reset' | 'emit' | 'revoke'): Promise<Ids> {
  return new Promise((resolve, reject) => {
    const socket = createConnection(join(dir, 'control.sock'), () => socket.write(command));
    socket.setTimeout(25000, () => socket.destroy(new Error('Local site did not respond')));
    let data = '';
    socket.setEncoding('utf8');
    socket.on('data', chunk => { data += chunk; });
    socket.on('error', reject);
    socket.once('end', () => {
      try {
        const result = JSON.parse(data);
        if (!result.product || !result.waiting) throw new Error('Local fixture failed');
        resolve(result);
      } catch (error) {
        reject(error);
      }
    });
  });
}

const ids = await control('ids');
const fixture: Fixture = {
  ids, op: () => crypto.randomUUID(),
  async reset() { Object.assign(ids, await control('reset')); },
  async emit() { await control('emit'); },
  async revoke() { await control('revoke'); },
  async connect(role = 'requester', project) {
    const api = await connection({ ...config, tokenFile: join(dir, role + '.jwt') }, new Headers(), { log: () => undefined });
    return corePlace(api, project ? ids.product + '~' + project : ids.product);
  },
};
beforeEach(fixture.reset);
for (const [name, contract] of Object.entries({
  personContract, areasContract, progressContract, settingsContract, workContract, writeContract,
  areaWritesContract, eventsContract, intakeContract, assistantContract,
})) describe(name, () => contract(fixture));
