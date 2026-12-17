import type { Setting } from './types';

export type ShellExtensions = {
  theme: Setting<Partial<Record<'--pine' | '--paper' | '--mint', string>>>;
  navigation: Setting<string>;
};

export type Embedding = { parent: string | null };
