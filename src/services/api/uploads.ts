import { API_BASE_URL, apiClient } from './config';

export interface UploadImageResponse {
  url: string;
  path: string;
  mime: string;
  size: number;
}

export type UploadedImage = UploadImageResponse;

function normalizeUploadedUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith('/')) {
    try {
      const origin = new URL(API_BASE_URL).origin;
      return `${origin}${trimmed}`;
    } catch {
      return trimmed;
    }
  }
  return trimmed;
}

export async function uploadImage(file: File): Promise<UploadedImage> {
  const formData = new FormData();
  formData.append('image', file);

  const response = await apiClient<unknown>('/uploads/images', {
    method: 'POST',
    body: formData,
  });

  const raw = ((response as { data?: Record<string, unknown> })?.data ||
    (response as Record<string, unknown>) ||
    {}) as Record<string, unknown>;

  return {
    url: normalizeUploadedUrl(String(raw.url || '')),
    path: String(raw.path || ''),
    mime: String(raw.mime || file.type || 'image/webp'),
    size: Number(raw.size ?? file.size ?? 0),
  };
}
