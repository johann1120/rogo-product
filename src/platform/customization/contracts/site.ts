import type { AreaExtensions } from '@/domains/areas/core/ports/extensions';
import type { AssistantExtensions } from '@/domains/assistant/core/ports/extensions';
import type { ProgressExtensions } from '@/domains/progress/core/ports/extensions';
import type { WorkExtensions } from '@/domains/work-items/core/ports/extensions';
import type { ShellExtensions } from './shell';

export type Extensions = WorkExtensions & AreaExtensions & AssistantExtensions & ProgressExtensions & ShellExtensions;
export type Overrides = Partial<Extensions>;
export type ProductConfig = { settings?: Overrides; projects?: Record<string, Overrides> };
export type CustomerConfig = {
  customer: string;
  client?: Overrides;
  settings?: Overrides;
  products?: Record<string, ProductConfig>;
};
