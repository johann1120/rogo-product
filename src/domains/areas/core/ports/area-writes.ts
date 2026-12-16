import type { Area } from './areas';

export type AreaChange = { operationId: string; version: number } & (
  | { kind: 'add'; parentId: string | null; name: string }
  | { kind: 'rename'; id: string; name: string }
  | { kind: 'move'; id: string; parentId: string | null }
  | { kind: 'archive'; id: string }
);

export interface AreaWrites {
  apply(change: AreaChange): Promise<Area>;
}
