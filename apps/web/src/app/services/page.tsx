import type { Metadata } from 'next';
import { ServicesCatalogClient } from '@/components/services/ServicesCatalogClient';

export const metadata: Metadata = {
  title: 'Services | Instantatoz',
  description:
    'Browse all on-demand hourly worker categories on Instantatoz — including Pandit, Skilled Services, Cleaning, Construction, Domestic Work, and more.',
};

export default function ServicesPage() {
  return <ServicesCatalogClient />;
}
