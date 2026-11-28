/**
 * Script de referencia reutilizable para seedear imágenes a Supabase Storage.
 * Copiar a `scripts/seed-storage.ts` en el nuevo proyecto.
 */

import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), '.env.local');
  if (fs.existsSync(envPath)) {
    const lines = fs.readFileSync(envPath, 'utf-8').split('\n');
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const [key, ...rest] = trimmed.split('=');
      const val = rest.join('=').trim().replace(/^["']|["']$/g, '');
      if (key && !process.env[key.trim()]) {
        process.env[key.trim()] = val;
      }
    }
  }
}

loadEnvLocal();

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
const authKey = serviceRoleKey || anonKey;

if (!supabaseUrl || !authKey) {
  console.error('❌ Falta NEXT_PUBLIC_SUPABASE_URL o credenciales en .env.local');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, authKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const BUCKET_NAME = 'products';

// Configurar aquí los productos y rutas a sus imágenes locales
export const SEED_ITEMS = [
  {
    id: 'producto-ejemplo-1',
    coverLocalPath: 'public/ejemplo.png',
    galleryLocalPaths: ['public/ejemplo.png'],
  },
];

function getMimeType(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  switch (ext) {
    case '.png': return 'image/png';
    case '.jpg':
    case '.jpeg': return 'image/jpeg';
    case '.webp': return 'image/webp';
    case '.avif': return 'image/avif';
    default: return 'application/octet-stream';
  }
}

async function uploadFile(localRelativePath: string, storagePath: string): Promise<string | null> {
  const fullPath = path.resolve(process.cwd(), localRelativePath);
  if (!fs.existsSync(fullPath)) return null;

  const fileBuffer = fs.readFileSync(fullPath);
  const contentType = getMimeType(fullPath);

  const { error } = await supabase.storage.from(BUCKET_NAME).upload(storagePath, fileBuffer, {
    contentType,
    upsert: true,
    cacheControl: '3600',
  });

  if (error) {
    console.error(`Error subiendo ${storagePath}:`, error.message);
    return null;
  }

  const { data } = supabase.storage.from(BUCKET_NAME).getPublicUrl(storagePath);
  return data.publicUrl;
}

export async function runStorageSeed() {
  console.log(`Subiendo imágenes al bucket '${BUCKET_NAME}'...`);
  for (const item of SEED_ITEMS) {
    const ext = path.extname(item.coverLocalPath).replace('.', '') || 'png';
    const coverPath = `products/${item.id}/cover.${ext}`;
    const coverUrl = await uploadFile(item.coverLocalPath, coverPath);

    if (coverUrl) {
      await supabase
        .from('products')
        .update({ image_url: coverUrl })
        .eq('id', item.id);
      console.log(`✓ Producto ${item.id} actualizado con URL: ${coverUrl}`);
    }
  }
}
