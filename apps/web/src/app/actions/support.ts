'use server';

import { adminDb } from '@/lib/firebase-admin';
import { FieldValue } from 'firebase-admin/firestore';

export interface SupportTicketInput {
  name: string;
  email: string;
  phone?: string;
  subject: string;
  jobId?: string;
  message: string;
}

export async function submitSupportTicketAction(input: SupportTicketInput) {
  try {
    const name = input.name?.trim();
    const email = input.email?.trim();
    const subject = input.subject?.trim();
    const message = input.message?.trim();

    if (!name || !email || !subject || !message) {
      return { success: false, error: 'Please fill in all required fields.' };
    }

    const ticketRef = adminDb().collection('support_tickets').doc();
    await ticketRef.set({
      name,
      email,
      phone: input.phone?.trim() || '',
      subject,
      jobId: input.jobId?.trim() || '',
      message,
      status: 'OPEN',
      source: 'web_support_page',
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });

    return { success: true, ticketId: ticketRef.id };
  } catch (error) {
    console.error('[SupportAction] Failed to create ticket:', error);
    return {
      success: false,
      error: 'Unable to submit support request right now. Please try again or email support@instantatoz.online.',
    };
  }
}

export async function subscribeAppWaitlistAction(emailInput: string) {
  try {
    const email = emailInput?.trim().toLowerCase();
    if (!email || !email.includes('@')) {
      return { success: false, error: 'Please enter a valid email address.' };
    }

    await adminDb()
      .collection('waitlist_subscribers')
      .doc(email.replace(/[^a-z0-9@._-]/g, '_'))
      .set(
        {
          email,
          source: 'download_app_page',
          updatedAt: FieldValue.serverTimestamp(),
          createdAt: FieldValue.serverTimestamp(),
        },
        { merge: true }
      );

    return { success: true };
  } catch (error) {
    console.error('[WaitlistAction] Failed:', error);
    return { success: false, error: 'Could not save your email. Please try again later.' };
  }
}
