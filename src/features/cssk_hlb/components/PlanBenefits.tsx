import { useState } from 'react';
import { InfoCircleOutlined } from '@ant-design/icons';
import { Alert, Button, Checkbox, Form, Radio } from 'antd';
import { useTranslation } from 'react-i18next';

import {
  ADULT_AGE,
  CO_PAY_MAX_AGE,
  MAIN_BENEFITS,
  OPTIONAL_BENEFITS,
  PLAN_CODES,
  SUM_INSURED,
  type OptionalBenefit,
  type PlanCode,
} from '../config';
import { formatVnd } from '../format';
import {
  allowedPlans,
  isMaternityEligible,
  isOptionCappedByPrimary,
  needsMaternityAck,
  structureError,
} from '../rules';
import type { QuotePerson } from '../services/csskHlbService';
import type { InsuredPersonValue, IsoDate, OptInValue } from '../types';
import { PlanDetailModal } from './PlanDetailModal';

interface Props {
  index: number;
  person: InsuredPersonValue;
  insuredAge: number | undefined;
  primaryPlan: PlanCode | undefined;
  /** PVIAD-359 — quyền lợi bổ sung của NĐBH số 1 (khóa của con dưới 18 tuổi). */
  primaryOptIn: OptInValue | undefined;
  startDate: IsoDate | undefined;
  quote: QuotePerson | undefined;
}

const cx = (...names: (string | false | undefined)[]) => names.filter(Boolean).join(' ');

/**
 * Khối c. Chương trình và quyền lợi (BRD §2.2-III.c + §1.4). Chương trình là
 * thẻ chọn (hiện STBH), quyền lợi bổ sung là thẻ tick kèm STBH / lý do không
 * chọn được. Tự bỏ chọn quyền lợi không còn hợp lệ nằm ở `formSync`.
 */
export function PlanBenefits({
  index,
  person,
  insuredAge,
  primaryPlan,
  primaryOptIn,
  startDate,
  quote,
}: Props) {
  const { t } = useTranslation('csskHlb');
  const form = Form.useFormInstance();
  const [detailOpen, setDetailOpen] = useState(false);
  const planCode = person.planCode;
  const allowed = allowedPlans(index, insuredAge, primaryPlan);
  const capped = allowed.length < PLAN_CODES.length;

  const optionDisabledReason = (benefit: OptionalBenefit): string | null => {
    if (!planCode) return t('info.selectPlanFirst');
    if (isOptionCappedByPrimary(index, insuredAge, primaryOptIn, benefit)) {
      return t('info.minorBenefitCappedHint');
    }
    if (benefit === 'dental' && !person.optIn?.outpatient) return t('info.dentalHint');
    if (benefit === 'maternity' && !isMaternityEligible(person.gender, insuredAge, planCode)) {
      return t('info.maternityHint');
    }
    return null;
  };

  return (
    <>
      <Form.Item
        name={[index, 'planCode']}
        label={t('info.plan')}
        rules={[
          { required: true, message: t('validation.selectRequired') },
          {
            validator: () =>
              structureError(form.getFieldValue('insuredPersons') ?? [], index, startDate) ===
              'minorPlanExceedsPrimary'
                ? Promise.reject(new Error(t('validation.minorPlanExceedsPrimary')))
                : Promise.resolve(),
          },
        ]}
        extra={capped && insuredAge !== undefined && insuredAge < ADULT_AGE ? t('info.planCappedHint') : undefined}
      >
        <Radio.Group className="ch-choice-grid">
          {PLAN_CODES.map((p) => {
            const disabled = !allowed.includes(p);
            return (
              <Radio
                key={p}
                value={p}
                disabled={disabled}
                className={cx('ch-choice', planCode === p && 'ch-choice--active', disabled && 'ch-choice--disabled')}
              >
                {/* PVIAD-248 — bỏ dòng mô tả "Nội trú ... triệu", chỉ còn tên chương trình. */}
                <span className="ch-choice__body">
                  <span className="ch-choice__title">{t(`plans.${p}`)}</span>
                </span>
              </Radio>
            );
          })}
        </Radio.Group>
      </Form.Item>

      {planCode && (
        <>
          <Button
            type="link"
            icon={<InfoCircleOutlined />}
            onClick={() => setDetailOpen(true)}
            className="ch-icon-btn"
            style={{ paddingInline: 0, marginTop: 'calc(-1 * var(--space-3))' }}
          >
            {t('info.planDetail')}
          </Button>

          <div className="ch-block__title" style={{ marginTop: 'var(--space-4)', marginBottom: 'var(--space-2)' }}>
            {t('info.mainBenefits')}
          </div>
          {MAIN_BENEFITS.map((b) => (
            <div key={b} className="ch-summary__row">
              <span className="ch-summary__label">{t(`benefits.${b}`)}</span>
              <span className="ch-summary__value">{formatVnd(SUM_INSURED[planCode][b] ?? undefined)}</span>
            </div>
          ))}
          {insuredAge !== undefined && insuredAge < CO_PAY_MAX_AGE && (
            <Alert type="info" showIcon title={t('info.coPayNote')} style={{ marginTop: 'var(--space-3)' }} />
          )}
          <div className="ch-summary__row">
            <span className="ch-summary__label">{t('info.mainPremium')}</span>
            <span className="ch-summary__value">{formatVnd(quote?.mainPremium)}</span>
          </div>

          <div className="ch-block__title" style={{ marginTop: 'var(--space-5)', marginBottom: 'var(--space-3)' }}>
            {t('info.optionalBenefits')}
          </div>
          <div className="ch-options">
            {OPTIONAL_BENEFITS.map((b) => {
              const reason = optionDisabledReason(b);
              const checked = !!person.optIn?.[b];
              const sumInsured = SUM_INSURED[planCode][b];
              return (
                <Form.Item key={b} name={[index, 'optIn', b]} valuePropName="checked" noStyle>
                  <Checkbox
                    disabled={!!reason}
                    className={cx('ch-choice', checked && 'ch-choice--active', !!reason && 'ch-choice--disabled')}
                  >
                    <span className="ch-choice__body">
                      <span className="ch-choice__title">{t(`benefits.${b}`)}</span>
                      <span className="ch-choice__meta">
                        {reason ?? (sumInsured !== null ? t('info.sumInsured', { amount: formatVnd(sumInsured) }) : '')}
                      </span>
                    </span>
                  </Checkbox>
                </Form.Item>
              );
            })}
          </div>

          {needsMaternityAck(person) && (
            <Form.Item
              name={[index, 'maternityWaitingAck']}
              valuePropName="checked"
              style={{ marginTop: 'var(--space-4)' }}
              rules={[
                {
                  validator: (_, v) =>
                    v ? Promise.resolve() : Promise.reject(new Error(t('validation.maternityAck'))),
                },
              ]}
            >
              <Checkbox className="ch-check">{t('info.maternityAck')}</Checkbox>
            </Form.Item>
          )}

          <div style={{ marginTop: 'var(--space-4)' }}>
            <div className="ch-summary__row">
              <span className="ch-summary__label">{t('info.supplementaryPremium')}</span>
              <span className="ch-summary__value">{formatVnd(quote?.supplementaryPremium)}</span>
            </div>
            <div className="ch-summary__total" style={{ marginBottom: 0 }}>
              <span>{t('info.personPremium')}</span>
              <span className="ch-summary__value">{formatVnd(quote?.totalPremium)}</span>
            </div>
          </div>
        </>
      )}

      {detailOpen && <PlanDetailModal planCode={planCode} onClose={() => setDetailOpen(false)} />}
    </>
  );
}
