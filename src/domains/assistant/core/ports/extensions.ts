import type { Setting, Strategy } from '@/platform/customization/contracts/types';

export type AssistantExtensions = {
  vocabulary: Setting<string>;
  guidance: Strategy<string, string>;
};
