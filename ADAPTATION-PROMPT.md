# Meta-Prompt de Readaptación para Nuevos Proyectos

Copiá y pegá este prompt en tu agente de IA (Antigravity, Claude Code, Cursor, etc.) cuando arranques un nuevo proyecto que requiera catálogo + panel admin + storage con Supabase.

---

```markdown
Actúa como Arquitecto Senior Fullstack y adapta la arquitectura de catálogo de e-commerce de referencia a mi nuevo proyecto.

### Contexto del nuevo proyecto:
- **Nombre del proyecto**: [EJ: Tienda de Muebles Nórdicos / Ferretería Industrial / Marca de Ropa]
- **Entidades principales**:
  - Categorías: [detallar campos si difiere del estándar id, title, slug, href, image_url]
  - Productos: [detallar campos específicos: precio, stock, medidas, colores, variantes, etc.]
- **Stack**: Next.js 16 (App Router), TypeScript, Tailwind CSS, Supabase (Database, Auth SSR, Storage).

### Estándares y Decisiones Arquitectónicas Obligatorias:
1. **Autenticación y Autorización**:
   - Cuenta de administrador único protegida estrictamente mediante `app_metadata: { role: 'admin' }`.
   - NUNCA usar `user_metadata` para roles (vulnerabilidad de escalación de privilegios en el cliente).
   - Aislamiento completo en `/admin` usando `@supabase/ssr` con cookies en Server Actions y Middleware/Proxy.
   - Cero scripts o listeners de Auth en la tienda pública (cero overhead para visitantes anónimos).

2. **Base de Datos y RLS**:
   - Esquema relacional estricto con constraints en PostgreSQL (precios >= 0, regex en slugs, check types en JSONB).
   - Trigger automático de `updated_at`.
   - RLS habilitado:
     - `SELECT` público para `anon` y `authenticated`.
     - Mutaciones (`ALL`) restringidas estrictamente a `TO authenticated USING ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin') WITH CHECK (...)`.

3. **Storage y Optimización de Caché (Variante A)**:
   - Bucket público dedicado para imágenes (`products` o el nombre del proyecto).
   - RLS en `storage.objects` permitiendo `SELECT` público y mutaciones (INSERT, UPDATE, DELETE) solo a administradores (sin intentar hacer `ALTER TABLE storage.objects`).
   - Recordar que `upsert` requiere `INSERT + SELECT + UPDATE`.
   - Guardar la URL pública directa del CDN en las columnas `image_url` y `gallery_images: text[]`.
   - Configurar `remotePatterns` en `next.config.ts` para permitir `*.supabase.co` y `minimumCacheTTL: 2678400` (31 días) para proteger los buckets de egress excesivo y peticiones repetidas.
   - Script de seedeo de imágenes vía API (`scripts/seed-storage.ts`) para evitar el error de insertar binarios vacíos en `seed.sql`.

### Lo que necesito que generes en este paso:
1. El archivo SQL consolidado de migraciones (tablas, RLS, storage bucket, triggers y query de asignación de admin).
2. Los tipos TypeScript `types/database.ts`.
3. El helper de storage y Server Actions para CRUD protegido.
4. El plan de trabajo ordenado paso a paso.
```
