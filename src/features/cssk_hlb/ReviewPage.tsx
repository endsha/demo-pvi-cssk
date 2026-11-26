import { useRef, useState } from 'react';
import { ArrowRightOutlined, FilePdfOutlined } from '@ant-design/icons';
import { Button, Checkbox, Form, Table, message } from 'antd';
import { useTranslation } from 'react-i18next';

import { TurnstileWidget, type TurnstileWidgetHandle } from '../../components/TurnstileWidget';
import { useResponsive } from '../../hooks/useResponsive';
import { isAdminApiError } from '../../utils/http';
import { OPTIONAL_BENEFITS, RULES_DOC_URL } from './config';
import { CsskPage, CsskSection, SummaryBar, SummaryPanel, type SummaryRow } from './components/Layout';
import { ERROR_CODES } from './errors';
import { formatDate, formatTermEnd, formatTermStart, formatVnd } from './format';
import { toOrderInsured } from './formSync';
import { useCsskHlbNav } from './navigation';
import { csskAge, endDateOf, waitingPeriodsFor } from './rules';
import { useFetchProposal, useSaveOrder } from './services/csskHlbHooks';
import type { SaveOrderInput } from './services/csskHlbService';
import { useCsskHlbStore } from './store';
import type { InsuredPersonValue } from './types';

interface CommitValues {
  declare: boolean;
  terms: boolean;
  invoice?: boolean;
}

const mustTick = (msg: string) => ({
  validator: (_: unknown, v: boolean) => (v ? Promise.resolve() : Promise.reject(new Error(msg))),
});

