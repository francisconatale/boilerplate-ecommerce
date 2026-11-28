<div align="center">

# E-Commerce Catalog & Admin Reference Kit

*Production-ready architectural boilerplate for scalable e-commerce with Next.js App Router and Supabase*

[![Next.js](https://img.shields.io/badge/Next.js-15%2F16-black?style=flat-square&logo=next.js)](https://nextjs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-blue?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Supabase](https://img.shields.io/badge/Supabase-Auth%20%7C%20DB%20%7C%20Storage-3ECF8E?style=flat-square&logo=supabase&logoColor=white)](https://supabase.com)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-RLS%20Enforced-4169E1?style=flat-square&logo=postgresql&logoColor=white)](https://www.postgresql.org)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind-CSS-38B2AC?style=flat-square&logo=tailwind-css&logoColor=white)](https://tailwindcss.com)

[Overview](#overview) • [Architecture](#architecture) • [Kit Contents](#kit-contents) • [Getting Started](#getting-started) • [Key Decisions](#key-architectural-decisions) • [AI Adaptation](#ai-adaptation-workflow)

</div>

---

## Overview

This repository is an architectural reference kit extracted and standardized from production (**Zoka3D**). It solves the common pitfalls when building modern e-commerce catalogs: fragmented database migrations, privilege escalation risks in Supabase Auth, broken image uploads in local storage seeders, and performance penalties on customer-facing routes.

### Highlights

- **Zero-Footprint Public Store**: Zero auth bundles or listeners delivered to public storefront shoppers. Maximum SEO, instant First Contentful Paint (FCP), and pure SSR/ISR.
- **Three-Tier Security Model**: Admin protection strictly enforced across Next.js Middleware, Server Actions, and PostgreSQL Row Level Security (RLS).
- **Hardened Database Schema**: PostgreSQL domain integrity with regular expression slug validation, non-negative price constraints, and structured JSONB checks.
- **Production Storage Pipeline**: Storage bucket policies, typed TypeScript upload/delete helpers, and automated local-to-cloud image synchronization.
- **AI-Native Adaptation**: Includes a meta-prompt designed to adapt the entire schema, actions, and types to any new commercial domain in minutes.

---

## Architecture

The kit separates concerns between public visitors and store operators, ensuring security is enforced at every boundary:

```mermaid
flowchart TD
    subgraph Client["Client Requests"]
        PublicUser["Public Customer"]
        AdminUser["Store Operator"]
    end

    subgraph Edge["Routing & Middleware Layer"]
        PublicRoute["/ (Public Storefront)"]
        AdminRoute["/admin/* (Protected Panel)"]
        Proxy["Next.js Proxy / Middleware"]
    end

    subgraph Server["Next.js Server Layer (SSR & Actions)"]
        PublicSSR["Server Components (Read Only)"]
        AdminActions["Server Actions (@supabase/ssr)"]
    end

    subgraph Supabase["Supabase Cloud Infrastructure"]
        Auth["Supabase Auth (JWT with app_metadata)"]
        DB[("PostgreSQL (Strict RLS & Constraints)")]
        Storage[("Supabase Storage (CDN Bucket)")]
    end

    PublicUser -->|Fast Read| PublicRoute --> PublicSSR --> DB
    AdminUser --> AdminRoute --> Proxy
    Proxy -->|Unauthenticated| Redirect["Redirect to /admin/login"]
    Proxy -->|Authenticated| AdminActions
    AdminActions --> Auth
    AdminActions -->|Mutations with Admin JWT| DB
    AdminActions -->|Uploads & CDN Sync| Storage
```

### Security Layers

1. **Routing Protection (Edge/Proxy)**: Middleware intercepts all `/admin/*` traffic, checking authenticated session state via `@supabase/ssr` cookies before route compilation.
2. **Execution Protection (Server Actions)**: Every mutation verifies user session integrity and validates `user.app_metadata.role === 'admin'` before database interaction.
3. **Storage & Data Protection (PostgreSQL RLS)**: The database independently validates the cryptographically signed JWT claim `(auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'` for any `INSERT`, `UPDATE`, or `DELETE`.

> [!IMPORTANT]
> **Privilege Escalation Warning**<br>
> Never store administrative roles in `user_metadata`. Because Supabase allows clients to update their own `user_metadata` via `supabase.auth.updateUser()`, storing role flags there creates a critical privilege escalation vulnerability. This boilerplate exclusively uses `raw_app_meta_data`.

---

## Kit Contents

| Resource | Purpose | Format |
|---|---|---|
| [`catalog-schema-and-rls.sql`](./catalog-schema-and-rls.sql) | Master SQL migration: tables (`categories`, `products`), check constraints, RLS policies, storage bucket rules, and admin role query. | PostgreSQL / Supabase SQL |
| [`auth-and-admin.md`](./auth-and-admin.md) | Blueprint and code implementation for isolated `/admin` authentication, SSR client setup, middleware proxy, and server actions. | Markdown / TypeScript |
| [`storage-integration.ts`](./storage-integration.ts) | Typed helpers (`uploadProductImage`, `deleteProductImage`), folder conventions (`cover` vs `gallery`), and Next.js image configuration. | TypeScript Module |
| [`seed-storage.ts`](./seed-storage.ts) | Idempotent CLI script to upload local assets to Supabase Storage and sync live CDN URLs into PostgreSQL records. | TypeScript Executable |
| [`DECISIONS.md`](./DECISIONS.md) | Architectural Decision Records (ADRs) detailing S3 sync mechanics, metadata security, CDN URL variants, and RLS error mitigation. | Architecture Docs |
| [`ADAPTATION-PROMPT.md`](./ADAPTATION-PROMPT.md) | Structured meta-prompt to reconfigure this template for different domain models (apparel, furniture, industrial equipment) via AI agents. | LLM Meta-Prompt |

---

## Getting Started

### Prerequisites

- [Node.js](https://nodejs.org/) `>= 20.x` and [pnpm](https://pnpm.io/) (or npm / yarn).
- A [Supabase](https://supabase.com/) project (hosted or local via Supabase CLI).
- A [Next.js](https://nextjs.org/) App Router application (`>= 15`).

### 1. Provision Database and Storage

1. Navigate to the **SQL Editor** in your Supabase Dashboard.
2. Copy the entire contents of [`catalog-schema-and-rls.sql`](./catalog-schema-and-rls.sql) and execute the script.
3. This creates:
   - `public.categories` and `public.products` with integrity constraints.
   - Automatic `updated_at` timestamps via PostgreSQL trigger.
   - Public read and admin-only write RLS policies.
   - The `products` storage bucket with a 5MB size ceiling and image MIME type whitelist.

### 2. Configure the Administrator Role

Create your user account via **Supabase Auth** (email/password), then assign the admin claim by running this query in the SQL Editor:

```sql
UPDATE auth.users
SET raw_app_meta_data = COALESCE(raw_app_meta_data, '{}'::jsonb) || '{"role": "admin"}'::jsonb
WHERE email = 'admin@yourdomain.com';
```

### 3. Integrate Auth and Server Actions

Follow the blueprints in [`auth-and-admin.md`](./auth-and-admin.md):

1. Install dependencies in your Next.js application:
   ```bash
   pnpm add @supabase/supabase-js @supabase/ssr
   ```
2. Place the server client in `lib/supabase-server.ts`.
3. Configure the middleware protection proxy in `proxy.ts` (or `middleware.ts`).
4. Implement admin authentication handlers in `app/admin/auth-actions.ts`.

### 4. Configure Storage & Image Optimization

1. Copy [`storage-integration.ts`](./storage-integration.ts) into your project's `lib/storage.ts`.
2. Configure `next.config.ts` to whitelist your Supabase Storage CDN hostname:

```typescript
// next.config.ts
import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  images: {
    formats: ['image/avif', 'image/webp'],
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '*.supabase.co',
        pathname: '/storage/v1/object/public/**',
      },
    ],
  },
};

export default nextConfig;
```

### 5. Seed Images to Supabase Storage

> [!TIP]
> **Why avoid inserting binary files in `seed.sql`?**<br>
> Raw SQL `INSERT INTO storage.objects` only writes database metadata; it does **not** transfer binary bytes to the underlying S3 storage engine. This results in `404 Not Found` errors when fetching images via the CDN.

Use the provided Node.js sync tool to upload initial assets:

1. Add [`seed-storage.ts`](./seed-storage.ts) to your `scripts/` directory.
2. Add your environment variables in `.env.local`:
   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://<your-project-ref>.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
   SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
   ```
3. Execute the sync script:
   ```bash
   pnpm tsx scripts/seed-storage.ts
   ```

---

## Key Architectural Decisions

Full rationale and trade-off analysis are documented in [`DECISIONS.md`](./DECISIONS.md):

- **ADR 01: Storage Seeding via API Script vs. SQL**: Decouples image binary transfer from SQL migrations, providing idempotent uploads and guaranteed CDN synchronization.
- **ADR 02: Admin Authorization via `app_metadata`**: Prevents client-side role manipulation by utilizing server-only claims signed within the JWT.
- **ADR 03: Direct CDN URLs (Variant A)**: Persists full CDN URLs in `image_url` and `gallery_images: text[]`, simplifying queries and integrating cleanly with `next/image`.
- **ADR 04: Storage Ownership Resolution**: Avoids `ERROR 42501 (must be owner of table objects)` by attaching policies directly without attempting prohibited `ALTER TABLE` operations on managed infrastructure.

---

## AI Adaptation Workflow

When starting a project with a distinct domain model (e.g., fashion, electronics, real estate):

1. Open [`ADAPTATION-PROMPT.md`](./ADAPTATION-PROMPT.md).
2. Fill in your project entity requirements (custom attributes, specs, variations).
3. Paste the prompt into your AI coding assistant (Antigravity, Claude Code, Cursor) to generate adapted migrations, TypeScript types, and UI components in a single prompt cycle.
