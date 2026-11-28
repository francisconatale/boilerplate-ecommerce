# Referencia: Arquitectura del Panel Admin Aislado en Next.js App Router

Este módulo documenta cómo encapsular la autenticación de administrador en Next.js sin afectar el rendimiento de la tienda pública.

---

## 1. El Concepto Arquitectónico
- **Zero footprint en el cliente público**: No se importan clientes de Auth en componentes públicos.
- **SSR puro con cookies**: `@supabase/ssr` gestiona la sesión mediante cookies HTTP seguras (`httpOnly`).
- **Seguridad en tres capas**:
  1. **Proxy / Middleware**: Bloquea URLs `/admin/*` si no hay sesión activa.
  2. **Server Actions**: Valida `user.app_metadata?.role === 'admin'` antes de ejecutar mutaciones.
  3. **Base de Datos (PostgreSQL RLS)**: La política rechaza cualquier query si el token JWT no contiene `{ "role": "admin" }` en `app_metadata`.

---

## 2. Cliente de Servidor (`lib/supabase-server.ts`)

```typescript
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import type { Database } from '../types/database';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

export async function createSupabaseServerClient() {
  if (!supabaseUrl || !anonKey) return null;
  const cookieStore = await cookies();

  return createServerClient<Database>(supabaseUrl, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options)
          );
        } catch {
          // Normal al llamarse desde Server Components de lectura
        }
      },
    },
  });
}
```

---

## 3. Proxy de Protección (`proxy.ts` / Middleware)

```typescript
import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

export async function proxy(request: NextRequest) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    return NextResponse.next();
  }

  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        supabaseResponse = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options)
        );
      },
    },
  });

  // IMPORTANTE: Siempre getUser(), jamás getSession() en el servidor
  const { data: { user } } = await supabase.auth.getUser();
  const pathname = request.nextUrl.pathname;

  // Redirigir a login si intenta entrar a /admin sin estar logueado
  if (!user && pathname.startsWith('/admin') && pathname !== '/admin/login') {
    const url = request.nextUrl.clone();
    url.pathname = '/admin/login';
    return NextResponse.redirect(url);
  }

  // Si ya está logueado y va a login, mandarlo al dashboard
  if (user && pathname === '/admin/login') {
    const url = request.nextUrl.clone();
    url.pathname = '/admin';
    return NextResponse.redirect(url);
  }

  return supabaseResponse;
}

export const config = {
  matcher: ['/admin/:path*'],
};
```

---

## 4. Acciones de Autenticación (`app/admin/auth-actions.ts`)

```typescript
'use server';

import { redirect } from 'next/navigation';
import { createSupabaseServerClient } from '@/lib/supabase-server';

export interface ActionState {
  success: boolean;
  message?: string;
  errors?: Record<string, string>;
}

export async function loginAction(
  _prevState: ActionState | null,
  formData: FormData
): Promise<ActionState> {
  const email = formData.get('email')?.toString()?.trim() || '';
  const password = formData.get('password')?.toString() || '';

  if (!email || !password) {
    return { success: false, message: 'Completá todos los campos.' };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return { success: false, message: 'Error de configuración de Supabase.' };
  }

  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    return {
      success: false,
      message: error.message === 'Invalid login credentials'
        ? 'Credenciales inválidas.'
        : error.message,
    };
  }

  redirect('/admin');
}

export async function logoutAction(): Promise<void> {
  const supabase = await createSupabaseServerClient();
  if (supabase) {
    await supabase.auth.signOut();
  }
  redirect('/admin/login');
}
```
