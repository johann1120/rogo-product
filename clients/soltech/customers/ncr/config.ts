import type { CustomerConfig } from '@/platform/customization/contracts/site';
import { nexus } from './products/nexus/config';
import './theme.css';

export const selected: CustomerConfig = {
  customer: 'NCR',
  settings: {
    navigation: 'NCR',
    theme: { '--pine': 'var(--ncr-action)', '--mint': 'var(--ncr-highlight)' },
  },
  products: { nexus, Nexus: nexus },
};
