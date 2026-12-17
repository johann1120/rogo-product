import type { Setting, Slot } from '@/platform/customization/contracts/types';
import type { Result } from '@/shared/primitives/errors';
import type { Area } from '../../../areas/core/ports/areas';
import type { Draft } from './writes';
import type { Summary } from './work';

export type CreateProps = {
  place: string;
  areas: Area[];
  createAction: (operation: string, draft: Draft) => Promise<Result<string>>;
  similarAction: (text: string) => Promise<Result<Summary[]>>;
  open?: (url: string) => void;
};

export type WorkExtensions = {
  createForm: Slot<CreateProps>;
  workTitle: Setting<string>;
  createLabel: Setting<string>;
};
