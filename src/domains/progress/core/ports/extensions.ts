import type { Setting } from '@/platform/customization/contracts/types';

export type ProgressExtensions = {
  flightLabel: Setting<string>;
  openLabel: Setting<string>;
  doneLabel: Setting<string>;
};
