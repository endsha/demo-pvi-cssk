import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRightOutlined, PlusOutlined } from '@ant-design/icons';
import {
  Alert,
  Button,
  Checkbox,
  Form,
  Input,
  Radio,
  Select,
  Typography,
  message,
} from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';

import { CustomDatePicker } from '../../components/CustomDatePicker';
import { useResponsive } from '../../hooks/useResponsive';
import {
  CCCD_12_RE,
  INVOICE_PASSPORT_RE,
  PHONE_VN_WEBVIEW_RE,
  PHONE_WEBVIEW_MAX_LENGTH,
  phoneDigitsFromEvent,
  TAX_CODE_DISPLAY_RE,
} from '../../utils/validators';
import { AddressFields } from './components/AddressFields';
import { BlockedModal } from './components/BlockedModal';
import { idNumberRules } from './components/idNumberRules';
import { birthDatePickerDefault, InsuredPersonCard } from './components/InsuredPersonCard';
import { CsskPage, CsskSection, SummaryBar, SummaryPanel, type SummaryRow } from './components/Layout';
import { ID_TYPES, INVOICE_SUBJECT_TYPES, MAX_INSURED_PERSONS, UTM_KEYS } from './config';
import { formatTermEnd, formatTermStart, formatVnd, isoDateItemProps } from './format';
import { newInsuredPerson, removeBlockedInsureds, removeInsured, syncDerivedFields } from './formSync';
import { useCsskHlbNav } from './navigation';
import {
  csskAge,
  answeredYes,
  endDateOf,
  hasNewYesAnswer,
  isBuyerUnderage,
  isQuotable,
  minStartDate,
  personAge,
  toIsoDate,
  yesAnswerKeys,
} from './rules';
import { useQuote } from './services/csskHlbHooks';
import type { QuoteInput } from './services/csskHlbService';
import { useCsskHlbStore } from './store';
import type {
  BlockedInsured,
  BuyerValue,
  InformationFormValues,
  InsuredPersonValue,
  InvoiceSubjectType,
  InvoiceValue,
  UtmValue,
} from './types';

const QUOTE_DEBOUNCE_MS = 400;

const readUtm = (search: string): UtmValue => {
  const params = new URLSearchParams(search);
  return Object.fromEntries(
    UTM_KEYS.flatMap((k) => (params.get(k) ? [[k, params.get(k)!]] : [])),
  );
};

