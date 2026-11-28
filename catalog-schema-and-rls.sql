-- ==============================================================================
-- MASTER REFERENCE SQL: Catálogo Relacional, Storage y Seguridad RLS en Supabase
-- Proyecto base: Zoka3D (Reutilizable para cualquier e-commerce / catálogo)
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. TRIGGERS Y FUNCIONES AUXILIARES
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ------------------------------------------------------------------------------
-- 2. TABLA DE CATEGORÍAS
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.categories (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL CONSTRAINT chk_categories_title_not_empty CHECK (length(trim(title)) > 0),
    slug TEXT NOT NULL UNIQUE CONSTRAINT chk_categories_slug_format CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
    href TEXT NOT NULL CONSTRAINT chk_categories_href_format CHECK (href LIKE '/%'),
    image_url TEXT NOT NULL CONSTRAINT chk_categories_image_url_not_empty CHECK (length(trim(image_url)) > 0),
    mobile_image_url TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ------------------------------------------------------------------------------
-- 3. TABLA DE PRODUCTOS
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.products (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL CONSTRAINT chk_products_name_not_empty CHECK (length(trim(name)) > 0),
    category_id TEXT REFERENCES public.categories(id) ON DELETE SET NULL,
    price NUMERIC(12, 2) NOT NULL CONSTRAINT chk_products_price_non_negative CHECK (price >= 0),
    original_price NUMERIC(12, 2) CONSTRAINT chk_products_original_price_non_negative CHECK (original_price IS NULL OR original_price >= 0),
    badge TEXT,
    in_stock BOOLEAN NOT NULL DEFAULT true,
    featured BOOLEAN NOT NULL DEFAULT false,
    image_url TEXT NOT NULL CONSTRAINT chk_products_image_url_not_empty CHECK (length(trim(image_url)) > 0),
    gallery_images TEXT[] NOT NULL DEFAULT '{}',
    description TEXT NOT NULL DEFAULT '',
    features JSONB NOT NULL DEFAULT '[]'::jsonb CONSTRAINT chk_products_features_array CHECK (jsonb_typeof(features) = 'array'),
    specs JSONB NOT NULL DEFAULT '[]'::jsonb CONSTRAINT chk_products_specs_array CHECK (jsonb_typeof(specs) = 'array'),
    faqs JSONB NOT NULL DEFAULT '[]'::jsonb CONSTRAINT chk_products_faqs_array CHECK (jsonb_typeof(faqs) = 'array'),
    manufacturing_steps JSONB NOT NULL DEFAULT '[]'::jsonb CONSTRAINT chk_products_manufacturing_steps_array CHECK (jsonb_typeof(manufacturing_steps) = 'array'),
    is_customizable BOOLEAN NOT NULL DEFAULT false,
    customization_config JSONB DEFAULT NULL CONSTRAINT chk_products_customization_config CHECK (customization_config IS NULL OR jsonb_typeof(customization_config) = 'object'),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Trigger updated_at
DROP TRIGGER IF EXISTS set_products_updated_at ON public.products;
CREATE TRIGGER set_products_updated_at
    BEFORE UPDATE ON public.products
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_updated_at();

-- Índices de consulta frecuente
CREATE INDEX IF NOT EXISTS idx_products_category_id ON public.products(category_id);
CREATE INDEX IF NOT EXISTS idx_products_featured ON public.products(featured) WHERE featured = true;
CREATE INDEX IF NOT EXISTS idx_products_in_stock ON public.products(in_stock);

-- ------------------------------------------------------------------------------
-- 4. POLÍTICAS DE ROW LEVEL SECURITY (RLS) PARA TABLAS
-- ------------------------------------------------------------------------------
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;

-- 4.1 Lectura pública para cualquier usuario (anónimo o logueado)
DROP POLICY IF EXISTS "Public read-only categories" ON public.categories;
CREATE POLICY "Public read-only categories"
    ON public.categories
    FOR SELECT
    TO anon, authenticated
    USING (true);

DROP POLICY IF EXISTS "Public read-only products" ON public.products;
CREATE POLICY "Public read-only products"
    ON public.products
    FOR SELECT
    TO anon, authenticated
    USING (true);

-- 4.2 Mutaciones restringidas al rol admin verificado por JWT app_metadata
DROP POLICY IF EXISTS "Admins can modify categories" ON public.categories;
CREATE POLICY "Admins can modify categories"
    ON public.categories
    FOR ALL
    TO authenticated
    USING ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
    WITH CHECK ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

DROP POLICY IF EXISTS "Admins can modify products" ON public.products;
CREATE POLICY "Admins can modify products"
    ON public.products
    FOR ALL
    TO authenticated
    USING ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
    WITH CHECK ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

-- ------------------------------------------------------------------------------
-- 5. STORAGE: BUCKET DE PRODUCTOS Y POLÍTICAS
-- ------------------------------------------------------------------------------
-- Crear bucket público con límites de tamaño y tipos MIME
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'products',
    'products',
    true,
    5242880, -- 5 MB
    ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/avif']
)
ON CONFLICT (id) DO UPDATE SET
    public = true,
    file_size_limit = 5242880,
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/avif'];

-- RLS de Storage (storage.objects)
-- Lectura pública
DROP POLICY IF EXISTS "Public read products storage" ON storage.objects;
CREATE POLICY "Public read products storage"
    ON storage.objects
    FOR SELECT
    TO anon, authenticated
    USING (bucket_id = 'products');

-- Mutaciones para admin (INSERT + SELECT + UPDATE requeridos para upsert funcional)
DROP POLICY IF EXISTS "Admins can upload product images" ON storage.objects;
CREATE POLICY "Admins can upload product images"
    ON storage.objects
    FOR INSERT
    TO authenticated
    WITH CHECK (
        bucket_id = 'products' AND
        (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
    );

DROP POLICY IF EXISTS "Admins can update product images" ON storage.objects;
CREATE POLICY "Admins can update product images"
    ON storage.objects
    FOR UPDATE
    TO authenticated
    USING (
        bucket_id = 'products' AND
        (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
    );

DROP POLICY IF EXISTS "Admins can delete product images" ON storage.objects;
CREATE POLICY "Admins can delete product images"
    ON storage.objects
    FOR DELETE
    TO authenticated
    USING (
        bucket_id = 'products' AND
        (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
    );

-- ------------------------------------------------------------------------------
-- 6. ASIGNACIÓN DE ROL ADMIN (Ejecutar una vez creado el usuario en Auth)
-- ------------------------------------------------------------------------------
-- Reemplazar con el email real del administrador:
-- UPDATE auth.users
-- SET raw_app_meta_data = COALESCE(raw_app_meta_data, '{}'::jsonb) || '{"role": "admin"}'::jsonb
-- WHERE email = 'admin@tudominio.com';
