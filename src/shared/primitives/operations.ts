import { SiteError } from './errors';

export type Once = <T>(operationId: string, command: string, target: string, payload: unknown, effect: () => T) => T;
export type Receipts = Map<string, { signature: string; value: unknown }>;

export function operations(receipts: Receipts, person: string, place: string): Once {
  return function once<T>(id: string, command: string, target: string, payload: unknown, effect: () => T) {
    if (typeof id !== 'string' || !/^[\w-]{1,128}$/.test(id)) throw new SiteError('INVALID');
    const signature = JSON.stringify([person, place, command, target, payload], (_, value) =>
      value && typeof value === 'object' && !Array.isArray(value)
        ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b))) : value);
    const receipt = receipts.get(id);
    if (receipt) {
      if (receipt.signature !== signature) throw new SiteError('INVALID');
      return receipt.value as T;
    }
    const value = effect();
    receipts.set(id, { signature, value });
    return value;
  };
}
