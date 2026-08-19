import { put, del, list, copy } from '@vercel/blob';

export interface BlobUploadOptions {
  filename: string;
  contentType?: string;
  folder?: string;
}

export interface BlobFile {
  url: string;
  pathname: string;
  contentType: string;
  contentDisposition: string;
  uploadedAt: Date;
  size: number;
}

/**
 * Upload a file to Vercel Blob
 */
export async function uploadBlob(
  file: File | Buffer,
  options: BlobUploadOptions
): Promise<BlobFile> {
  const { filename, contentType, folder = 'uploads' } = options;
  const pathname = `${folder}/${Date.now()}-${filename}`;

  try {
    const blob = await put(pathname, file, {
      access: 'public',
      contentType,
    });

    return {
      url: blob.url,
      pathname: blob.pathname,
      contentType: blob.contentType,
      contentDisposition: blob.contentDisposition,
      uploadedAt: blob.uploadedAt,
      size: blob.size,
    };
  } catch (error) {
    console.error('Blob upload error:', error);
    throw new Error(`Failed to upload file: ${filename}`);
  }
}

/**
 * Delete a file from Vercel Blob
 */
export async function deleteBlob(pathname: string): Promise<void> {
  try {
    await del(pathname);
  } catch (error) {
    console.error('Blob delete error:', error);
    throw new Error(`Failed to delete blob: ${pathname}`);
  }
}

/**
 * List files in a folder
 */
export async function listBlobs(folder: string = 'uploads') {
  try {
    const { blobs } = await list({
      prefix: folder,
    });

    return blobs;
  } catch (error) {
    console.error('Blob list error:', error);
    throw new Error(`Failed to list blobs in ${folder}`);
  }
}

/**
 * Get file size limits (in bytes)
 */
export const BLOB_LIMITS = {
  IMAGE: 5 * 1024 * 1024, // 5MB for images
  DOCUMENT: 10 * 1024 * 1024, // 10MB for documents
  VIDEO: 100 * 1024 * 1024, // 100MB for videos
};

/**
 * Validate file before upload
 */
export function validateFile(
  file: File,
  allowedTypes: string[],
  maxSize: number
): { valid: boolean; error?: string } {
  if (!allowedTypes.includes(file.type)) {
    return {
      valid: false,
      error: `File type not allowed. Allowed types: ${allowedTypes.join(', ')}`,
    };
  }

  if (file.size > maxSize) {
    return {
      valid: false,
      error: `File size exceeds limit. Maximum size: ${maxSize / 1024 / 1024}MB`,
    };
  }

  return { valid: true };
}
