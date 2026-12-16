import type { ReactNode } from 'react';
import './indicators.css';

export type Tone = 'ink' | 'quiet' | 'green' | 'amber' | 'red';

export function Label({ tone, children }: { tone: Tone; children: ReactNode }) {
  return <span className="pill" data-tone={tone}>{children}</span>;
}

export type Step = { name: string; appearance: 'filled' | 'ring' | 'half' | 'dash' | 'point' };

export function StepLine({ tone, label, steps }: { tone: Tone; label: string; steps: Step[] }) {
  return <span className="step-line" role="img" aria-label={label} title={label} data-tone={tone}>
    {steps.map(step => <span key={step.name} data-shape={step.appearance} title={step.name} />)}
  </span>;
}
