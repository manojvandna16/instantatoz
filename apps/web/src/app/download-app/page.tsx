import type { Metadata } from 'next';
import { DownloadAppClient } from '@/components/pwa/DownloadAppClient';

export const metadata: Metadata = {
  title: 'Install Instantatoz WebApp (PWA) | Instantatoz',
  description:
    'Install the Instantatoz PWA WebApp on your phone to book local hourly workers or work and earn — instant Google Sign-In, live OTPs & notifications.',
};

export default function DownloadAppPage() {
  return <DownloadAppClient />;
}
