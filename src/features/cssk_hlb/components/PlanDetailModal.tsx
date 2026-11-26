import { Modal, Table, Typography } from 'antd';
import { useTranslation } from 'react-i18next';

import { MAIN_BENEFITS, OPTIONAL_BENEFITS, RULES_DOC_URL, SUM_INSURED, type Benefit, type PlanCode } from '../config';
import { formatVnd } from '../format';

interface Props {
  planCode: PlanCode | undefined;
  onClose: () => void;
}

/**
 * Popup Chi tiết chương trình (BRD §2.4). Hiện bảng STBH quyền lợi chính +
 * bổ sung. TODO: bảng giới hạn phụ chi tiết theo sheet "Chương trình bảo
 * hiểm" của BRD SP — chưa có file nguồn.
 */
export function PlanDetailModal({ planCode, onClose }: Props) {
  const { t } = useTranslation('csskHlb');
  if (!planCode) return null;

  const rows = [...MAIN_BENEFITS, ...OPTIONAL_BENEFITS].map((benefit: Benefit) => ({
    key: benefit,
    benefit: t(`benefits.${benefit}`),
    sumInsured: SUM_INSURED[planCode][benefit],
  }));

  return (
    <Modal
      open
      title={t('planDetail.title', { plan: t(`plans.${planCode}`) })}
      onCancel={onClose}
      footer={null}
      width={720}
      closable={{ 'aria-label': t('planDetail.close') }}
    >
      <Table
        size="small"
        pagination={false}
        dataSource={rows}
        columns={[
          { title: t('planDetail.benefit'), dataIndex: 'benefit' },
          {
            title: t('planDetail.sumInsured'),
            dataIndex: 'sumInsured',
            align: 'right',
            render: (v: number | null) => (v === null ? t('planDetail.notApplicable') : formatVnd(v)),
          },
        ]}
      />
      <Typography.Paragraph type="secondary" style={{ marginTop: 12, marginBottom: 0 }}>
        {t('planDetail.note')}
      </Typography.Paragraph>
      {/* PVIAD-290 — link mở PDF Quy tắc bảo hiểm (bản 01/07/2025). */}
      <Typography.Paragraph style={{ marginTop: 8, marginBottom: 0 }}>
        <Typography.Link href={RULES_DOC_URL} target="_blank" rel="noopener noreferrer">
          {t('planDetail.rulesLink')}
        </Typography.Link>
      </Typography.Paragraph>
    </Modal>
  );
}
