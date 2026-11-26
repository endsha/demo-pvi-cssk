import { useMutation, useQuery } from '@tanstack/react-query';

import type { PaymentGateway } from '../config';
import { useWebviewPartnerCode } from '../navigation';
import {
  csskHlbService,
  type LeadInput,
  type OrderRef,
  type OrderResult,
  type OrderStatusResult,
  type PaymentResult,
  type Province,
  type QuoteInput,
  type QuoteResult,
  type SaveOrderInput,
  type Ward,
} from './csskHlbService';

export const csskHlbKeys = {
  all: ['csskHlb'] as const,
  provinces: () => [...csskHlbKeys.all, 'provinces'] as const,
  wards: (provinceCode: string) => [...csskHlbKeys.all, 'wards', provinceCode] as const,
  orderStatus: (orderId: string) => [...csskHlbKeys.all, 'orderStatus', orderId] as const,
};

// Các hook theo sản phẩm tự lấy `:partnerCode` từ route webview (segment
// `/landing/<partnerCode>/010704HL/*`) — caller không phải truyền.

/** Tính lại phí mỗi khi KH đổi lựa chọn — mutation (debounce ở caller). */
export const useQuote = () => {
  const partnerCode = useWebviewPartnerCode();
  return useMutation<QuoteResult, Error, QuoteInput>({
    mutationFn: (input) => csskHlbService.quote(partnerCode, input),
  });
};

export const useSaveOrder = () => {
  const partnerCode = useWebviewPartnerCode();
  return useMutation<
    OrderResult,
    Error,
    { input: SaveOrderInput; turnstileToken: string }
  >({
    mutationFn: ({ input, turnstileToken }) =>
      csskHlbService.saveOrder(partnerCode, input, turnstileToken),
  });
};

export const useFetchProposal = () => {
  const partnerCode = useWebviewPartnerCode();
  return useMutation<Blob | null, Error, { index: number; input: SaveOrderInput }>({
    mutationFn: ({ index, input }) => csskHlbService.fetchProposal(partnerCode, index, input),
  });
};

export const useInitPayment = () => {
  const partnerCode = useWebviewPartnerCode();
  return useMutation<
    PaymentResult,
    Error,
    { order: Pick<OrderResult, 'orderId' | 'paymentUrl'>; gateway: PaymentGateway }
  >({
    mutationFn: ({ order }) => csskHlbService.initPayment(partnerCode, order),
  });
};

export const useSubmitLead = () => {
  const partnerCode = useWebviewPartnerCode();
  return useMutation<void, Error, { input: LeadInput; turnstileToken: string }>({
    mutationFn: ({ input, turnstileToken }) =>
      csskHlbService.submitLead(partnerCode, input, turnstileToken),
  });
};

/**
 * Long-polling (2026-09-27) — mỗi lượt gọi `getOrderStatus` GIỮ LẠI ở
 * server admin-api tới khi trạng thái đổi hoặc hết ngân sách chờ, thay vì
 * client tự canh nhịp cố định rồi gọi lại (trước đây 3s/10s, tới ~20 lượt
 * gọi/phút). `refetchInterval` chỉ còn là "gọi lại ngay sau khi lượt chờ
 * trước đó kết thúc" — thời gian thật giữa 2 lần gọi do SERVER quyết định
 * (không quá `CSSK_ORDER_STATUS_WAIT_MS`), không phải interval này.
 */
const CSSK_ORDER_STATUS_WAIT_MS = 20_000;

export const useOrderStatus = (order: OrderRef | undefined) => {
  const partnerCode = useWebviewPartnerCode();
  return useQuery<OrderStatusResult, Error>({
    queryKey: csskHlbKeys.orderStatus(order?.orderId ?? '__none__'),
    queryFn: () =>
      csskHlbService.getOrderStatus(partnerCode, order!, CSSK_ORDER_STATUS_WAIT_MS),
    enabled: !!order,
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      if (status === 'ISSUED' || status === 'FAILED') return false;
      // Lỗi không phục hồi được — ngừng poll thay vì quay vòng vô hạn.
      if (query.state.error) return false;
      // Gọi lại gần như ngay — bản thân queryFn đã "chờ" ở server, khoảng
      // cách thật giữa 2 lần gọi do đó luôn ≈ thời gian server giữ request
      // (tới 20s), không phải giá trị nhỏ này.
      return 200;
    },
    refetchIntervalInBackground: false,
  });
};

export const useProvinces = () => {
  const partnerCode = useWebviewPartnerCode();
  return useQuery<Province[], Error>({
    queryKey: csskHlbKeys.provinces(),
    queryFn: () => csskHlbService.fetchProvinces(partnerCode),
    staleTime: 30 * 60 * 1000,
  });
};

export const useWards = (provinceCode: string | undefined) => {
  const partnerCode = useWebviewPartnerCode();
  return useQuery<Ward[], Error>({
    queryKey: csskHlbKeys.wards(provinceCode ?? '__none__'),
    queryFn: () => csskHlbService.fetchWards(partnerCode, provinceCode!),
    enabled: !!provinceCode,
    staleTime: 30 * 60 * 1000,
  });
};

