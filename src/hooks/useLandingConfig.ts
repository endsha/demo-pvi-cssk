import { useQuery } from '@tanstack/react-query';

import {
  landingConfigService,
  type LandingPartnerSummary,
  type LandingProductConfig,
} from '../services/landingConfigService';

/**
 * React Query keys — public tránh drift với các hook consumer khác
 * (invalidate từ ngoài nếu cần).
 */
export const landingConfigKeys = {
  all: ['landingConfig'] as const,
  partner: (partnerCode: string) =>
    [...landingConfigKeys.all, 'partner', partnerCode] as const,
  product: (partnerCode: string, productSlug: string) =>
    [...landingConfigKeys.all, 'product', partnerCode, productSlug] as const,
};

/**
 * Fetch partner metadata + list product được sell — dùng bởi PartnerLayout.
 * StaleTime 5' vì presigned URL trong products chưa dùng ở endpoint này,
 * nhưng để đồng nhất với product-config query key.
 */
export function useLandingPartner(partnerCode: string | undefined) {
  return useQuery<LandingPartnerSummary, Error>({
    queryKey: partnerCode
      ? landingConfigKeys.partner(partnerCode)
      : ['landingConfig', 'partner', 'idle'],
    queryFn: () => landingConfigService.getPartner(partnerCode!),
    enabled: !!partnerCode,
    // 8' — nhỏ hơn BE PDF_PRESIGN_TTL_SECONDS (default 600s = 10') để
    // refetch trước khi URL expire. Nếu BE đổi TTL, cập nhật value này.
    staleTime: 8 * 60 * 1000,
    retry: 1,
  });
}

/**
 * Fetch config partner-product (menu điều hướng + metadata). Dùng bởi
 * LioLayout — trước đây là `useLioConfig`, giờ consolidate. StaleTime 5'
 * safe vì PDF presigned URL TTL 1h.
 */
export function useLandingProductConfig(
  partnerCode: string | undefined,
  productSlug: string | undefined,
) {
  const enabled = !!partnerCode && !!productSlug;
  return useQuery<LandingProductConfig, Error>({
    queryKey: enabled
      ? landingConfigKeys.product(partnerCode!, productSlug!)
      : ['landingConfig', 'product', 'idle'],
    queryFn: () =>
      landingConfigService.getProductConfig(partnerCode!, productSlug!),
    enabled,
    // 8' — nhỏ hơn BE PDF_PRESIGN_TTL_SECONDS (default 600s = 10') để
    // refetch trước khi URL expire. Nếu BE đổi TTL, cập nhật value này.
    staleTime: 8 * 60 * 1000,
    retry: 1,
  });
}
