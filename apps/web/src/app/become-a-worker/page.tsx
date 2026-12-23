import type { Metadata } from 'next';
import { BecomeAWorkerClient } from '@/components/worker/BecomeAWorkerClient';

export const metadata: Metadata = {
  title: 'Become a Worker | Instantatoz',
  description:
    'Join Instantatoz as a worker. Register with Google, select your district, block and category, get verified, and start receiving local hourly jobs.',
};

export default function BecomeAWorkerPage() {
  return <BecomeAWorkerClient />;
}
