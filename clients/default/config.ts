import type { CustomerConfig, Extensions } from '@/platform/customization/contracts/site';

export const selected: CustomerConfig | undefined = undefined;

export function defaults(createForm: Extensions['createForm']): Extensions {
  return {
    createForm, workTitle: 'Work', createLabel: 'New request', areaPlural: 'Areas',
    flightLabel: 'In flight', openLabel: 'Not started', doneLabel: 'Done',
    vocabulary: 'agent', guidance: term => 'Ask the ' + term,
    theme: {}, navigation: 'Rogo Product',
  };
}
