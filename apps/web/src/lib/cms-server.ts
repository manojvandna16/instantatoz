import { adminDb } from '@/lib/firebase-admin';

export interface CmsLegalDocument {
  id: string;
  title?: string;
  version?: string;
  lastUpdated?: string;
  summary?: string;
  content: string;
}

export async function getCmsLegalDoc(docId: string): Promise<CmsLegalDocument | null> {
  try {
    const snap = await adminDb().collection('legal_documents').doc(docId).get();
    if (!snap.exists) return null;
    const data = snap.data() || {};
    const content = typeof data.content === 'string' ? data.content.trim() : '';
    if (!content) return null;
    return {
      id: snap.id,
      title: typeof data.title === 'string' ? data.title : undefined,
      version: typeof data.version === 'string' ? data.version : undefined,
      lastUpdated: typeof data.lastUpdated === 'string' ? data.lastUpdated : undefined,
      summary: typeof data.summary === 'string' ? data.summary : undefined,
      content,
    };
  } catch {
    return null;
  }
}

export async function getCmsContentSection(sectionId: string): Promise<string | null> {
  try {
    const snap = await adminDb().collection('app_content').doc(sectionId).get();
    if (!snap.exists) return null;
    const content = snap.data()?.content;
    return typeof content === 'string' && content.trim() ? content.trim() : null;
  } catch {
    return null;
  }
}
