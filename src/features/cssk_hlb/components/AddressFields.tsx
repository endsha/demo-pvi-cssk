import { Form, Input, Select, Typography } from 'antd';
import type { NamePath } from 'antd/es/form/interface';
import { useTranslation } from 'react-i18next';

import { ADDRESS_VN_RE } from '../../../utils/validators';
import { useProvinces, useWards } from '../services/csskHlbHooks';
import type { AddressValue } from '../types';

interface Props {
  /** Tên field tương đối (trong Form.List là `[index, 'address']`). */
  name: (string | number)[];
  /** Đường dẫn tuyệt đối để watch / set — `['insuredPersons', 0, 'address']`. */
  absolutePath: (string | number)[];
}

/**
 * Tỉnh/Thành phố → Phường/Xã (đơn vị hành chính mới 2 cấp) + Số nhà, tên
 * đường + nhãn "Địa chỉ tại Việt Nam" autofill (BRD §2.2). Lưu cả code (để
 * query phường) lẫn tên (BE lưu cả hai).
 */
export function AddressFields({ name, absolutePath }: Props) {
  const { t } = useTranslation('csskHlb');
  const form = Form.useFormInstance();
  const address = Form.useWatch(absolutePath as NamePath, form) as AddressValue | undefined;
  const provinces = useProvinces();
  const wards = useWards(address?.provinceCode);

  const setAddress = (patch: Partial<AddressValue>) =>
    form.setFieldValue(absolutePath as NamePath, { ...address, ...patch });

  const fullAddress = [address?.street, address?.wardName, address?.provinceName]
    .filter(Boolean)
    .join(', ');

  return (
    <>
      <div className="ch-fields">
        <Form.Item
          name={[...name, 'provinceCode']}
          label={t('info.province')}
          rules={[{ required: true, message: t('validation.selectRequired') }]}
        >
          <Select
            size="large"
            showSearch
            optionFilterProp="label"
            loading={provinces.isLoading}
            placeholder={t('info.provincePlaceholder')}
            options={(provinces.data ?? []).map((p) => ({ value: p.code, label: p.name }))}
            onChange={(code: string) =>
              setAddress({
                provinceCode: code,
                provinceName: provinces.data?.find((p) => p.code === code)?.name,
                wardCode: undefined,
                wardName: undefined,
              })
            }
          />
        </Form.Item>
        <Form.Item
          name={[...name, 'wardCode']}
          label={t('info.ward')}
          rules={[{ required: true, message: t('validation.selectRequired') }]}
        >
          <Select
            size="large"
            showSearch
            optionFilterProp="label"
            disabled={!address?.provinceCode}
            loading={wards.isLoading}
            placeholder={t('info.wardPlaceholder')}
            options={(wards.data ?? []).map((w) => ({ value: w.code, label: w.name }))}
            onChange={(code: string) =>
              setAddress({
                wardCode: code,
                wardName: wards.data?.find((w) => w.code === code)?.name,
              })
            }
          />
        </Form.Item>
      </div>
      <Form.Item name={[...name, 'provinceName']} hidden>
        <Input />
      </Form.Item>
      <Form.Item name={[...name, 'wardName']} hidden>
        <Input />
      </Form.Item>
      <Form.Item
        name={[...name, 'street']}
        label={t('info.street')}
        rules={[
          { required: true, message: t('validation.required') },
          { pattern: ADDRESS_VN_RE, message: t('validation.alphanumeric') },
        ]}
      >
        <Input size="large" placeholder={t('info.streetPlaceholder')} maxLength={255} />
      </Form.Item>
      <Form.Item label={t('info.fullAddress')}>
        <Typography.Text strong>{fullAddress || '—'}</Typography.Text>
      </Form.Item>
    </>
  );
}
