/**
 * PVIAD-347 — Tuổi TRÒN (số lần sinh nhật đã qua) tại một ngày lịch
 * `YYYY-MM-DD`. Sinh nhật RƠI ĐÚNG ngày mốc thì coi như ĐÃ qua: sinh
 * 01/12/2008, mốc 01/12/2026 ⇒ 18; sinh 02/12/2008 cùng mốc ⇒ 17.
 *
 * Đọc thẳng năm/tháng/ngày từ chuỗi nên không lệch theo múi giờ máy. Mirror
 * `completedAge` (admin-api, `common/date/calendar-date.ts`) — lệch quy ước
 * là khách thấy "đủ tuổi" ở form rồi bị API từ chối.
 */
export function completedAge(birthDate: string, atDate: string): number {
  const [by, bm, bd] = birthDate.slice(0, 10).split('-').map(Number);
  const [ay, am, ad] = atDate.slice(0, 10).split('-').map(Number);
  const hadBirthday = am > bm || (am === bm && ad >= bd);
  return hadBirthday ? ay - by : ay - by - 1;
}
