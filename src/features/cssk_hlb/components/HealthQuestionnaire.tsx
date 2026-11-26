import { Form, InputNumber, Radio } from 'antd';
import type { Rule } from 'antd/es/form';
import type { NamePath } from 'antd/es/form/interface';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { useResponsive } from '../../../hooks/useResponsive';
import { ADULT_AGE, FEMALE_BLOCKING_QUESTIONS, QUESTION_GROUPS, type BlockingQuestion } from '../config';
import type { Gender } from '../types';

interface Props {
  /** Index trong Form.List `insuredPersons`. */
  index: number;
  gender: Gender | undefined;
  /** Tuổi theo lần sinh nhật kế tiếp tại ngày bắt đầu hiệu lực — PVIAD-292:
   *  Câu 10 chỉ hiện với NĐBH nữ từ 18 tuổi. */
  insuredAge: number | undefined;
}

/**
 * Khối b. Tình trạng sức khỏe (BRD §2.2-III.b). Mỗi câu 1 dòng: nội dung bên
 * trái, Có/Không bên phải (mobile xếp dọc). Mặc định chưa chọn, bắt buộc trả
 * lời. Chiều cao, cân nặng, câu 10 khai báo (trừ 2 câu chặn) chỉ lưu, không
 * kiểm tra BMI.
 *
 * Component này KHÔNG tự biết gì về việc chặn: trả lời "Có" ở đây không tự
 * sinh lỗi ngay tại ô, không tự mở popup. Luật chặn nằm ở `InformationPage`
 * (theo dõi `persons` qua `Form.useWatch` để hiện popup ngay — PVIAD-245 —
 * và kiểm tra lại lần nữa ở `handleFinish` lúc bấm "Tiếp tục").
 */
