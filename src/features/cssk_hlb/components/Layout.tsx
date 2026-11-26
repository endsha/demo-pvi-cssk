import { useState, type ReactNode } from 'react';
import { ArrowLeftOutlined, UpOutlined } from '@ant-design/icons';
import { Button, Drawer } from 'antd';
import { useTranslation } from 'react-i18next';

import { formatVnd } from '../format';

/**
 * Khung layout dùng chung 4 màn WHL-01 (class trong `csskHlb.css`):
 *   - Desktop ≥ 992: 2 cột — nội dung trái, panel tóm tắt sticky phải.
 *   - Tablet/mobile: 1 cột, panel tóm tắt → thanh cố định dưới đáy.
 *   - Mobile < 768: tràn viền (section không bo góc, không lề).
 */

interface PageProps {
  title: string;
  description?: string;
  /**
   * Lùi một bước. Có truyền thì nút hiện ở GÓC TRÁI TRÊN, ngay trên tiêu đề —
   * chỗ mọi người quen tìm đường lui, và không lẫn vào nhóm nút hành động.
   *
   * Trước đây màn Xác nhận để nó nằm ngay dưới nút thanh toán trong panel tóm
   * tắt: hai nút ngược hướng dính nhau, mà trên mobile panel đó là thanh cố
   * định dưới đáy nên nút lùi chen cạnh nút thanh toán, rất dễ bấm nhầm.
   */
  onBack?: () => void;
  backLabel?: string;
  /** Panel tóm tắt (desktop) — cùng nội dung với `bottomBar` (tablet/mobile). */
  aside?: ReactNode;
  bottomBar?: ReactNode;
  children: ReactNode;
}

export function CsskPage({
  title,
  description,
  onBack,
  backLabel,
  aside,
  bottomBar,
  children,
}: PageProps) {
  return (
    <div className="ch-root">
      <div className="ch-page-head">
        {onBack && (
          <Button
            type="text"
            icon={<ArrowLeftOutlined />}
            onClick={onBack}
            className="ch-page-back"
          >
            {backLabel}
          </Button>
        )}
        <h1 className="ch-page-title">{title}</h1>
        {description && <p className="ch-page-desc">{description}</p>}
      </div>
      {/* PVIAD-263 — không có `aside` (ResultPage, màn chờ chuyển cổng thanh
          toán của PaymentPage) thì bỏ cột dành cho nó, không thì `.ch-main`
          chỉ chiếm cột trái của lưới 2 cột, lệch trái so với `.ch-page-head`
          (tiêu đề + thanh tiến trình) phía trên vốn chiếm trọn chiều ngang. */}
      <div className={aside ? 'ch-layout' : 'ch-layout ch-layout--single'}>
        <div className="ch-main">{children}</div>
        {aside && <aside className="ch-aside">{aside}</aside>}
      </div>
      {bottomBar && <div className="ch-bottombar">{bottomBar}</div>}
    </div>
  );
}

interface SectionProps {
  title: ReactNode;
  description?: string;
  /** Góc phải header (nút thao tác, bộ đếm…). */
  extra?: ReactNode;
  children?: ReactNode;
  id?: string;
}

export function CsskSection({ title, description, extra, children, id }: SectionProps) {
  return (
    <section className="ch-section" id={id}>
      <div className="ch-section__head">
        <div>
          <h2 className="ch-section__title">{title}</h2>
          {description && <p className="ch-section__desc">{description}</p>}
        </div>
        {extra}
      </div>
      {children}
    </section>
  );
}

export interface SummaryRow {
  key: string | number;
  label: ReactNode;
  value: ReactNode;
}

interface SummaryProps {
  title: string;
  rows: SummaryRow[];
  totalLabel: string;
  total: number | undefined;
  /** Nút CTA + nội dung phụ (Turnstile, cam kết…) dưới tổng phí. */
  footer: ReactNode;
}

/** Panel tóm tắt phí — desktop, nằm trong `aside`. */
export function SummaryPanel({ title, rows, totalLabel, total, footer }: SummaryProps) {
  return (
    <div className="ch-summary">
      <h2 className="ch-section__title">{title}</h2>
      <div style={{ marginTop: 'var(--space-2)' }}>
        {rows.map((r) => (
          <div key={r.key} className="ch-summary__row">
            <span className="ch-summary__label">{r.label}</span>
            <span className="ch-summary__value">{r.value}</span>
          </div>
        ))}
      </div>
      <div className="ch-summary__total">
        <span>{totalLabel}</span>
        <span className="ch-total-amount">{formatVnd(total)}</span>
      </div>
      {footer}
    </div>
  );
}

/**
 * Thanh dưới cùng (tablet/mobile): tổng phí + CTA. Bấm "Chi tiết" mở drawer
 * liệt kê phí từng dòng.
 */
export function SummaryBar({ title, rows, totalLabel, total, footer }: SummaryProps) {
  const { t } = useTranslation('csskHlb');
  const [open, setOpen] = useState(false);
  return (
    <>
      <div className="ch-bottombar__row">
        <div>
          <div className="ch-summary__label">{totalLabel}</div>
          <div className="ch-bottombar__total">{formatVnd(total)}</div>
        </div>
        {rows.length > 0 && (
          <Button
            type="text"
            icon={<UpOutlined />}
            iconPlacement="end"
            onClick={() => setOpen(true)}
            className="ch-icon-btn"
          >
            {t('layout.details')}
          </Button>
        )}
      </div>
      {footer}
      <Drawer
        placement="bottom"
        open={open}
        onClose={() => setOpen(false)}
        title={title}
        size="auto"
        closable={{ 'aria-label': t('layout.close') }}
      >
        {rows.map((r) => (
          <div key={r.key} className="ch-summary__row">
            <span className="ch-summary__label">{r.label}</span>
            <span className="ch-summary__value">{r.value}</span>
          </div>
        ))}
        <div className="ch-summary__total">
          <span>{totalLabel}</span>
          <span className="ch-total-amount">{formatVnd(total)}</span>
        </div>
      </Drawer>
    </>
  );
}
