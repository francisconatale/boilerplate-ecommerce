/**
 * Script de referencia reutilizable para seedear imágenes a Supabase Storage con login directo.
 * Copiar a `scripts/seed-storage.ts` en el nuevo proyecto.
 */

import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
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

function parseArg(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  if (idx !== -1 && idx + 1 < process.argv.length) {
    return process.argv[idx + 1];
  }
  return undefined;
}

async function promptInput(question: string): Promise<string> {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

if (!supabaseUrl || !anonKey) {
  console.error('❌ Falta NEXT_PUBLIC_SUPABASE_URL o NEXT_PUBLIC_SUPABASE_ANON_KEY en .env.local');
  process.exit(1);
}

const BUCKET_NAME = 'products';

// Configurar items a seedear
export const SEED_ITEMS = [
  {
    id: 'producto-ejemplo-1',
    coverLocalPath: 'public/ejemplo.png',
  },
];

async function main() {
  let client;

  if (serviceRoleKey) {
    client = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  } else {
    let email = process.env.ADMIN_EMAIL || parseArg('--email');
    let password = process.env.ADMIN_PASSWORD || parseArg('--password');

    if (!email) email = await promptInput('Email del administrador: ');
    if (!password) password = await promptInput('Contraseña: ');

    client = createClient(supabaseUrl, anonKey, {
      auth: { persistSession: true, autoRefreshToken: false },
    });

    const { error: authError } = await client.auth.signInWithPassword({ email, password });
    if (authError) {
      console.error(`Error de login: ${authError.message}`);
      process.exit(1);
    }
  }

  // Upload loop...
}
