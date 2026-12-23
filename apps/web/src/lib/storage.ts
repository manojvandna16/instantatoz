import crypto from 'crypto';
import { createClient } from '@supabase/supabase-js';
import { put } from '@vercel/blob';
import { adminStorage } from '@/lib/firebase-admin';

interface UploadImageOptions {
  buffer: Buffer;
  contentType: string;
  filePath: string;
  supabaseBucket?: string;
}

/**
 * Uploads an image using the configured storage backend in priority order:
 * 1. Supabase Storage (when SUPABASE_URL & SUPABASE_SERVICE_ROLE_KEY are set)
 * 2. Vercel Blob (when BLOB_READ_WRITE_TOKEN is set)
 * 3. Firebase Storage (default unified fallback using Firebase Admin SDK)
 */
export async function uploadImageAsset({
  buffer,
  contentType,
  filePath,
  supabaseBucket = 'worker-profile-images',
}: UploadImageOptions): Promise<string> {
  const supabaseUrl = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
  const supabaseServiceKey = (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SECRET_KEY ||
    ''
  ).trim();

  if (supabaseUrl && supabaseServiceKey) {
    const supabase = createClient(supabaseUrl, supabaseServiceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { error } = await supabase.storage
      .from(supabaseBucket)
      .upload(filePath, buffer, { contentType, upsert: true });

    if (!error) {
      const { data: publicUrlData } = supabase.storage
        .from(supabaseBucket)
        .getPublicUrl(filePath);
      return publicUrlData.publicUrl;
    }
    console.warn('[Storage] Supabase upload failed, falling back:', error.message);
  }

  if (process.env.BLOB_READ_WRITE_TOKEN) {
    const blob = await put(filePath, buffer, {
      access: 'public',
      addRandomSuffix: true,
      contentType,
    });
    return blob.url;
  }

  const preferredBucket = process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET?.trim();
  const bucketCandidates = Array.from(
    new Set(
      [
        preferredBucket,
        'instantatoz.firebasestorage.app',
        'instantatoz.appspot.com',
      ].filter(Boolean) as string[]
    )
  );

  let lastStorageErr: unknown = null;
  for (const bucketName of bucketCandidates) {
    try {
      const bucket = adminStorage().bucket(bucketName);
      const file = bucket.file(filePath);
      const downloadToken = crypto.randomUUID();

      await file.save(buffer, {
        metadata: {
          contentType,
          metadata: {
            firebaseStorageDownloadTokens: downloadToken,
          },
        },
      });

      const encodedPath = encodeURIComponent(filePath);
      return `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodedPath}?alt=media&token=${downloadToken}`;
    } catch (err) {
      lastStorageErr = err;
      console.warn(`[Storage] Firebase bucket "${bucketName}" upload failed:`, (err as Error)?.message || err);
    }
  }

  throw lastStorageErr instanceof Error ? lastStorageErr : new Error('All storage buckets failed');
}
