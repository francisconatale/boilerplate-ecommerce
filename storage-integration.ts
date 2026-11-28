/**
 * Helper de integración para Supabase Storage (Variante A: Direct Public URL).
 * Reutilizable en `lib/storage.ts` de cualquier proyecto Next.js + Supabase.
 */

import { supabase } from '@/lib/supabase';

const BUCKET_NAME = 'products';

export interface UploadResult {
  url: string | null;
  error: string | null;
  path?: string;
}

/**
 * Sube una imagen al bucket público de productos y retorna la URL directa del CDN.
 * 
 * @param file Objeto File proveniente de un input tipo file
 * @param entityId ID único de la entidad (ej. slug o id del producto)
 * @param isCover true si es la imagen principal ('cover'), false si es de galería
 */
export async function uploadProductImage(
  file: File,
  entityId: string,
  isCover: boolean = false
): Promise<UploadResult> {
  if (!supabase) {
    return { url: null, error: 'Supabase client is not initialized.' };
  }

  const extension = file.name.split('.').pop()?.toLowerCase() || 'webp';
  const cleanId = entityId.trim().toLowerCase().replace(/[^a-z0-9-_]/g, '');

  const path = isCover
    ? `${cleanId}/cover.${extension}`
    : `${cleanId}/gallery/${Date.now()}-${file.name.replace(/[^a-zA-Z0-9.-]/g, '_')}`;

  const { error: uploadError } = await supabase.storage
    .from(BUCKET_NAME)
    .upload(path, file, {
      cacheControl: '3600',
      upsert: true,
    });

  if (uploadError) {
    return { url: null, error: uploadError.message };
  }

  const { data } = supabase.storage.from(BUCKET_NAME).getPublicUrl(path);
  return { url: data.publicUrl, error: null, path };
}

/**
 * Borra una imagen del storage a partir de su path relativo.
 */
export async function deleteProductImage(path: string): Promise<{ error: string | null }> {
  if (!supabase) return { error: 'Supabase client is not initialized.' };

  const { error } = await supabase.storage.from(BUCKET_NAME).remove([path]);
  return { error: error ? error.message : null };
}

/**
 * SNIPPET REQUERIDO EN `next.config.ts`:
 * 
 * export default {
 *   images: {
 *     formats: ['image/avif', 'image/webp'],
 *     minimumCacheTTL: 2678400, // 31 días de caché: evita requests repetidos al bucket de Supabase
 *     remotePatterns: [
 *       {
 *         protocol: 'https',
 *         hostname: '*.supabase.co',
 *         pathname: '/storage/v1/object/public/**',
 *       },
 *     ],
 *   },
 * };
 */
