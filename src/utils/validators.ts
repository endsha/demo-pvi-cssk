// Tax code (raw): 10 (base) or 13 (base + 3-digit branch) digits.
// Note: 12 digits is NOT a valid tax code — that length belongs to the new
// CCCD format, so allowing it here would misclassify user input.
export const TAX_CODE_RE = /^(\d{10}|\d{13})$/;
// Tax code (display): 10 digits + optional -XXX branch suffix.
export const TAX_CODE_DISPLAY_RE = /^\d{10}(-\d{3})?$/;

// VN phone (mobile or landline):
// - 10-11 digits starting with 0 (mobile 10 digits, landline 10-11 digits), or
// - 11-12 digits starting with country code 84.
export const PHONE_VN_RE = /^(0\d{9,10}|84\d{9,10})$/;

// CCCD / CMND: 9 (old CMND) or 12 (new CCCD) digits.
export const CCCD_RE = /^(\d{9}|\d{12})$/;

// Strict variants for flows whose BRD pins exact lengths (WHL-01): CCCD /
// số định danh 12 chữ số, SĐT di động 10 chữ số bắt đầu bằng 0.
export const CCCD_12_RE = /^\d{12}$/;
// CMND cũ — đúng 9 chữ số (form tách riêng loại CMND và CCCD, PVIAD-344).
export const CMND_9_RE = /^\d{9}$/;
export const PHONE_VN_10_RE = /^0\d{9}$/;
// PVIAD-346 — SĐT webview HLB (CSSK/SKTT/NTN): CHỈ số di động, đúng 10 chữ
// số, đầu số 03/05/07/08/09 (chốt lại 20/11 — bỏ số cố định 02). Khớp
// `PHONE_VN_WEBVIEW_RE` BE.
export const PHONE_VN_WEBVIEW_RE = /^0[35789]\d{8}$/;

/** PVIAD-346 — ô SĐT webview HLB chỉ nhận số di động 10 chữ số: tối đa 10
 *  ký tự, tự bỏ mọi ký tự không phải số khi gõ/dán. */
export const PHONE_WEBVIEW_MAX_LENGTH = 10;

export const phoneDigits = (raw: string): string =>
  raw.replace(/\D/g, '').slice(0, PHONE_WEBVIEW_MAX_LENGTH);

/** Dùng cho `Form.Item getValueFromEvent` của ô SĐT webview HLB. */
export const phoneDigitsFromEvent = (e: { target: { value: string } }): string =>
  phoneDigits(e.target.value);

// Hộ chiếu / số định danh tự do — chỉ chữ Latin + số, không ký tự đặc biệt.
export const ALPHANUMERIC_RE = /^[A-Za-z0-9]+$/;

// IMEI thiết bị — 14-17 chữ số. Bao đủ TAC 14 chữ + Luhn 15 chữ (chuẩn
// GSM/3GPP TS 22.016) + IMEISV 16 chữ + edge 17. Cùng regex BE
// `LookupMdmDmxRequestDto` để 2 tầng không drift.
export const IMEI_RE = /^\d{14,17}$/;

// Policy number — số master policy PVI thực tế có dạng
// `26/08/HĐNT/ANMTD/000013` (dấu `/` phân cách + ký tự tiếng Việt như `Đ`).
// Cho phép Unicode letter (`\p{L}`) + digit + `/` + `-`, 6–32 chars.
// Regex chỉ là gate loại bỏ input rõ ràng sai để không tốn round-trip
// API + Turnstile; BE là source of truth cho lookup.
export const POLICY_NUMBER_RE = /^[\p{L}0-9/-]{6,32}$/u;

// VN address — Unicode letters + digits + whitespace + delimiters (`,-/.`).
// Cho phép field free-text nhưng chặn ký tự đặc biệt lạ. Không strict về
// dấu cách/định dạng vì user gõ tự do.
export const ADDRESS_VN_RE = /^[\p{L}\p{M}0-9\s,\-/.]+$/u;

// Biển số xe VN — dạng `59A1-123.45` / `29H1-999.99` / `MD-BS-AB-1234`.
// 8-10 ký tự chữ hoa + số + `-` + `.`. Không strict format PIAS trả về
// nhiều dạng, chỉ dùng ký tự allowlist + length range.
export const LICENSE_PLATE_VN_RE = /^[A-Z0-9\-.]{8,10}$/;

// Số khung / số máy xe máy — 6-30 alphanumeric hoa. Không có định dạng
// chuẩn cross-manufacturer, gate cơ bản để chặn ký tự đặc biệt / quá dài.
export const VEHICLE_SERIAL_RE = /^[A-Z0-9]{6,30}$/;

export function isValidTaxCode(value: string): boolean {
  return TAX_CODE_RE.test(value) || TAX_CODE_DISPLAY_RE.test(value);
}

export function isValidCccd(value: string): boolean {
  return CCCD_RE.test(value);
}

// Auto-format tax code: strip non-digits and insert a dash before the 3-digit
// branch suffix. Only formats when the input is long enough to be unambiguously
// a branched tax code (>10 digits), otherwise the raw digits pass through so
// intermediate typing states don't get a stray dash.
// "0100000000"     -> "0100000000"
// "0100000000000"  -> "0100000000-000"
// Extra characters past 13 total digits are dropped.
export function formatTaxCode(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 13);
  if (digits.length <= 10) return digits;
  return `${digits.slice(0, 10)}-${digits.slice(10)}`;
}

// Che phần giữa SĐT khi hiện lại trên màn kết quả tra cứu: giữ 4 số đầu và
// 3 số cuối để khách nhận ra số của mình, mà người đứng cạnh không đọc được
// cả số. "0912345678" -> "0912 *** 678".
//
// Dưới 7 chữ số thì trả nguyên: che một số quá ngắn vừa không giấu được gì
// vừa làm nó không còn đọc ra là số điện thoại.
export function maskPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 7) return digits;
  return `${digits.slice(0, 4)} *** ${digits.slice(-3)}`;
}

// Passport: 6-12 alphanumeric characters. Kept separate from ALPHANUMERIC_RE
// because that one has no length bound.
export const PASSPORT_RE = /^[A-Za-z0-9]{6,12}$/;

// Invoice "Số hộ chiếu" field (PVIAD-254) — strict uppercase, input is
// auto-uppercased on change so this only needs to match the normalized form.
export const INVOICE_PASSPORT_RE = /^[A-Z0-9]{6,12}$/;

// Số hộ chiếu của người tham gia bảo hiểm (PVIAD-343): 6–12 ký tự chữ IN HOA
// + số, BẮT BUỘC có ít nhất 1 chữ cái và 1 chữ số (toàn số / toàn chữ → không
// hợp lệ). Ô nhập tự viết hoa nên chỉ cần khớp dạng đã chuẩn hóa.
export const IDENTITY_PASSPORT_RE = /^(?=.*[A-Z])(?=.*\d)[A-Z0-9]{6,12}$/;
