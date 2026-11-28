# Reference Kit: E-Commerce Catalog & Admin Boilerplate (Next.js + Supabase)

Este directorio contiene el "enlatado" arquitectónico estandarizado de **Zoka3D**. Su propósito es servir como punto de partida y referencia reutilizable para cualquier nuevo proyecto que requiera catálogo, panel de administración seguro y subida de imágenes a Supabase Storage.

---

## 📦 Contenido del Kit

1. **[catalog-schema-and-rls.sql](./catalog-schema-and-rls.sql)**:
   - Script SQL maestro consolidado.
   - Creación de tablas (`categories`, `products`), triggers de actualización, constraints estrictos de integridad.
   - Políticas RLS completas (lectura pública, mutaciones solo para rol admin en `app_metadata`).
   - Creación de bucket de Storage con cuotas, tipos MIME y RLS de storage.
   - Script para asignar el rol admin a cualquier usuario de Auth.

2. **[auth-and-admin.md](./auth-and-admin.md)**:
   - Arquitectura del panel admin aislado.
   - Configuración de `@supabase/ssr` con cookies en Server Actions.
   - Proxy/Middleware para protección de rutas `/admin/*`.
   - Por qué `app_metadata` es la única forma segura de manejar administradores en Supabase.

3. **[storage-integration.ts](./storage-integration.ts)**:
   - Helper TypeScript tipado para subida y borrado de imágenes (`uploadProductImage`).
   - Convención de carpetas (`products/{id}/cover` y `products/{id}/gallery/{timestamp}`).
   - Snippet para `remotePatterns` en `next.config.ts`.

4. **[seed-storage.ts](./seed-storage.ts)** y **[DECISIONS.md](./DECISIONS.md)**:
   - Script para seedear imágenes locales al bucket de Storage y actualizar la base de datos automáticamente con `pnpm run seed:storage`.
   - Documento de decisiones de arquitectura (por qué no seedear binarios en `seed.sql`, por qué `app_metadata` y por qué Variante A).

5. **[ADAPTATION-PROMPT.md](./ADAPTATION-PROMPT.md)**:
   - **Meta-prompt listo para usar**: Copiá y pegá este prompt en un agente de IA en un nuevo proyecto para que readapte toda esta arquitectura a cualquier otro dominio de negocio en minutos.

---

## 🚀 Flujo Rápido de Uso en un Nuevo Proyecto
1. Ejecutar `catalog-schema-and-rls.sql` en el SQL Editor de Supabase.
2. Crear tu usuario administrador en Supabase Auth y asignarle el rol ejecutando el script del paso 6 de dicho SQL.
3. Copiar `auth-and-admin.md` y `storage-integration.ts` a tu proyecto Next.js.
4. Agregar el hostname de Supabase a `next.config.ts`.
# boilerplate-ecommerce
