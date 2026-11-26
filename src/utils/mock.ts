/**
 * Bản demo chạy toàn bộ bằng mock — không gọi API nào. Tắt bằng
 * `VITE_USE_MOCK=false` để gọi `VITE_API_BASE_URL` thật.
 */
export const USE_MOCK = import.meta.env.VITE_USE_MOCK !== 'false';
