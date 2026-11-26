/**
 * Landing config API — shared cho:
 *   1. PartnerLayout (fetch partner metadata + list product được sell) — thay
 *      hardcode `src/config/partners.ts` cũ.
 *   2. LioLayout / các trang lookup partner-product (menu điều hướng dynamic).
 *
 * BE: `GET /landing/config/:partnerCode` và `GET /landing/config/:partnerCode/
 * :productSlug`. Public + LandingOriginGuard + rate limit landing-read.
 */

import { apiGet } from '../utils/http';

export type LandingMenuItemType = 'pdf' | 'external';

export interface LandingMenuItem {
  id: string;
  label: string;
  type: LandingMenuItemType;
  /** PDF: presigned URL TTL 1h; External: URL cứng do admin cấu hình. */
  url: string;
  order: number;
}

export interface LandingPartnerBranding {
  logo?: string;
  accent?: string;
}

export interface LandingPartner {
  /** Slug lowercase — URL segment + attribution header. */
  slug: string;
  name: string;
  tracking: { source: string };
  branding: LandingPartnerBranding | null;
}

export interface LandingProduct {
  /** PIAS code — lưu vào SalesOrder khi tạo đơn (BE dùng để sync PIAS). */
  code: string;
  /** URL segment (`/partner/<slug>/<slug>/buy/...`) — khớp `Product.slug` DB. */
  slug: string;
  name: string;
}

/** Response của `GET /landing/config/:partnerCode` — partner-only. */
export interface LandingPartnerSummary {
  partner: LandingPartner;
  products: LandingProduct[];
}

/** Response của `GET /landing/config/:partnerCode/:productSlug` — product-scoped. */
export interface LandingProductConfig {
  partner: LandingPartner;
  product: LandingProduct;
  menuItems: LandingMenuItem[];
}

export const landingConfigService = {
  getPartner: (partnerCode: string) =>
    apiGet<LandingPartnerSummary>(`/landing/config/${partnerCode}`),
  getProductConfig: (partnerCode: string, productSlug: string) =>
    apiGet<LandingProductConfig>(`/landing/config/${partnerCode}/${productSlug}`),
};