export function HealthQuestionnaire({ index, gender, insuredAge }: Props) {
  const { t } = useTranslation('csskHlb');
  const { isMobile } = useResponsive();
  // Path tuyệt đối từ gốc form (component nằm trong Form.List — xem PVIAD-308).
  const marriedPath = ['insuredPersons', index, 'questionnaire', 'married'];
  const married = Form.useWatch(marriedPath, Form.useFormInstance());

  const yesNo = [
    { value: 'yes', label: t('common.yes') },
    { value: 'no', label: t('common.no') },
  ];

  // Dòng tự dựng thay vì label ngang của antd: label antd cố định chiều cao
  // nên câu hỏi nhiều dòng tràn xuống đè lên đường kẻ phân cách.
  const row = (
    key: string,
    name: (string | number)[],
    label: ReactNode,
    control: ReactNode,
    rules: Rule[],
    indent = false,
    bold = false,
    { required = true, dependencies }: { required?: boolean; dependencies?: NamePath[] } = {},
  ) => (
    <div key={key} className={indent ? 'ch-q ch-q--indent' : 'ch-q'}>
      <div className={bold ? 'ch-q__text ch-q__text--bold' : 'ch-q__text'}>
        {required && (
          <span className="ch-required" aria-hidden="true">
            *
          </span>
        )}
        {label}
      </div>
      <Form.Item name={name} rules={rules} dependencies={dependencies} className="ch-q__control">
        {control}
      </Form.Item>
    </div>
  );

  const blockingRow = (q: BlockingQuestion, indent = false, bold = false) =>
    row(
      q,
      [index, 'questionnaire', 'answers', q],
      t(`info.questions.${q}`),
      <Radio.Group options={yesNo} size="large" block={isMobile} />,
      // CHỈ có `required` — không có rule nào từ chối "Có" ngay tại Ô này.
      //
      // antd validate theo `onChange`, nên một rule như vậy sẽ bôi đỏ ngay
      // lúc khách vừa bấm — can thiệp kiểu lỗi field, khác với popup chặn
      // toàn trang mà PVIAD-245 muốn. Popup đã có effect riêng ở
      // `InformationPage` theo dõi `persons`, không cần thêm rule ở đây.
      [{ required: true, message: t('validation.answerRequired') }],
      indent,
      bold,
    );

  return (
    <>
      <p className="ch-section__desc" style={{ marginTop: 'calc(-1 * var(--space-2))', marginBottom: 'var(--space-4)' }}>
        {t('info.healthHint')}
      </p>
      <div className="ch-fields">
        <Form.Item
          name={[index, 'questionnaire', 'heightCm']}
          label={t('info.height')}
          rules={[
            { required: true, message: t('validation.required') },
            { type: 'integer', min: 30, max: 250, message: t('validation.heightRange') },
          ]}
        >
          <InputNumber
            size="large"
            min={30}
            max={250}
            precision={0}
            inputMode="numeric"
            style={{ width: '100%' }}
            placeholder={t('info.heightPlaceholder')}
          />
        </Form.Item>
        <Form.Item
          name={[index, 'questionnaire', 'weightKg']}
          label={t('info.weight')}
          rules={[
            { required: true, message: t('validation.required') },
            // `number` → `integer`: khớp `CsskQuestionnaireDto.weightKg`
            // (`@IsInt()`, admin-api) — trước đây cho nhập lẻ (step 0.1) thì
            // BE vẫn nhận giá trị nguyên (60.0) nhưng từ chối giá trị thập
            // phân thật (60.5) lúc tạo đơn, lỗi chỉ lộ ra ở bước Xác nhận.
            { type: 'integer', min: 1, max: 300, message: t('validation.weightRange') },
          ]}
        >
          <InputNumber
            size="large"
            min={1}
            max={300}
            precision={0}
            inputMode="numeric"
            style={{ width: '100%' }}
            placeholder={t('info.weightPlaceholder')}
          />
        </Form.Item>
      </div>

      {QUESTION_GROUPS.map((group) => (
        <div key={group.titleKey ?? 'base'} className="ch-q-group">
          {group.titleKey && <p className="ch-q-group__title">{t(`info.questions.${group.titleKey}`)}</p>}
          {/* PVIAD-249 — chỉ Câu 2-7 (nhóm không có tiêu đề riêng) cần in
              đậm trực tiếp; Câu 8/9 đã có tiêu đề nhóm in đậm sẵn. */}
          {group.items.map((q) => blockingRow(q, !!group.titleKey, !group.titleKey))}
        </div>
      ))}

      {/* PVIAD-292 — bé gái dưới 18 tuổi không hỏi Câu 10 (hôn nhân/thai sản). */}
      {gender === 'female' && insuredAge !== undefined && insuredAge >= ADULT_AGE && (
        <div className="ch-q-group">
          <p className="ch-q-group__title">{t('info.questions.q10')}</p>
          {row(
            'married',
            [index, 'questionnaire', 'married'],
            t('info.questions.q10Married'),
            <Radio.Group
              size="large"
              block={isMobile}
              options={[
                { value: 'yes', label: t('info.questions.q10MarriedOptions.yes') },
                { value: 'no', label: t('info.questions.q10MarriedOptions.no') },
              ]}
            />,
            [{ required: true, message: t('validation.answerRequired') }],
            true,
          )}
          {row(
            'children',
            [index, 'questionnaire', 'childrenCount'],
            t('info.questions.q10Children'),
            // max=20 khớp `CsskQuestionnaireDto.childrenCount` (`@Max(20)`,
            // admin-api) — trước đây không giới hạn trên FE nên nhập số lớn
            // tùy ý vẫn qua được Step 1, lỗi chỉ lộ ra ở bước Xác nhận/Xem
            // giấy yêu cầu bảo hiểm (cùng loại lỗi `weightRange` đã gặp).
            <InputNumber size="large" min={0} max={20} precision={0} inputMode="numeric" style={{ width: 'calc(var(--hit-min) * 3)' }} />,
            [
              // PVIAD-342 — chỉ bắt buộc khi đã lập gia đình.
              { required: married === 'yes', message: t('validation.required') },
              { type: 'integer', min: 0, max: 20, message: t('validation.childrenCountRange') },
            ],
            true,
            false,
            // `dependencies` để đổi "Đã lập gia đình" sang "Chưa" thì lỗi
            // "bắt buộc" đang treo trên ô Số con tự mất.
            { required: married === 'yes', dependencies: [marriedPath] },
          )}
          {row(
            'pregnant',
            [index, 'questionnaire', 'pregnant'],
            t('info.questions.q10Pregnant'),
            <Radio.Group options={yesNo} size="large" block={isMobile} />,
            [{ required: true, message: t('validation.answerRequired') }],
            true,
          )}
          {FEMALE_BLOCKING_QUESTIONS.map((q) => blockingRow(q, true))}
        </div>
      )}
    </>
  );
}
