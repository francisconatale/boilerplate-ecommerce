# Decisiones de Arquitectura: E-Commerce con Supabase + Next.js

Este documento recopila las decisiones de arquitectura de software, infraestructura y seguridad tomadas en este boilerplate para resolver problemas recurrentes en proyectos de e-commerce.

---

## Decisión 01: Seedeo de Imágenes en Supabase Storage (SQL vs API Script)

### Contexto y Problema
Al inicializar o reiniciar una base de datos con `supabase db reset` o correr `seed.sql`, los desarrolladores frecuentemente intentan insertar registros directamente en `storage.objects` mediante sentencias SQL `INSERT`.
- **Consecuencia**: Esto solo crea la fila de metadatos relacionales en PostgreSQL, pero **los bytes del archivo físico (PNG/JPG) no se escriben en el backend S3/almacenamiento de Supabase**.
- **Resultado en producción**: Al solicitar la URL pública del CDN de Supabase, el servidor devuelve un error `404 Not Found` (archivo inexistente).

### Decisión
No intentar insertar archivos binarios por SQL en `seed.sql`. En su lugar, estandarizar un script de inicialización con Node.js / TypeScript:
- **Archivo**: `scripts/seed-storage.ts`
- **Comando**: `pnpm run seed:storage`

### Mecánica de Funcionamiento
1. Lee las imágenes iniciales locales del directorio `public/`.
2. Las envía a través del SDK oficial `@supabase/supabase-js` al bucket de Storage (`products`) mediante `supabase.storage.from('products').upload(...)` usando `upsert: true`.
3. Obtiene las URLs públicas generadas por el CDN (`getPublicUrl(path)`).
4. Actualiza automáticamente las filas correspondientes en las tablas `products` y `categories` con las URLs definitivas.

### Beneficios
- Garantiza que tanto los bytes en S3/Storage como las URLs en PostgreSQL estén 100% sincronizados.
- Idempotente: gracias a `upsert: true`, se puede ejecutar tantas veces como sea necesario sin duplicar ni romper archivos.
- Permite pasar de archivos locales a URLs de CDN en un solo comando para nuevos despliegues.

---

## Decisión 02: Autorización de Administrador Único vía `app_metadata`

### Contexto y Problema
Muchos proyectos guardan el rol del usuario en `user_metadata` (`user.user_metadata.role = 'admin'`). En Supabase, `raw_user_meta_data` es modificable por cualquier usuario autenticado desde el cliente web mediante `supabase.auth.updateUser()`, lo que genera una vulnerabilidad crítica de escalación de privilegios.

### Decisión
- La autorización reside estrictamente en `raw_app_meta_data`, accesible en el token JWT como `auth.jwt() -> 'app_metadata' ->> 'role'`.
- `app_metadata` solo puede ser modificado mediante la `service_role` key o directamente vía SQL por el administrador del sistema.
- El panel `/admin` valida esta metadata tanto en middleware como en Server Actions y en las políticas RLS de PostgreSQL.

---

## Decisión 03: Almacenamiento de URLs de Storage (Variante A: Direct CDN URL)

### Contexto y Problema
Existe la disyuntiva entre guardar el path relativo (`products/123/cover.webp`) o la URL completa de CDN (`https://<project-ref>.supabase.co/storage/v1/object/public/...`).

### Decisión
- Se almacena la URL completa del CDN directamente en `products.image_url` y `products.gallery_images` (`text[]`).
- **Justificación**: Mantiene el modelo de datos plano, elimina transformaciones en tiempo de render y permite compatibilidad transparente con `next/image` configurando `remotePatterns` en `next.config.ts`.

---

## Decisión 04: Permisos en `storage.objects` (ERROR 42501: must be owner of table objects)

### Contexto y Problema
Al crear migraciones de Storage, es tentador escribir `ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;`.
- En Supabase administrado, la tabla `storage.objects` pertenece al rol interno del sistema `supabase_storage_admin`.
- El rol con el que se ejecutan las migraciones y el SQL Editor es `postgres`.
- Si `postgres` intenta ejecutar `ALTER TABLE storage.objects`, PostgreSQL lanza el error `ERROR: 42501: must be owner of table objects`.

### Decisión
- **Nunca ejecutar `ALTER TABLE storage.objects ...`**.
- La tabla `storage.objects` ya viene con Row Level Security habilitado por defecto en la infraestructura de Supabase.
- El rol `postgres` tiene permisos suficientes para ejecutar directamente `CREATE POLICY ... ON storage.objects` y `DROP POLICY ... ON storage.objects`.
- **Justificación**: Mantiene el modelo de datos plano, elimina transformaciones en tiempo de render y permite compatibilidad transparente con `next/image` configurando `remotePatterns` en `next.config.ts`.
