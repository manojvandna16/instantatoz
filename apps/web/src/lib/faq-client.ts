import { collection, getDocs, limit, query } from 'firebase/firestore';
import { db } from '@/lib/firebase';

export interface CmsFaqItem {
  id?: string;
  q: string;
  a: string;
}

export async function fetchCmsFaqsClient(): Promise<CmsFaqItem[]> {
  try {
    const snap = await getDocs(query(collection(db, 'faqs'), limit(50)));
    if (snap.empty) return [];
    const list: CmsFaqItem[] = [];
    snap.docs.forEach((docSnap) => {
      const data = docSnap.data();
      const q = String(data?.q || '').trim();
      const a = String(data?.a || '').trim();
      if (q && a) {
        list.push({ id: docSnap.id, q, a });
      }
    });
    return list;
  } catch {
    return [];
  }
}