/** Cặp nhãn/giá trị dạng `<dl>` — 2 cột desktop, xếp dọc mobile (CSS). */
function KeyValues({ items }: { items: { key: string; label: string; value: React.ReactNode }[] }) {
  return (
    <dl className="ch-kv">
      {items.map((i) => (
        <div key={i.key} style={{ display: 'contents' }}>
          <dt>{i.label}</dt>
          <dd>{i.value || '—'}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Step 2 — Xác nhận (BRD WHL-01 §4). */
export function ReviewPage() {
  const { t } = useTranslation('csskHlb');
  const nav = useCsskHlbNav();
  const { isDesktop, isMobile } = useResponsive();
  const [form] = Form.useForm<CommitValues>();
  const draft = useCsskHlbStore((s) => s.form);
  const utm = useCsskHlbStore((s) => s.utm);
  const quote = useCsskHlbStore((s) => s.quote);
  const confirmReview = useCsskHlbStore((s) => s.confirmReview);
  const restart = useCsskHlbStore((s) => s.restart);
  const fetchProposal = useFetchProposal();
  const saveOrder = useSaveOrder();
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const turnstileRef = useRef<TurnstileWidgetHandle>(null);

  const startDate = draft.startDate!;
  const endDate = endDateOf(startDate);
  const commitDeclare = Form.useWatch('declare', form);
  const commitTerms = Form.useWatch('terms', form);
  const invoiceWanted = !!draft.invoice?.wanted;
  const canConfirm = commitDeclare && commitTerms;
  // PVIAD-358 — chỉ các dòng thời gian chờ áp dụng cho NĐBH trong đơn.
  const waitingPeriods = waitingPeriodsFor(draft.insuredPersons, startDate);

  /**
   * "Quay lại chỉnh sửa" — đơn CHƯA tồn tại ở bước này (chỉ tạo lúc bấm
   * "Xác nhận", xem `handleConfirm`), nên không còn gì để dọn ở BE.
   * `restart()` vẫn gọi để xoá `quote`/cờ tiến trình (GIỮ nguyên `form` đã
   * nhập) — khách sửa xong quay lại Review sẽ thấy phí tính lại mới nhất.
   */
  const handleBackToEdit = () => {
    restart();
    nav.prev();
  };

  /**
   * Lưới an toàn lỗi từ server lúc tạo đơn — ReviewPage không có field để
   * highlight (đó là của `InformationPage`), nên chỉ toast rồi đưa khách về
   * Step 1 sửa lại (dữ liệu đã nhập vẫn còn nguyên trong store).
   */
  const handleSaveError = (err: Error) => {
    if (isAdminApiError(err, ERROR_CODES.healthDeclarationBlocked)) {
      void message.error(t('review.saveBlocked'));
      nav.goTo('information');
      return;
    }
    if (isAdminApiError(err)) {
      const detail = err.details.map((d) => d.message).join(' ') || err.message;
      void message.error(detail || t('common.genericError'));
      nav.goTo('information');
      return;
    }
    void message.error(err.message || t('common.genericError'));
  };

  /** Payload dựng từ store — dùng chung cho "Xác nhận" và "Xem bản nháp". */
  const buildOrderInput = (): SaveOrderInput => {
    const { wanted: wantsInvoice, ...invoice } = draft.invoice ?? {};
    return {
      startDate: draft.startDate!,
      buyer: draft.buyer,
      insuredPersons: draft.insuredPersons.map(toOrderInsured),
      invoice: wantsInvoice ? invoice : null,
      utm,
    };
  };

  const handleConfirm = () => {
    if (!turnstileToken) {
      void message.warning(t('info.turnstileRequired'));
      return;
    }
    saveOrder.mutate(
      {
        input: buildOrderInput(),
        turnstileToken,
      },
      {
        onSuccess: (order) => {
          confirmReview(order);
          // Bản này chỉ có Bước 1–2 — không còn bước Thanh toán để sang.
          void message.success(t('review.orderCreated', { orderCode: order.orderCode }));
        },
        onError: handleSaveError,
        onSettled: () => {
          setTurnstileToken(null);
          turnstileRef.current?.reset();
        },
      },
    );
  };

  const openProposal = (index: number) =>
    fetchProposal.mutate(
      { index, input: buildOrderInput() },
      {
        onSuccess: (blob) => {
          if (!blob) {
            void message.info(t('review.proposalUnavailable'));
            return;
          }
          window.open(URL.createObjectURL(blob), '_blank', 'noopener');
        },
        // PVIAD-238 — trước đây luôn hiện đúng 1 câu chung chung bất kể lỗi
        // thật là gì (400/404/500 đều giống nhau), không tra được nguyên
        // nhân. Hiện message/detail thật từ BE khi có — KHÔNG điều hướng về
        // Step 1 như `handleSaveError`: đây chỉ là xem bản nháp, khách vẫn
        // đang ở Step 2, lỗi không có nghĩa là dữ liệu sai cần sửa lại.
        onError: (err) => {
          if (isAdminApiError(err)) {
            const detail = err.details.map((d) => d.message).join(' ') || err.message;
            void message.error(detail || t('common.genericError'));
            return;
          }
          void message.error(err.message || t('common.genericError'));
        },
      },
    );

  const optionalLabel = (p: InsuredPersonValue) => {
    const chosen = OPTIONAL_BENEFITS.filter((b) => p.optIn?.[b]).map((b) => t(`benefits.${b}`));
    return chosen.length ? chosen.join(', ') : t('review.noOptional');
  };

  const buyer = draft.buyer;
  const address = (a?: InsuredPersonValue['address']) =>
    [a?.street, a?.wardName, a?.provinceName].filter(Boolean).join(', ');

  const summaryRows: SummaryRow[] = draft.insuredPersons.map((p, i) => ({
    key: i,
    label: [
      `${i + 1}. ${p.fullName ?? ''}`,
      p.planCode && t('info.planSummary', { plan: t(`plans.${p.planCode}`) }),
    ]
      .filter(Boolean)
      .join(' · '),
    value: formatVnd(quote?.insuredPersons[i]?.totalPremium),
  }));

  const commitments = (
    <>
      <Form.Item name="declare" valuePropName="checked" rules={[mustTick(t('validation.required'))]}>
        <Checkbox className="ch-check">{t('review.commitDeclare')}</Checkbox>
      </Form.Item>
      <Form.Item name="terms" valuePropName="checked" rules={[mustTick(t('validation.required'))]}>
        {/* PVIAD-290 — tên Quy tắc là link mở PDF (thẻ <a> trong <label>
            không làm tick checkbox). TODO(BA): link Chính sách bảo vệ
            DLCN — chưa có tài liệu. */}
        <Checkbox className="ch-check">
          {t('review.commitTermsPrefix')}
          <a href={RULES_DOC_URL} target="_blank" rel="noopener noreferrer">
            <strong>{t('review.commitTermsRules')}</strong>
          </a>
          {t('review.commitTermsAnd')}
          <strong>{t('review.commitTermsPolicy')}</strong>
          {t('review.commitTermsSuffix')}
        </Checkbox>
      </Form.Item>
    </>
  );

  // Turnstile chỉ giải 1 lần, đúng ngay trước lúc gọi API tạo đơn (token
  // hết hạn nhanh) — mirror vị trí render cũ ở `InformationPage` (desktop
  // trong panel tóm tắt, tablet/mobile cuối nội dung).
  const turnstile = (
    <div className="ch-turnstile">
      <TurnstileWidget
        ref={turnstileRef}
        onVerify={setTurnstileToken}
        onExpire={() => setTurnstileToken(null)}
      />
    </div>
  );

  const actions = (
    <>
      <Button
        type="primary"
        size="large"
        htmlType="submit"
        loading={saveOrder.isPending}
        disabled={!canConfirm}
        icon={<ArrowRightOutlined />}
        iconPlacement="end"
        className="ch-cta"
      >
        {t('review.confirm')}
      </Button>
    </>
  );

  const summaryProps = {
    title: t('info.summaryTitle'),
    rows: summaryRows,
    totalLabel: t('review.totalPremium'),
    total: quote?.totalPremium,
  };

  return (
    <Form<CommitValues> form={form} onFinish={handleConfirm}>
      <CsskPage
        title={t('review.title')}
        description={t('review.subtitle')}
        onBack={handleBackToEdit}
        backLabel={t('review.backToEdit')}
        aside={isDesktop ? <SummaryPanel {...summaryProps} footer={<>{commitments}{turnstile}{actions}</>} /> : undefined}
        bottomBar={isDesktop ? undefined : <SummaryBar {...summaryProps} footer={actions} />}
      >
        <CsskSection title={t('review.orderHeading')}>
          <KeyValues
            items={[
              { key: 'product', label: t('review.product'), value: t('review.productName') },
              {
                key: 'term',
                label: t('review.term'),
                value: t('review.termValue', {
                  // PVIAD-241 — 00:00/23:59 là giờ mặc định theo BRD §2.2-II.
                  from: formatTermStart(startDate),
                  to: formatTermEnd(endDate),
                }),
              },
            ]}
          />
        </CsskSection>

        <CsskSection title={t('review.buyerHeading')}>
          <KeyValues
            items={[
              { key: 'name', label: t('info.fullName'), value: buyer.fullName },
              {
                key: 'id',
                label: t('info.idNumber'),
                value: t('review.idLabel', {
                  type: t(`info.idTypes.${buyer.idType ?? 'cccd'}`),
                  number: buyer.idNumber,
                }),
              },
              { key: 'phone', label: t('info.phone'), value: buyer.phone },
              { key: 'email', label: t('info.email'), value: buyer.email },
              { key: 'address', label: t('info.fullAddress'), value: address(buyer.address) },
            ]}
          />
        </CsskSection>

        <CsskSection title={t('review.insuredHeading')}>
          {draft.insuredPersons.map((p, index) => (
            <div key={index} className="ch-list-card">
              {/* Tên đứng một mình trên hàng của nó, GYCBH xuống dưới.
                  Trước đây hai thứ chung một hàng: nút chiếm ~150px nên họ tên
                  người Việt (4 chữ trở lên) luôn bị bẻ hai hàng trên điện
                  thoại. BRD §4.1 mục III khai GYCBH là LINK chứ không phải
                  nút, nên đổi sang `type="link"` vừa đúng mẫu vừa gọn. */}
              <div style={{ marginBottom: 'var(--space-3)', minWidth: 0 }}>
                <h3 className="ch-block__title" style={{ margin: 0 }}>
                  {`${index + 1}. ${p.fullName ?? ''}`}
                </h3>
                <p className="ch-person-summary">
                  {[
                    p.planCode && t(`plans.${p.planCode}`),
                    formatVnd(quote?.insuredPersons[index]?.totalPremium),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
                <Button
                  type="link"
                  size="small"
                  className="ch-proposal-link"
                  icon={<FilePdfOutlined />}
                  loading={fetchProposal.isPending && fetchProposal.variables?.index === index}
                  onClick={() => openProposal(index)}
                >
                  {t('review.proposalView')}
                </Button>
              </div>
              <KeyValues
                items={[
                  {
                    key: 'id',
                    label: t('review.columns.id'),
                    value: t('review.idLabel', {
                      type: t(`info.idTypes.${p.idType ?? 'cccd'}`),
                      number: p.idNumber,
                    }),
                  },
                  {
                    key: 'dob',
                    label: t('review.columns.birthDate'),
                    value: `${formatDate(p.birthDate)} · ${t('info.ageValue', {
                      age: p.birthDate ? csskAge(p.birthDate, startDate) : '—',
                    })}`,
                  },
                  { key: 'gender', label: t('review.columns.gender'), value: p.gender && t(`info.genders.${p.gender}`) },
                  {
                    key: 'relation',
                    label: t('review.columns.relation'),
                    // PVIAD-286 / PVIAD-360 — mọi NĐBH hiện quan hệ với Bên
                    // mua bảo hiểm đã chọn ở bước 1.
                    value: p.relationToBuyer && t(`info.relationToBuyerOptions.${p.relationToBuyer}`),
                  },
                  { key: 'optional', label: t('review.columns.optional'), value: optionalLabel(p) },
                  {
                    key: 'beneficiary',
                    label: t('review.columns.beneficiary'),
                    // PVIAD-291 — không bắt buộc khai Người thụ hưởng; KH để
                    // trống toàn bộ nhóm thì bỏ dòng (hiện "—"), không ghép
                    // dấu "–" rỗng.
                    value: p.beneficiary?.fullName
                      ? t('review.beneficiaryValue', {
                          name: p.beneficiary?.fullName,
                          birthDate: formatDate(p.beneficiary?.birthDate),
                          id: p.beneficiary?.idNumber,
                          relation: p.beneficiary?.relationship
                            ? t(`info.beneficiaryRelationOptions.${p.beneficiary.relationship}`)
                            : '',
                        })
                      : '',
                  },
                ]}
              />
            </div>
          ))}
        </CsskSection>

        {invoiceWanted && (
          <CsskSection title={t('review.invoiceHeading')} description={t('review.invoiceGtgtNote')}>
            {/* PVIAD-254 (AC9) — hiển thị đúng nhóm field của Đối tượng xuất
                hóa đơn đã chọn, dạng readonly. */}
            <KeyValues
              items={[
                {
                  key: 'subjectType',
                  label: t('info.invoiceSubjectType'),
                  value: t(`info.invoiceSubjectTypes.${draft.invoice.subjectType ?? 'individual'}`),
                },
                ...(draft.invoice.subjectType === 'organization'
                  ? [
                      { key: 'name', label: t('info.companyName'), value: draft.invoice.companyName },
                      { key: 'tax', label: t('info.taxCode'), value: draft.invoice.taxCode },
                    ]
                  : [
                      { key: 'name', label: t('info.invoiceBuyerName'), value: draft.invoice.buyerName },
                      draft.invoice.subjectType === 'passport'
                        ? { key: 'id', label: t('info.invoicePassportNumber'), value: draft.invoice.passportNumber }
                        : { key: 'id', label: t('info.invoiceIdNumber'), value: draft.invoice.idNumber },
                    ]),
                { key: 'address', label: t('info.invoiceAddress'), value: draft.invoice.address },
                { key: 'email', label: t('info.invoiceEmail'), value: draft.invoice.email },
              ]}
            />
          </CsskSection>
        )}

        <CsskSection title={t('review.notesHeading')}>
          <h3 className="ch-block__title">{t('review.waitingHeading')}</h3>
          {/* §6: bảng chỉ để đọc thì mobile đổi sang danh sách xếp dọc. Cột
              "Trường hợp" có dòng rất dài ("NĐBH từ 15 ngày tuổi đến 6 tuổi
              điều trị viêm phế quản…") — ở 360px còn ~200px, ô cao 5–6 dòng và
              cả bảng đọc như một khối chữ. */}
          {isMobile ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {waitingPeriods.map((w) => (
                <div
                  key={w.key}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 4,
                    paddingBottom: 12,
                    borderBottom: '1px solid var(--ch-border, #DEE3E9)',
                  }}
                >
                  <span>{t(`review.waiting.${w.key}`)}</span>
                  <strong>
                    {w.days === null
                      ? t('review.waitingNone')
                      : t('review.waitingValue', { days: w.days })}
                  </strong>
                </div>
              ))}
            </div>
          ) : (
            <Table
              size="middle"
              pagination={false}
              dataSource={waitingPeriods.map((w) => ({
                ...w,
                label: t(`review.waiting.${w.key}`),
              }))}
              rowKey="key"
              columns={[
                { title: t('review.waitingCase'), dataIndex: 'label' },
                {
                  title: t('review.waitingDays'),
                  dataIndex: 'days',
                  align: 'right',
                  render: (days: number | null) =>
                    days === null ? t('review.waitingNone') : t('review.waitingValue', { days }),
                },
              ]}
            />
          )}
          <h3 className="ch-block__title" style={{ marginTop: 'var(--space-5)' }}>
            {t('review.geoHeading')}
          </h3>
          <p style={{ margin: 0 }}>{t('review.geoValue')}</p>
        </CsskSection>

        {/* Tablet/mobile: cam kết nằm trong luồng nội dung, thanh dưới chỉ có CTA. */}
        {!isDesktop && (
          <CsskSection title={t('review.commitHeading')}>
            {commitments}
            {turnstile}
          </CsskSection>
        )}
      </CsskPage>
    </Form>
  );
}
