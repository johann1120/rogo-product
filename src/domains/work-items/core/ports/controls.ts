export const CONTROLS = ['start', 'hold', 'resume', 'cancel', 'release'] as const;
export type ControlName = (typeof CONTROLS)[number];
export type Control = { offered: true } | { offered: false; reason: string };
export type Hold = { by: string; at: string };
export type Controls = Record<ControlName, Control> & {
  version: string;
  held: Hold | null;
  preview: string | null;
};
export type ControlResult = { act: ControlName; done: string[]; controls: Controls };

export const POLICY_NAMES = ['accept', 'start', 'release'] as const;
export type PolicyName = (typeof POLICY_NAMES)[number];
export type Mode = 'manual' | 'auto';
export type WorkPolicy = Record<PolicyName, Mode> & { version: number; paused: PolicyName[] };
export type PolicyChange = Omit<WorkPolicy, 'paused'>;

export interface RequestControls {
  read(id: string): Promise<Controls>;
  act(operationId: string, id: string, name: ControlName, version: string): Promise<ControlResult>;
}

export interface WorkPolicies {
  read(): Promise<WorkPolicy>;
  save(operationId: string, change: PolicyChange): Promise<WorkPolicy>;
}