/** Step 1 — Nhập thông tin (BRD WHL-01 §2). */
export function InformationPage() {
  const { t } = useTranslation('csskHlb');
  const nav = useCsskHlbNav();
  const { isDesktop } = useResponsive();
  const { search } = useLocation();
  const [form] = Form.useForm<InformationFormValues>();

  const draftForm = useCsskHlbStore((s) => s.form);
  const utm = useCsskHlbStore((s) => s.utm);
  const setForm = useCsskHlbStore((s) => s.setForm);
  const setUtm = useCsskHlbStore((s) => s.setUtm);
  const completeInformation = useCsskHlbStore((s) => s.completeInformation);

  const quote = useQuote();
  // Tăng lên → mọi card NĐBH mở toàn bộ khối (để thấy field lỗi).
  const [expandSignal, setExpandSignal] = useState(0);
  const expandAll = () => setExpandSignal((n) => n + 1);
  // Danh sách NĐBH bị chặn — tính lại mỗi khi câu hỏi sức khỏe đổi (PVIAD-245,
  // hiện popup ngay khi chọn "Có" thay vì đợi bấm "Tiếp tục") VÀ lúc bấm
  // "Tiếp tục" (chặn cứng trước khi qua Bước 2, phòng trường hợp khách sửa
  // NĐBH khác sau khi đã tắt popup).
  const [blocked, setBlocked] = useState<BlockedInsured[] | null>(null);
  // Đã gửi yêu cầu CSKH cho đơn này → khoá "Tiếp tục" vĩnh viễn. Đổi câu
  // trả lời sang "Không" cũng không mở lại: đã khai bị chặn thì không bán
  // trực tuyến nữa, và gửi lần hai chỉ tạo thêm một dòng trùng cho tư vấn
  // viên.
  const [leadSent, setLeadSent] = useState(false);

  // UTM từ link quảng bá HLB (BRD §2.1) — lưu kèm đơn.
  useEffect(() => {
    const fromUrl = readUtm(search);
    if (Object.keys(fromUrl).length > 0) setUtm(fromUrl);
  }, [search, setUtm]);

  // Chỉ lấy lúc mount — sau đó form tự quản state.
  const [initialValues] = useState<InformationFormValues>(() =>
    draftForm.insuredPersons.length > 0
      ? draftForm
      : {
          buyer: { idType: 'cccd' },
          startDate: toIsoDate(minStartDate()),
          insuredPersons: [newInsuredPerson(true, { idType: 'cccd' })],
          invoice: { wanted: false },
        },
  );

  const startDate = Form.useWatch('startDate', form);
  const buyer = Form.useWatch('buyer', form);
  const watchedPersons = Form.useWatch('insuredPersons', form) as InsuredPersonValue[] | undefined;
  const persons = useMemo(() => watchedPersons ?? [], [watchedPersons]);
  const invoiceWanted = Form.useWatch(['invoice', 'wanted'], form);
  const invoiceSubjectType = (Form.useWatch(['invoice', 'subjectType'], form) ?? 'individual') as InvoiceSubjectType;

  // ── Đồng bộ field suy ra (formSync) ─────────────────────────────────────
  const prevBuyerKey = useRef<string | null>(null);
  const prevPrimaryRelation = useRef<string | undefined>(undefined);
  const watchKey = JSON.stringify({ buyer, persons, startDate });
  useEffect(() => {
    const values = form.getFieldsValue(true) as InformationFormValues;
    const buyerKey = JSON.stringify(values.buyer ?? {});
    const relation = values.insuredPersons?.[0]?.relationToBuyer;
    const next = syncDerivedFields(values, {
      buyerChanged: prevBuyerKey.current !== null && prevBuyerKey.current !== buyerKey,
      primaryBecameSelf: relation === 'self' && prevPrimaryRelation.current !== 'self',
    });
    prevBuyerKey.current = buyerKey;
    prevPrimaryRelation.current = relation;
    if (next) {
      form.setFieldValue('insuredPersons', next.persons);
      // PVIAD-237 — `setFieldValue` không tự re-validate; không làm bước
      // này thì field vừa được autofill hợp lệ vẫn còn treo lỗi cũ (từ lần
      // bấm "Tiếp tục" trước đó) dù giá trị đã đúng.
      if (next.changedPaths.length > 0) {
        void form.validateFields(
          next.changedPaths.map((path) => ['insuredPersons', ...path]),
        );
      }
    }
  }, [watchKey, form]);

  // ── Chặn khi không đủ điều kiện (PVIAD-245) ─────────────────────────────
  /** Quét toàn bộ NĐBH tìm người bị chặn (trả lời "Có" ở câu hỏi sức khỏe
   *  — không tính "Đã lập gia đình"/"Đang mang thai", 2 câu này vốn đã tách
   *  khỏi `BLOCKING_QUESTIONS`/`FEMALE_BLOCKING_QUESTIONS`). */
  const findBlocked = (list: InsuredPersonValue[]): BlockedInsured[] =>
    list
      .map((person) => ({ person, yesAnswers: answeredYes(person, personAge(person, startDate)) }))
      .filter(({ yesAnswers }) => yesAnswers.length > 0);

  // PVIAD-262 — popup CHỈ hiện khi khách vừa chọn "Có" ở một câu hỏi mới
  // (so với lần quét trước), KHÔNG hiện lại khi đổi câu trả lời từ Có sang
  // Không hay khi sửa field khác (cân nặng, số điện thoại...) của một
  // người đang bị chặn. Trước đây so sánh cả tập câu trả lời "Có" — hễ tập
  // đổi, kể cả đổi do BỚT đi một câu "Có", là popup bật lại, làm gián đoạn
  // lúc khách đang trả lời các câu còn lại (xem mô tả ticket).
  const yesKeysRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    const blockedNow = findBlocked(persons);
    if (hasNewYesAnswer(persons, yesKeysRef.current, startDate) && blockedNow.length > 0) {
      setBlocked(blockedNow);
    }
    yesKeysRef.current = yesAnswerKeys(persons, startDate);
    // PVIAD-292 — `findBlocked`/`hasNewYesAnswer`/`yesAnswerKeys` nay cần
    // `startDate` để tính tuổi (Câu 10 chỉ áp dụng NĐBH nữ ≥18) — thêm vào
    // deps để hiệu lực đổi (hiếm khi xảy ra mà không kèm đổi `persons`)
    // cũng được quét lại đúng. `findBlocked` cố tình không vào deps (hàm cục
    // bộ định nghĩa lại mỗi render) — cùng quy ước sẵn có của effect này.
  }, [persons, startDate]);

  // ── Tính phí (debounce) ─────────────────────────────────────────────────
  const quoteInput = useMemo<QuoteInput | null>(() => {
    if (!startDate || persons.length === 0 || !persons.every((p) => isQuotable(p, startDate))) {
      return null;
    }
    return {
      startDate,
      insuredPersons: persons.map((p) => ({
        birthDate: p.birthDate!,
        gender: p.gender!,
        planCode: p.planCode!,
        optInBenefits: p.optIn ?? {
          outpatient: false,
          dental: false,
          maternity: false,
          deathIllness: false,
        },
        // PVIAD-224 / PVIAD-360 — BE bắt buộc mọi NĐBH có quan hệ với Bên
        // mua (`assertRelationPositions`), thiếu thì từ chối tính phí.
        relationToBuyer: p.relationToBuyer,
      })),
    };
  }, [startDate, persons]);
  // So sánh theo giá trị — `persons` đổi reference mỗi lần watch cập nhật.
  const quoteKey = quoteInput ? JSON.stringify(quoteInput) : null;
  const { mutate: requestQuote } = quote;
  useEffect(() => {
    if (!quoteKey) return;
    const id = setTimeout(
      () => requestQuote(JSON.parse(quoteKey) as QuoteInput),
      QUOTE_DEBOUNCE_MS,
    );
    return () => clearTimeout(id);
  }, [quoteKey, requestQuote]);
  // Chỉ dùng kết quả khớp đúng input hiện tại — tránh hiện phí cũ.
  const currentQuote =
    quote.data && quoteKey && JSON.stringify(quote.variables) === quoteKey ? quote.data : undefined;

  // ── Thao tác NĐBH ───────────────────────────────────────────────────────
  const setPersons = (next: InsuredPersonValue[]) => form.setFieldValue('insuredPersons', next);
  const handleRemove = (index: number) => {
    setPersons(removeInsured(form.getFieldValue('insuredPersons') ?? [], index));
    setBlocked(null);
  };
  /** Xóa MỌI NĐBH bị chặn trong một lần, để phần đơn còn lại đi tiếp được. */
  const handleRemoveBlocked = () => {
    setPersons(removeBlockedInsureds(form.getFieldValue('insuredPersons') ?? [], startDate));
    setBlocked(null);
  };

  const handleAdd = () =>
    setPersons([...(form.getFieldValue('insuredPersons') ?? []), newInsuredPerson(false)]);

  // PVIAD-254 — autofill theo Đối tượng xuất hóa đơn, từ thông tin BMBH đã
  // nhập phía trên (AC3-5). Tổ chức CHỈ autofill Email (AC5). Cá nhân/Hộ
  // chiếu autofill số định danh/hộ chiếu CHỈ KHI loại giấy tờ của BMBH khớp
  // nhánh đang chọn (AC4 nói rõ cho nhánh hộ chiếu; áp cùng logic cho nhánh
  // CCCD để tránh autofill một giá trị chắc chắn sai định dạng).
  function invoiceAutofillFor(type: InvoiceSubjectType, b: BuyerValue): Partial<InvoiceValue> {
    if (type === 'organization') return { email: b.email };
    const address = [b.address?.street, b.address?.wardName, b.address?.provinceName]
      .filter(Boolean)
      .join(', ');
    return {
      buyerName: b.fullName,
      address,
      email: b.email,
      ...(type === 'passport'
        ? b.idType === 'passport'
          ? { passportNumber: b.idNumber?.toUpperCase() }
          : {}
        : b.idType === 'cccd'
          ? { idNumber: b.idNumber }
          : {}),
    };
  }

  const INVOICE_BRANCH_FIELDS = ['buyerName', 'idNumber', 'passportNumber', 'companyName', 'taxCode'] as const;
  const INVOICE_CLEARABLE_FIELDS = [...INVOICE_BRANCH_FIELDS, 'address', 'email'] as const;

  // Mặc định thông tin hóa đơn = BMBH khi KH chọn "Có" (BRD §2.2-IV). Bật
  // lại sau khi đã tắt thì GIỮ dữ liệu khách đã nhập trước đó, chỉ điền
  // tiếp phần còn trống.
  const handleInvoiceWanted = (wanted: boolean) => {
    if (!wanted) return;
    const current = (form.getFieldValue('invoice') ?? {}) as InvoiceValue;
    const type = current.subjectType ?? 'individual';
    const b = form.getFieldValue('buyer') ?? {};
    const auto = invoiceAutofillFor(type, b);
    form.setFieldValue('invoice', {
      ...current,
      wanted: true,
      subjectType: type,
      ...Object.fromEntries(Object.entries(auto).filter(([k]) => !current[k as keyof InvoiceValue])),
    });
  };

  // Đổi Đối tượng xuất hóa đơn (AC6) — xóa sạch field của nhánh cũ rồi
  // autofill lại từ đầu theo nhánh mới, và xóa lỗi cũ còn treo trên các ô
  // (`setFields({errors: []})`, KHÔNG dùng `validateFields` — nhánh mới vừa
  // hiện ra thường còn trống, validate ngay sẽ hiện lỗi "bắt buộc" trước khi
  // khách kịp gõ, ngược AC7).
  const handleInvoiceSubjectType = (type: InvoiceSubjectType) => {
    const b = form.getFieldValue('buyer') ?? {};
    const cleared = Object.fromEntries(INVOICE_CLEARABLE_FIELDS.map((f) => [f, undefined]));
    form.setFieldValue('invoice', {
      wanted: true,
      subjectType: type,
      ...cleared,
      ...invoiceAutofillFor(type, b),
    });
    form.setFields(
      INVOICE_CLEARABLE_FIELDS.map((f) => ({ name: ['invoice', f] as const, errors: [] })),
    );
  };

  // ── Submit ──────────────────────────────────────────────────────────────
  const handleFinish = () => {
    // Trước đây `return` im lặng: khách bấm Tiếp tục mà không có gì xảy ra,
    // không biết là do chưa tính được phí hay chưa xác minh Turnstile.
    if (!currentQuote) {
      void message.warning(t('info.quoteNotReady'));
      return;
    }
    const values = form.getFieldsValue(true) as InformationFormValues;

    // Chặn lại LẦN NỮA trước khi qua Bước 2 (PVIAD-245 đã hiện popup ngay
    // lúc chọn "Có" ở effect theo dõi `persons` — nhưng khách có thể đã tắt
    // popup đó mà không xoá/để lại thông tin, nên vẫn phải kiểm tra lại ở
    // đây để đơn không được tạo cho người chưa đủ điều kiện). Dùng cùng một
    // hàm `findBlocked` để luật chặn không lệch giữa 2 chỗ gọi.
    const blockedNow = findBlocked(values.insuredPersons);
    if (blockedNow.length > 0) {
      expandAll();
      setBlocked(blockedNow);
      return;
    }
    // Đơn + giao dịch thanh toán CHỈ tạo lúc khách bấm "Xác nhận" ở Step 2
    // (ReviewPage) — không phải ở đây. Step 1 chỉ lưu nháp vào store: tạo
    // sớm ở đây từng khiến đơn + giao dịch VNPay phát sinh dù khách còn
    // CHƯA xác nhận thông tin (2026-10-02, phản ánh Xíp) — khách bỏ dở ở
    // Review cũng để lại 1 giao dịch VNPay thật trên Hub (EXPIRED, không
    // bao giờ dùng tới).
    setForm(values);
    completeInformation(currentQuote);
    nav.next();
  };

  const primaryPlan = persons[0]?.planCode;
  const primaryOptIn = persons[0]?.optIn;

  const summaryRows: SummaryRow[] = persons.map((p, i) => ({
    key: i,
    label: [
      `${i + 1}. ${p.fullName || t('info.unnamed')}`,
      p.planCode && t('info.planSummary', { plan: t(`plans.${p.planCode}`) }),
    ]
      .filter(Boolean)
      .join(' · '),
    value: formatVnd(currentQuote?.insuredPersons[i]?.totalPremium),
  }));

  // Xuất hóa đơn — section riêng ngay dưới "Người thụ hưởng" (PVIAD-254).
  // Một ô tick thay vì cặp nút Có/Không: mặc định là không xuất, nên chỉ cần
  // một hành động để nói "có".
  const invoiceFields = (
    <>
      <Form.Item name={['invoice', 'wanted']} valuePropName="checked" noStyle>
        <Checkbox
          className="ch-check"
          onChange={(e) => handleInvoiceWanted(e.target.checked)}
        >
          {t('info.invoiceWanted')}
        </Checkbox>
      </Form.Item>
      {invoiceWanted && (
        <>
          <Form.Item
            name={['invoice', 'subjectType']}
            label={t('info.invoiceSubjectType')}
            initialValue="individual"
            style={{ marginTop: 'var(--space-4)' }}
          >
            <Radio.Group
              options={INVOICE_SUBJECT_TYPES.map((v) => ({
                value: v,
                label: t(`info.invoiceSubjectTypes.${v}`),
              }))}
              onChange={(e) => handleInvoiceSubjectType(e.target.value as InvoiceSubjectType)}
            />
          </Form.Item>
          <div className="ch-fields">
            {invoiceSubjectType === 'organization' ? (
              <Form.Item
                name={['invoice', 'companyName']}
                label={t('info.companyName')}
                rules={[{ required: true, message: t('validation.invoiceRequired', { field: t('info.companyName') }) }]}
              >
                <Input size="large" maxLength={255} />
              </Form.Item>
            ) : (
              <Form.Item
                name={['invoice', 'buyerName']}
                label={t('info.invoiceBuyerName')}
                rules={[{ required: true, message: t('validation.invoiceRequired', { field: t('info.invoiceBuyerName') }) }]}
              >
                <Input size="large" maxLength={255} />
              </Form.Item>
            )}
            {invoiceSubjectType === 'organization' && (
              <Form.Item
                name={['invoice', 'taxCode']}
                label={t('info.taxCode')}
                rules={[
                  { required: true, message: t('validation.invoiceRequired', { field: t('info.taxCode') }) },
                  { pattern: TAX_CODE_DISPLAY_RE, message: t('validation.invoiceTaxCode') },
                ]}
              >
                <Input size="large" />
              </Form.Item>
            )}
            {invoiceSubjectType === 'individual' && (
              <Form.Item
                name={['invoice', 'idNumber']}
                label={t('info.invoiceIdNumber')}
                rules={[
                  { required: true, message: t('validation.invoiceRequired', { field: t('info.invoiceIdNumber') }) },
                  { pattern: CCCD_12_RE, message: t('validation.invoiceIdNumber') },
                ]}
              >
                <Input size="large" />
              </Form.Item>
            )}
            {invoiceSubjectType === 'passport' && (
              <Form.Item
                name={['invoice', 'passportNumber']}
                label={t('info.invoicePassportNumber')}
                rules={[
                  { required: true, message: t('validation.invoiceRequired', { field: t('info.invoicePassportNumber') }) },
                  { pattern: INVOICE_PASSPORT_RE, message: t('validation.invoicePassportNumber') },
                ]}
                normalize={(value?: string) => value?.toUpperCase()}
              >
                <Input size="large" />
              </Form.Item>
            )}
            <Form.Item
              name={['invoice', 'address']}
              label={t('info.invoiceAddress')}
              className="ch-span-all"
              rules={[{ required: true, message: t('validation.invoiceRequired', { field: t('info.invoiceAddress') }) }]}
            >
              <Input size="large" maxLength={500} />
            </Form.Item>
            <Form.Item
              name={['invoice', 'email']}
              label={t('info.invoiceEmail')}
              className="ch-span-all"
              rules={[
                { required: true, message: t('validation.invoiceRequired', { field: t('info.invoiceEmail') }) },
                { type: 'email', message: t('validation.email') },
              ]}
            >
              <Input size="large" inputMode="email" maxLength={255} />
            </Form.Item>
          </div>
        </>
      )}
    </>
  );

  const summaryFooter = (
    <>
      {quote.isError && (
        <Alert type="error" showIcon title={t('info.quoteError')} style={{ marginBottom: 'var(--space-3)' }} />
      )}
      <Button
        type="primary"
        size="large"
        htmlType="submit"
        // `leadSent`: đã để lại thông tin thì không bán trực tuyến nữa.
        // Khoá ở đây thay vì để khách bấm rồi bị chặn lại — và cố ý KHÔNG
        // mở lại khi khách sửa câu trả lời sang "Không".
        // CHỈ khoá ở trạng thái không thao tác gì được nữa. Thiếu phí thì
        // vẫn cho bấm: bấm mới chạy validate, mới highlight và cuộn tới ô
        // còn trống — nút chết là khách không biết mình thiếu gì.
        disabled={leadSent}
        icon={<ArrowRightOutlined />}
        iconPlacement="end"
        className="ch-cta"
      >
        {t('common.next')}
      </Button>
    </>
  );

  const summaryProps = {
    title: t('info.summaryTitle'),
    rows: summaryRows,
    totalLabel: t('info.totalPremium'),
    total: currentQuote?.totalPremium,
    footer: summaryFooter,
  };

  return (
    <Form<InformationFormValues>
      form={form}
      layout="vertical"
      // Câu hỏi sức khỏe dài dùng label ngang → cho xuống dòng thay vì cắt.
      labelWrap
      initialValues={initialValues}
      onFinish={handleFinish}
      onFinishFailed={({ errorFields }) => {
        expandAll();
        void message.warning(t('info.fixErrors'));
        // Tự cuộn thay vì dùng `scrollToFirstError` của antd: antd cuộn NGAY
        // trong lượt xử lý này, lúc đó khối chứa field lỗi có thể vẫn đang
        // `display: none` (chưa kịp bung theo `expandAll`) nên không có hộp
        // bố cục — trình duyệt không cuộn đi đâu cả. Người dùng đứng ở cuối
        // form, không thấy gì đổi, tưởng bấm nút không ăn.
        const first = errorFields[0]?.name;
        if (first) {
          requestAnimationFrame(() => form.scrollToField(first, { block: 'center' }));
        }
      }}
    >
      <CsskPage
        title={t('info.title')}
        description={t('info.subtitle')}
        aside={isDesktop ? <SummaryPanel {...summaryProps} /> : undefined}
        bottomBar={isDesktop ? undefined : <SummaryBar {...summaryProps} />}
      >
        {/* I. Bên mua bảo hiểm */}
        <CsskSection title={t('info.buyerHeading')}>
          <div className="ch-fields">
            <Form.Item
              name={['buyer', 'fullName']}
              label={t('info.fullName')}
              className="ch-span-all"
              rules={[{ required: true, message: t('validation.required') }]}
            >
              <Input
                size="large"
                maxLength={255}
                autoComplete="name"
                placeholder={t('info.fullNamePlaceholder')}
              />
            </Form.Item>
            <Form.Item
              name={['buyer', 'idType']}
              label={t('info.idType')}
              rules={[{ required: true, message: t('validation.selectRequired') }]}
            >
              <Select
                size="large"
                options={ID_TYPES.map((v) => ({ value: v, label: t(`info.idTypes.${v}`) }))}
                onChange={() => form.setFieldValue(['buyer', 'idNumber'], '')}
              />
            </Form.Item>
            <Form.Item
              name={['buyer', 'idNumber']}
              label={t('info.idNumber')}
              rules={idNumberRules(buyer?.idType, t)}
              normalize={(value?: string) => (buyer?.idType === 'passport' ? value?.toUpperCase() : value)}
            >
              <Input
                size="large"
                maxLength={12}
                inputMode={buyer?.idType === 'passport' ? 'text' : 'numeric'}
                placeholder={t('info.idNumberPlaceholder')}
              />
            </Form.Item>
            <Form.Item
              name={['buyer', 'phone']}
              label={t('info.phone')}
              rules={[
                { required: true, message: t('validation.required') },
                { pattern: PHONE_VN_WEBVIEW_RE, message: t('validation.phone') },
              ]}
              getValueFromEvent={phoneDigitsFromEvent}
            >
              <Input
                size="large"
                inputMode="tel"
                maxLength={PHONE_WEBVIEW_MAX_LENGTH}
                autoComplete="tel"
                placeholder={t('info.phonePlaceholder')}
              />
            </Form.Item>
            <Form.Item
              name={['buyer', 'birthDate']}
              label={t('info.birthDate')}
              {...isoDateItemProps}
              rules={[
                { required: true, message: t('validation.required') },
                {
                  validator: (_, value?: string) => {
                    if (!value || !startDate) return Promise.resolve();
                    if (isBuyerUnderage(value, startDate)) {
                      return Promise.reject(new Error(t('validation.buyerUnderage')));
                    }
                    return Promise.resolve();
                  },
                },
              ]}
            >
              <CustomDatePicker
                size="large"
                placeholder={t('info.datePlaceholder')}
                defaultPickerValue={birthDatePickerDefault(startDate)}
                disabledDate={(d: Dayjs) => d.isAfter(dayjs(), 'day')}
              />
            </Form.Item>
            <Form.Item
              name={['buyer', 'email']}
              label={t('info.email')}
              rules={[
                { required: true, message: t('validation.required') },
                { type: 'email', message: t('validation.email') },
              ]}
            >
              <Input
                size="large"
                inputMode="email"
                maxLength={255}
                autoComplete="email"
                placeholder={t('info.emailPlaceholder')}
              />
            </Form.Item>
          </div>
          <AddressFields name={['buyer', 'address']} absolutePath={['buyer', 'address']} />
        </CsskSection>

        {/* II. Thời hạn bảo hiểm */}
        <CsskSection title={t('info.termHeading')} description={t('info.termHint')}>
          <div className="ch-fields">
            <Form.Item
              name="startDate"
              label={t('info.startDate')}
              {...isoDateItemProps}
              rules={[{ required: true, message: t('validation.required') }]}
              // PVIAD-241 — giờ hiệu lực 00:00 là quy ước cố định (BRD
              // §2.2-II), không phải giờ khách chọn, nên hiện dưới dạng ghi
              // chú thay vì biến DatePicker thành chọn ngày-giờ.
              extra={startDate ? t('info.startDateHint', { value: formatTermStart(startDate) }) : undefined}
            >
              <CustomDatePicker
                size="large"
                placeholder={t('info.datePlaceholder')}
                allowClear={false}
                disabledDate={(d: Dayjs) => d.isBefore(minStartDate(), 'day')}
              />
            </Form.Item>
            <Form.Item label={t('info.endDate')} required>
              <Typography.Text strong>
                {startDate ? formatTermEnd(endDateOf(startDate)) : '—'}
              </Typography.Text>
            </Form.Item>
          </div>
        </CsskSection>

        {/* III. Người được bảo hiểm */}
        <Form.List name="insuredPersons">
          {(fields) =>
            fields.map((field) => {
              const person = persons[field.name] ?? {};
              return (
                <InsuredPersonCard
                  key={field.key}
                  index={field.name}
                  person={person}
                  insuredAge={
                    person.birthDate && startDate
                      ? csskAge(person.birthDate, startDate)
                      : undefined
                  }
                  startDate={startDate}
                  primaryPlan={primaryPlan}
                  primaryOptIn={primaryOptIn}
                  quote={currentQuote?.insuredPersons[field.name]}
                  expandSignal={expandSignal}
                  canRemove={fields.length > 1}
                  onRemove={() => handleRemove(field.name)}
                />
              );
            })
          }
        </Form.List>
        <div className="ch-add-person">
          <Button
            icon={<PlusOutlined />}
            size="large"
            block
            type="dashed"
            onClick={handleAdd}
            disabled={persons.length >= MAX_INSURED_PERSONS}
            className="ch-cta"
          >
            {t('info.addInsured')}
          </Button>
          <p className="ch-section__desc ch-add-person__hint">
            {t('info.maxInsured', { max: MAX_INSURED_PERSONS })}
          </p>
        </div>

        {/* IV. Thông tin xuất hóa đơn — PVIAD-254: section riêng ngay dưới
            "Người thụ hưởng" (danh sách NĐBH ở trên, mỗi NĐBH có khối người
            thụ hưởng riêng), không còn nằm trong card Tổng phí. */}
        <CsskSection title={t('info.invoiceHeading')}>{invoiceFields}</CsskSection>
      </CsskPage>

      {blocked && (
        <BlockedModal
          blocked={blocked}
          buyer={form.getFieldValue('buyer') ?? {}}
          utm={utm}
          // Xóa hết người bị chặn chỉ có nghĩa khi còn ai đó để mua tiếp.
          canRemove={persons.length > blocked.length}
          onRemove={handleRemoveBlocked}
          onClose={() => setBlocked(null)}
          onSubmitted={() => setLeadSent(true)}
        />
      )}
    </Form>
  );
}
