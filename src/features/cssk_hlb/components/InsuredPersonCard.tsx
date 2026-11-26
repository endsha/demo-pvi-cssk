import { useEffect, useRef, useState, type ReactNode } from 'react';
import { DeleteOutlined, DownOutlined, UpOutlined } from '@ant-design/icons';
import { Alert, Button, Checkbox, Flex, Form, Input, Radio, Select } from 'antd';
import { CustomDatePicker } from '../../../components/CustomDatePicker';
import dayjs, { type Dayjs } from 'dayjs';
import { useTranslation } from 'react-i18next';

import {
  ALPHANUMERIC_RE,
  PHONE_VN_WEBVIEW_RE,
  PHONE_WEBVIEW_MAX_LENGTH,
  phoneDigitsFromEvent,
} from '../../../utils/validators';
import {
  ADULT_AGE,
  BENEFICIARY_RELATION,
  ID_TYPES,
  RELATION_TO_BUYER,
  RELATION_TO_BUYER_SECONDARY,
  type PlanCode,
} from '../config';
import { formatVnd, isoDateItemProps } from '../format';
import {
  ageError,
  answeredYes,
  blockingQuestionsFor,
  isDuplicateIdNumber,
  isHealthComplete,
  isPersonalComplete,
  structureError,
} from '../rules';
import { clearSelfAutofill } from '../formSync';
import {
  filterNationalityOption,
  useNationalityOptions,
} from '../../../hooks/useNationalities';
import { useWebviewPartnerCode } from '../navigation';
import type { QuotePerson } from '../services/csskHlbService';
import type { InsuredPersonValue, IsoDate, OptInValue } from '../types';
import { AddressFields } from './AddressFields';
import { HealthQuestionnaire } from './HealthQuestionnaire';
import { PlanBenefits } from './PlanBenefits';
import { idNumberRules } from './idNumberRules';

/**
 * Trang lịch mở sẵn ở mốc 18 tuổi thay vì tháng hiện tại: NĐBH số 1 phải từ 18
 * tuổi và không ai sinh trong năm nay mà mua được bảo hiểm này, nên mở ở 2026
 * bắt người dùng bấm lùi hàng chục lần. Chỉ là trang mở đầu — vẫn chọn được
 * mọi ngày, rule tuổi do validate lo.
 */
export function birthDatePickerDefault(startDate?: IsoDate) {
  return (startDate ? dayjs(startDate) : dayjs()).subtract(ADULT_AGE, 'year');
}

interface Props {
  index: number;
  person: InsuredPersonValue;
  insuredAge: number | undefined;
  startDate: IsoDate | undefined;
  primaryPlan: PlanCode | undefined;
  primaryOptIn: OptInValue | undefined;
  quote: QuotePerson | undefined;
  /** Tăng lên → mở toàn bộ khối (bấm Tiếp tục bị lỗi / lỗi từ BE). */
  expandSignal: number;
  canRemove: boolean;
  onRemove: () => void;
}

/**
 * Một NĐBH (BRD §2.2-III, a–d) = 1 section. Thu gọn → ẩn bằng CSS để field
 * vẫn mount và được validate khi bấm Tiếp tục.
 */
