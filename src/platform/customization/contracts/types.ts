import type { ComponentType } from 'react';

export type Setting<T> = T;
export type Slot<Props> = ComponentType<Props>;
export type Strategy<Input, Output> = (input: Input) => Output;
