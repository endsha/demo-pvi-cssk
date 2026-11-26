import type { ThemeConfig } from 'antd';

export const metaTheme: ThemeConfig = {
  token: {
    colorPrimary: '#0064E0',
    colorPrimaryHover: '#0143B5',
    colorPrimaryActive: '#004BB9',
    colorTextHeading: '#1C2B33',
    colorText: '#1C2B33',
    colorTextSecondary: '#5D6C7B',
    colorBorder: '#DEE3E9',
    colorBorderSecondary: '#DEE3E9',
    colorBgLayout: '#F1F4F7',
    colorBgContainer: '#FFFFFF',
    borderRadius: 8,
    fontFamily:
      '"Optimistic VF", Montserrat, Helvetica, Arial, "Noto Sans", sans-serif',
    fontSize: 16,
    /**
     * Nền tảng của mọi ô nhập/chọn. antd mặc định 32px — dưới mốc chạm 44px
     * của `.claude/rules/responsive-design.md` §9, mà landing này phần lớn khách
     * dùng điện thoại. Đặt ở token để DatePicker / Select / InputNumber /
     * Pagination cùng được nâng — trước đây chỉ riêng `Input` được khai 40px
     * nên các ô khác đứng lỉ ở 32px giữa một hàng field.
     */
    controlHeight: 44,
    controlHeightLG: 48,
  },
  components: {
    Button: {
      borderRadius: 100,
      borderRadiusLG: 100,
      borderRadiusSM: 100,
      // §9: 44px là mốc chạm tối thiểu. Trước đây 40 nên mọi nút cỡ mặc định
      // — "Xem bản chào", "Tải GCNBH", "Quay lại", footer modal — đều thiếu
      // 4px. Sửa ở đây thay vì vá từng chỗ gọi.
      controlHeight: 44,
      controlHeightLG: 48,
      paddingContentHorizontal: 22,
      fontWeight: 500,
    },
    /**
     * Bảng lịch phải tự khai lại kích thước ô ngày.
     *
     * antd suy `cellWidth` ra từ `controlHeightSM`, mà cái đó lại suy từ
     * `controlHeight` (0.75x). Nâng `controlHeight` lên 44 cho đủ mức chạm
     * ở ô nhập thì kéo theo ô ngày rộng 49.5px thay vì 36px mặc định, bảng
     * lịch phình từ ~276px lên ~370px — rộng hơn cả khung nhìn máy 360px nên
     * tràn ra ngoài. Đây là tác dụng phụ của chính việc nâng `controlHeight`,
     * không phải lỗi sẵn có.
     *
     * Chốt `cellWidth` về 36 để bảng vừa cả máy 320px, nhưng giữ `cellHeight`
     * cao hơn mặc định: hàng thưa ra cho dễ chạm, mà bề ngang không đổi.
     */
    DatePicker: {
      cellWidth: 36,
      cellHeight: 36,
    },
    Card: {
      borderRadiusLG: 20,
      paddingLG: 20,
    },
    Input: {
      borderRadius: 8,
    },
    Typography: {
      titleMarginBottom: 0,
      titleMarginTop: 0,
    },
  },
};