export function InsuredPersonCard({
  index,
  person,
  insuredAge,
  startDate,
  primaryPlan,
  primaryOptIn,
  quote,
  expandSignal,
  canRemove,
  onRemove,
}: Props) {
  const { t } = useTranslation('csskHlb');
  const form = Form.useFormInstance();
  const isPrimary = index === 0;
  const isAdult = insuredAge === undefined || insuredAge >= ADULT_AGE;
  const persons = (): InsuredPersonValue[] => form.getFieldValue('insuredPersons') ?? [];

  // PVIAD-243 — danh mục Quốc tịch dùng chung với Admin Portal (BE `Meta`
  // type `QUOC_TICH`) thay cho danh sách tĩnh rút gọn trước đây. PVIAD-315 —
  // nhãn theo ngôn ngữ đang chọn, dùng chung hook với SKTT.
  const nationalities = useNationalityOptions(useWebviewPartnerCode());

  const questions = blockingQuestionsFor(person.gender, insuredAge);
  const answered = questions.filter((q) => person.questionnaire?.answers?.[q]).length;
  const allAnswered = answered === questions.length;
  // PVIAD-262 — cảnh báo cố định thay cho việc dựa vào popup bật lại mỗi
  // lần đổi câu trả lời: popup giờ chỉ hiện khi CHỌN "Có" (xem
  // `InformationPage`), nên cần chỗ báo liên tục trong lúc còn bị chặn.
  const blockingYes = answeredYes(person, insuredAge);

  // Collapse trong card: a (gắn header card) mặc định mở, b + c mặc định đóng.
  // Điền đủ a → tự mở b; điền đủ b → tự mở c. Khối trước giữ nguyên trạng thái.
  const [open, setOpen] = useState({ personal: true, health: false, plan: false });
  const personalDone = isPersonalComplete(person, startDate);
  const healthDone = isHealthComplete(person, insuredAge);
  const prevDone = useRef({ personal: false, health: false });
  useEffect(() => {
    if (personalDone && !prevDone.current.personal) setOpen((o) => ({ ...o, health: true }));
    if (healthDone && !prevDone.current.health) setOpen((o) => ({ ...o, plan: true }));
    prevDone.current = { personal: personalDone, health: healthDone };
  }, [personalDone, healthDone]);
  useEffect(() => {
    if (expandSignal > 0) setOpen({ personal: true, health: true, plan: true });
  }, [expandSignal]);
  const toggle = (key: keyof typeof open) => setOpen((o) => ({ ...o, [key]: !o[key] }));

  const summary = t('info.insuredSummary', {
    name: person.fullName || t('info.unnamed'),
    plan: person.planCode ? t(`plans.${person.planCode}`) : t('info.noPlan'),
    premium: formatVnd(quote?.totalPremium),
  });

  return (
    <section className="ch-section">
      <div className="ch-section__head" style={open.personal ? undefined : { marginBottom: 0 }}>
        <Flex className="ch-person-head" gap="var(--space-3)" align="flex-start" style={{ minWidth: 0 }}>
          <span className="ch-person-index" aria-hidden="true">
            {index + 1}
          </span>
          <div style={{ minWidth: 0 }}>
            <h2 className="ch-section__title ch-person-title">
              {t('info.insuredHeading', { index: index + 1 })}
            </h2>
            <p className="ch-person-summary">{summary}</p>
          </div>
        </Flex>
        <Flex className="ch-person-actions" gap="var(--space-2)">
          {canRemove && (
            <Button
              type="text"
              danger
              icon={<DeleteOutlined />}
              aria-label={t('info.removeInsured')}
              onClick={onRemove}
              className="ch-icon-btn"
            />
          )}
          <Button
            type="text"
            icon={open.personal ? <UpOutlined /> : <DownOutlined />}
            aria-label={open.personal ? t('info.collapse') : t('info.expand')}
            aria-expanded={open.personal}
            onClick={() => toggle('personal')}
            className="ch-icon-btn"
          />
        </Flex>
      </div>

      {/* a. Thông tin NĐBH — thu gọn/mở bằng header card. Ẩn bằng CSS để field
          vẫn mount và được validate khi bấm Tiếp tục. */}
      <div className="ch-block" style={{ display: open.personal ? 'block' : 'none' }}>
        <h3 className="ch-block__title">{t('info.personalHeading')}</h3>
        <div className="ch-fields">
          {/* PVIAD-360 — mọi NĐBH khai quan hệ với Bên mua bảo hiểm (trước
              đây NĐBH từ số 2 khai quan hệ với NĐBH số 1). "Bản thân" chỉ có
              ở NĐBH số 1. */}
          <Form.Item
              name={[index, 'relationToBuyer']}
              label={t('info.relationToBuyer')}
              // PVIAD-308 — validator đọc `birthDate` của chính NĐBH này qua
              // `persons()` nhưng thiếu khai báo phụ thuộc này nên antd không
              // tự validate lại khi chỉ sửa Ngày sinh (không đụng tới chính ô
              // Mối quan hệ): lỗi "chưa đủ 18 tuổi nhưng không phải Con cái"
              // không hiện ra kịp lúc, và cũng không tự biến mất khi sửa lại
              // ngày sinh đủ 18 tuổi. Mirror cách PVIAD-304 đã dùng — NHƯNG
              // field này nằm trong `Form.List name="insuredPersons"`, nên
              // `dependencies` phải ghi path TUYỆT ĐỐI từ gốc form
              // (`['insuredPersons', index, 'birthDate']`), khác với `name`
              // của chính Form.Item này (`[index, 'relationToBuyer']`) vốn
              // được antd tự suy ra tương đối theo Form.List bao ngoài —
              // dùng path tương đối ở `dependencies` khiến antd âm thầm
              // không khớp được field, validate lại không chạy mà không báo
              // lỗi gì (xác nhận bằng test thủ công trên browser).
              dependencies={[['insuredPersons', index, 'birthDate']]}
              rules={[
                { required: true, message: t('validation.selectRequired') },
                {
                  validator: () =>
                    structureError(persons(), index, startDate) === 'minorNotChild'
                      ? Promise.reject(new Error(t('validation.minorNotChild')))
                      : Promise.resolve(),
                },
              ]}
            >
              <Select
                size="large"
                options={(isPrimary ? RELATION_TO_BUYER : RELATION_TO_BUYER_SECONDARY).map((r) => ({
                  value: r,
                  label: t(`info.relationToBuyerOptions.${r}`),
                }))}
                // PVIAD-341 — NĐBH số 1 rời "Bản thân" thì xóa thông tin đã
                // autofill từ BMBH để khách nhập người khác. `person` là ảnh
                // chụp lúc render, tức quan hệ TRƯỚC khi đổi.
                onChange={(value) => {
                  if (isPrimary && person.relationToBuyer === 'self' && value !== 'self') {
                    form.setFieldValue(['insuredPersons', index], clearSelfAutofill(persons()[index]));
                  }
                }}
              />
            </Form.Item>
          <Form.Item
            name={[index, 'fullName']}
            label={t('info.fullName')}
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
            name={[index, 'idType']}
            label={t('info.idType')}
            rules={[{ required: true, message: t('validation.selectRequired') }]}
          >
            <Select
              size="large"
              options={ID_TYPES.map((v) => ({ value: v, label: t(`info.idTypes.${v}`) }))}
              onChange={() => form.setFieldValue(['insuredPersons', index, 'idNumber'], '')}
            />
          </Form.Item>
          <Form.Item
            name={[index, 'idNumber']}
            label={t('info.idNumber')}
            rules={[
              ...idNumberRules(person.idType, t),
              {
                validator: () =>
                  isDuplicateIdNumber(persons(), index)
                    ? Promise.reject(new Error(t('validation.idDuplicate')))
                    : Promise.resolve(),
              },
            ]}
            normalize={(value?: string) => (person.idType === 'passport' ? value?.toUpperCase() : value)}
          >
            <Input
              size="large"
              maxLength={12}
              inputMode={person.idType === 'passport' ? 'text' : 'numeric'}
              placeholder={t('info.idNumberPlaceholder')}
            />
          </Form.Item>
          <Form.Item
            name={[index, 'birthDate']}
            label={t('info.birthDate')}
            {...isoDateItemProps}
            rules={[
              { required: true, message: t('validation.required') },
              {
                validator: (_, value?: IsoDate) => {
                  if (!value || !startDate) return Promise.resolve();
                  // NĐBH số 1 phải ≥ 18 tuổi (BRD §1.1) nên ngưỡng 15 ngày tuổi
                  // không nói lên gì với người này — báo đúng rule 18 tuổi trước.
                  if (structureError(persons(), index, startDate) === 'primaryUnderage') {
                    return Promise.reject(new Error(t('validation.primaryUnderage')));
                  }
                  const age = ageError(value, startDate);
                  if (age === 'tooYoung') return Promise.reject(new Error(t('validation.ageTooYoung')));
                  if (age === 'tooOld') return Promise.reject(new Error(t('validation.ageTooOld')));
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
          {/* PVIAD-246 — tự tính theo Ngày sinh + Ngày bắt đầu (`csskAge`,
              giống cách tính ở Bước 2 Xác nhận), không phải field form thật nên
              không có `name` — lỗi tuổi không hợp lệ đã báo dưới Ngày sinh ở trên. */}
          <Form.Item label={t('info.age')}>
            <Input size="large" disabled value={insuredAge ?? ''} />
          </Form.Item>
          <Form.Item
            name={[index, 'gender']}
            label={t('info.gender')}
            rules={[{ required: true, message: t('validation.selectRequired') }]}
          >
            <Radio.Group
              optionType="button"
              buttonStyle="solid"
              size="large"
              block
              options={[
                { value: 'male', label: t('info.genders.male') },
                { value: 'female', label: t('info.genders.female') },
              ]}
            />
          </Form.Item>
          <Form.Item
            name={[index, 'nationality']}
            label={t('info.nationality')}
            rules={[{ required: true, message: t('validation.selectRequired') }]}
          >
            <Select
              size="large"
              showSearch
              optionFilterProp="label"
              loading={nationalities.isPending}
              options={nationalities.options}
              filterOption={filterNationalityOption}
            />
          </Form.Item>
          <Form.Item
            name={[index, 'occupation']}
            label={t('info.occupation')}
            rules={[{ required: isAdult, message: t('validation.required') }]}
          >
            <Input size="large" maxLength={255} placeholder={t('info.occupationPlaceholder')} />
          </Form.Item>
          <Form.Item name={[index, 'workplace']} label={t('info.workplace')}>
            <Input size="large" maxLength={255} placeholder={t('info.workplacePlaceholder')} />
          </Form.Item>
          <Form.Item
            name={[index, 'phone']}
            label={t('info.phone')}
            rules={[
              { required: isAdult, message: t('validation.required') },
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
            name={[index, 'email']}
            label={t('info.email')}
            rules={[
              { required: isAdult, message: t('validation.required') },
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
        <AddressFields name={[index, 'address']} absolutePath={['insuredPersons', index, 'address']} />
      </div>

      {/* b. Tình trạng sức khỏe */}
      <div className="ch-block">
        <BlockToggle
          title={t('info.healthHeading')}
          open={open.health}
          onToggle={() => toggle('health')}
          extra={
            <span className={allAnswered ? 'ch-progress-pill ch-progress-pill--done' : 'ch-progress-pill'}>
              {t('info.answeredCount', { answered, total: questions.length })}
            </span>
          }
        />
        <div className="ch-block__body" style={{ display: open.health ? 'block' : 'none' }}>
          {blockingYes.length > 0 && (
            <Alert
              type="error"
              showIcon
              message={t('blocked.banner')}
              style={{ marginBottom: 'var(--space-4)' }}
            />
          )}
          <HealthQuestionnaire index={index} gender={person.gender} insuredAge={insuredAge} />
        </div>
      </div>

      {/* c. Chương trình và quyền lợi */}
      <div className="ch-block">
        <BlockToggle title={t('info.planHeading')} open={open.plan} onToggle={() => toggle('plan')} />
        <div className="ch-block__body" style={{ display: open.plan ? 'block' : 'none' }}>
          <PlanBenefits
            index={index}
            person={person}
            insuredAge={insuredAge}
            primaryPlan={primaryPlan}
            primaryOptIn={primaryOptIn}
            startDate={startDate}
            quote={quote}
          />
        </div>
      </div>

      {/* d. Người thụ hưởng */}
      <div className="ch-block">
        <h3 className="ch-block__title">{t('info.beneficiaryHeading')}</h3>
        <Form.Item name={[index, 'beneficiary', 'sameAsInsured']} valuePropName="checked">
          <Checkbox>{t('info.beneficiarySame')}</Checkbox>
        </Form.Item>
        <BeneficiaryFields index={index} readOnly={!!person.beneficiary?.sameAsInsured} />
      </div>
    </section>
  );
}

/** Header khối b / c: bấm cả dòng để mở/thu gọn. */
function BlockToggle({
  title,
  open,
  onToggle,
  extra,
}: {
  title: string;
  open: boolean;
  onToggle: () => void;
  extra?: ReactNode;
}) {
  return (
    <button type="button" className="ch-block__toggle" aria-expanded={open} onClick={onToggle}>
      <span className="ch-block__title">{title}</span>
      <span className="ch-block__toggle-end">
        {extra}
        {open ? <UpOutlined aria-hidden="true" /> : <DownOutlined aria-hidden="true" />}
      </span>
    </button>
  );
}

function BeneficiaryFields({ index, readOnly }: { index: number; readOnly: boolean }) {
  const { t } = useTranslation('csskHlb');
  return (
    <div className="ch-fields">
      {/* PVIAD-291 — CSSKTD không gắn khoản vay nên không bắt buộc khai
          Người thụ hưởng (khác SKTT WHL-02); KH để trống vẫn sang được
          Step 2 và vẫn cấp đơn được. */}
      <Form.Item
        name={[index, 'beneficiary', 'fullName']}
        label={t('info.beneficiaryName')}
      >
        <Input
          size="large"
          maxLength={255}
          disabled={readOnly}
          placeholder={t('info.fullNamePlaceholder')}
        />
      </Form.Item>
      <Form.Item
        name={[index, 'beneficiary', 'birthDate']}
        label={t('info.beneficiaryBirthDate')}
        {...isoDateItemProps}
      >
        <CustomDatePicker
          size="large"
          placeholder={t('info.datePlaceholder')}
          disabled={readOnly}
          defaultPickerValue={birthDatePickerDefault()}
          disabledDate={(d: Dayjs) => d.isAfter(dayjs(), 'day')}
        />
      </Form.Item>
      <Form.Item
        name={[index, 'beneficiary', 'idNumber']}
        label={t('info.beneficiaryIdNumber')}
        rules={[{ pattern: ALPHANUMERIC_RE, message: t('validation.alphanumeric') }]}
      >
        <Input
          size="large"
          maxLength={50}
          disabled={readOnly}
          placeholder={t('info.idNumberPlaceholder')}
        />
      </Form.Item>
      <Form.Item name={[index, 'beneficiary', 'relationship']} label={t('info.beneficiaryRelation')}>
        <Select
          size="large"
          disabled={readOnly}
          placeholder={t('info.beneficiaryRelationPlaceholder')}
          options={BENEFICIARY_RELATION.map((r) => ({
            value: r,
            label: t(`info.beneficiaryRelationOptions.${r}`),
          }))}
        />
      </Form.Item>
    </div>
  );
}
