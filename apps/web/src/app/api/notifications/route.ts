import { NextRequest, NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { adminDb, verifyIdToken } from '@/lib/firebase-admin';

function getMs(val: any): number {
  if (!val) return 0;
  if (typeof val?.toMillis === 'function') return val.toMillis();
  if (typeof val?.seconds === 'number') return val.seconds * 1000;
  const parsed = Date.parse(String(val));
  return Number.isNaN(parsed) ? 0 : parsed;
}

async function requireAuth(req: NextRequest) {
  const authHeader = req.headers.get('authorization');
  if (!authHeader?.startsWith('Bearer ')) return null;
  try {
    return await verifyIdToken(authHeader.slice('Bearer '.length));
  } catch {
    return null;
  }
}

export async function GET(req: NextRequest) {
  const decoded = await requireAuth(req);
  if (!decoded) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const uid = decoded.uid;
    const db = adminDb();
    const [userSnap, workerSnap] = await Promise.all([
      db.collection('users').doc(uid).get(),
      db.collection('workers').doc(uid).get(),
    ]);

    const userData = userSnap.exists ? userSnap.data() || {} : {};
    const isWorker = workerSnap.exists;
    const readBroadcastIds = new Set<string>(
      Array.isArray(userData.readNotificationIds) ? userData.readNotificationIds.map(String) : []
    );

    const targetIds = [uid, 'ALL_USERS', 'FILTERED:customer'];
    if (isWorker) targetIds.push('FILTERED:worker');

    const snap = await db
      .collection('notifications')
      .where('userId', 'in', targetIds)
      .orderBy('createdAt', 'desc')
      .limit(50)
      .get();

    const items = snap.docs
      .map((d) => {
        const data = d.data();
        const isBroadcast = data.userId !== uid;
        const createdMs = getMs(data.createdAt);
        return {
          id: d.id,
          title: data.title || 'Instantatoz',
          body: data.body || '',
          type: data.type || 'SYSTEM',
          userId: data.userId,
          userType: data.userType || null,
          link: data.link || null,
          imageUrl: data.imageUrl || null,
          data: data.data || {},
          read: isBroadcast ? readBroadcastIds.has(d.id) : Boolean(data.read),
          isBroadcast,
          createdAt: createdMs ? new Date(createdMs).toISOString() : null,
          _ms: createdMs,
        };
      })
      .sort((a, b) => b._ms - a._ms)
      .slice(0, 50)
      .map(({ _ms, ...rest }) => rest);

    return NextResponse.json({ success: true, items, isWorker });
  } catch (err: any) {
    console.error('[Web Notifications GET] error:', err?.message);
    return NextResponse.json({ error: 'Failed to load notifications' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const decoded = await requireAuth(req);
  if (!decoded) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const uid = decoded.uid;
    const body = await req.json();
    const ids: string[] = Array.isArray(body?.ids)
      ? body.ids.map(String).filter(Boolean)
      : body?.id
      ? [String(body.id)]
      : [];

    if (ids.length === 0) {
      return NextResponse.json({ success: true });
    }

    const db = adminDb();
    const docs = await Promise.all(ids.slice(0, 40).map((id) => db.collection('notifications').doc(id).get()));
    const broadcastIds: string[] = [];
    const batch = db.batch();
    let hasDirectUpdates = false;

    for (const d of docs) {
      if (!d.exists) continue;
      const data = d.data() || {};
      if (data.userId === uid) {
        if (!data.read) {
          batch.update(d.ref, { read: true, readAt: FieldValue.serverTimestamp() });
          hasDirectUpdates = true;
        }
      } else if (
        data.userId === 'ALL_USERS' ||
        data.userId === 'FILTERED:customer' ||
        data.userId === 'FILTERED:worker'
      ) {
        broadcastIds.push(d.id);
      }
    }

    if (hasDirectUpdates) {
      await batch.commit();
    }

    if (broadcastIds.length > 0) {
      await db
        .collection('users')
        .doc(uid)
        .set(
          {
            readNotificationIds: FieldValue.arrayUnion(...broadcastIds),
            updatedAt: FieldValue.serverTimestamp(),
          },
          { merge: true }
        );
    }

    return NextResponse.json({ success: true });
  } catch (err: any) {
    console.error('[Web Notifications PATCH] error:', err?.message);
    return NextResponse.json({ error: 'Failed to mark notifications read' }, { status: 500 });
  }
}
