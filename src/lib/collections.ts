import type { NanoModel } from '../types/case';

/**
 * Editorial task-oriented collections (2026-12-16 AI action plan).
 *
 * Mirrors COLLECTION_MAP in functions/_middleware.ts: the SPA route
 * /collection/:slug applies these filters so the client view matches the
 * SSR copy and structured data served at the edge.
 */
export interface CollectionFilter {
  slug: string;
  nameZh: string;
  nameEn: string;
  query: string;
  categorySlug?: string;
  modelFilter?: NanoModel;
}

export const COLLECTIONS: CollectionFilter[] = [
  {
    slug: 'ecommerce-heroshots',
    nameZh: '电商主图转化精选',
    nameEn: 'E-commerce Hero Shots',
    query: 'product',
    categorySlug: 'product-ecommerce',
  },
  {
    slug: 'typography-posters',
    nameZh: '零乱码双语排版海报',
    nameEn: 'Native Typography Posters',
    query: 'poster',
    categorySlug: 'posters-layout',
    modelFilter: 'nano-banana-3',
  },
  {
    slug: 'film-portraits',
    nameZh: '35mm 胶片感人像',
    nameEn: '35mm Film Portraits',
    query: 'portrait',
    categorySlug: 'portraits-selfies',
  },
  {
    slug: 'sticker-packs',
    nameZh: '透明底贴纸与素材包',
    nameEn: 'Transparent Sticker Packs',
    query: 'sticker',
    categorySlug: 'stickers-assets',
  },
  {
    slug: 'isometric-3d',
    nameZh: '等轴测 3D 微缩世界',
    nameEn: 'Isometric 3D Dioramas',
    query: 'isometric',
    categorySlug: '3d-rendering',
  },
];

export const COLLECTION_FILTERS: Record<string, CollectionFilter> = Object.fromEntries(
  COLLECTIONS.map((c) => [c.slug, c]),
);
