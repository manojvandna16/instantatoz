import { NextResponse } from 'next/server';
import { adminAuth } from '@/lib/firebase-admin';
import { uploadImageAsset } from '@/lib/storage';

export async function POST(request: Request) {
  try {
    const authHeader = request.headers.get('Authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return NextResponse.json({ error: 'Missing or invalid authorization header' }, { status: 401 });
    }

    const idToken = authHeader.split('Bearer ')[1];
    let decodedToken;
    try {
      decodedToken = await adminAuth().verifyIdToken(idToken);
    } catch (authError) {
      console.error('Firebase Auth Error:', authError);
      return NextResponse.json({ error: 'Unauthorized: Invalid token' }, { status: 401 });
    }

    const formData = await request.formData();
    const file = formData.get('file') as File;

    if (!file) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 });
    }

    if (!file.type.startsWith('image/')) {
      return NextResponse.json({ error: 'Only image files are allowed' }, { status: 400 });
    }

    const MAX_SIZE = 5 * 1024 * 1024;
    if (file.size > MAX_SIZE) {
      return NextResponse.json({ error: 'File size exceeds 5MB limit' }, { status: 400 });
    }

    const extension = file.name.split('.').pop() || 'jpg';
    const filePath = `workers/${decodedToken.uid}/profile/profile-${Date.now()}.${extension}`;
    const arrayBuffer = await file.arrayBuffer();
    const url = await uploadImageAsset({
      buffer: Buffer.from(arrayBuffer),
      contentType: file.type,
      filePath,
    });

    return NextResponse.json({ url });
  } catch (error) {
    console.error('Upload Error:', error);
    return NextResponse.json({ error: 'Internal server error during upload' }, { status: 500 });
  }
}
