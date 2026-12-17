import type { CustomerConfig, Extensions } from '../contracts/site';

export function registry(defaults: Extensions, selected?: CustomerConfig) {
  return { defaults, selected };
}

export type Registry = ReturnType<typeof registry>;
