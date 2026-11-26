import { useRef, useState } from 'react';
import { Button, Flex, Form, Input, Modal, Result, Typography, message } from 'antd';
import { useTranslation } from 'react-i18next';

import { TurnstileWidget, type TurnstileWidgetHandle } from '../../../components/TurnstileWidget';
import { PHONE_VN_WEBVIEW_RE, PHONE_WEBVIEW_MAX_LENGTH, phoneDigitsFromEvent } from '../../../utils/validators';
import { useSubmitLead } from '../services/csskHlbHooks';
import type { BlockedInsured, BuyerValue, UtmValue } from '../types';

interface Props {
  /** MỌI NĐBH bị chặn, đã được `InformationPage` quét ở bước "Tiếp tục". */
  blocked: BlockedInsured[];
  buyer: BuyerValue;
  utm: UtmValue;
  /** Còn NĐBH hợp lệ để đi tiếp → cho xóa những người bị chặn. */
  canRemove: boolean;
  onRemove: () => void;
  onClose: () => void;
  /** Gửi xong: khoá "Tiếp tục" vĩnh viễn cho đơn này. */
  onSubmitted: () => void;
}

interface LeadFormValues {
  fullName: string;
  phone: string;
  email?: string;
  content?: string;
}

const LEAD_CONTENT_MAX = 500;

/**
 * Popup chặn thẩm định (BRD §3.1) + form để lại thông tin (§3.3) trong cùng
 * modal — "Quay lại" ở form trở về popup chặn.
 */
export function BlockedModal({
  blocked,
  buyer,
  utm,
  canRemove,
  onRemove,
  onClose,
  onSubmitted,
}: Props) {
  const { t } = useTranslation('csskHlb');
  const [view, setView] = useState<'blocked' | 'lead' | 'sent'>('blocked');
  const [form] = Form.useForm<LeadFormValues>();
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const turnstileRef = useRef<TurnstileWidgetHandle>(null);
  const submitLead = useSubmitLead();
  const names = blocked
    .map(({ person }) => person.fullName || t('info.unnamed'))
    .join(', ');

  const handleSubmit = (values: LeadFormValues) => {
    if (!turnstileToken) return;
    submitLead.mutate(
      {
        input: { ...values, utm, buyer, blockedInsureds: blocked },
        turnstileToken,
      },
      {
        onSuccess: () => {
          setView('sent');
          onSubmitted();
        },
        onError: () => void message.error(t('common.genericError')),
        onSettled: () => {
          setTurnstileToken(null);
          turnstileRef.current?.reset();
        },
      },
    );
  };

  return (
    <Modal
      open
      onCancel={onClose}
      footer={null}
      maskClosable={false}
      title={view === 'lead' ? t('lead.title') : view === 'blocked' ? t('blocked.title') : null}
    >
      {view === 'blocked' && (
        <>
          <Typography.Paragraph>
            {blocked.length === 1
              ? t(canRemove ? 'blocked.message' : 'blocked.messageSingle', {
                  name: names,
                })
              : t(canRemove ? 'blocked.messageMany' : 'blocked.messageManySingle', {
                  count: blocked.length,
                  names,
                })}
          </Typography.Paragraph>
          <Flex vertical gap={8}>
            {canRemove && (
              <Button danger size="large" block onClick={onRemove}>
                {t(blocked.length === 1 ? 'blocked.remove' : 'blocked.removeMany')}
              </Button>
            )}
            {/* Không có nút quay lại ở đây — dấu X của modal đã đóng được,
                thêm một nút nữa chỉ làm loãng hành động chính. */}
            <Button type="primary" size="large" block onClick={() => setView('lead')}>
              {t('blocked.leaveInfo')}
            </Button>
          </Flex>
        </>
      )}

      {view === 'lead' && (
        <Form<LeadFormValues>
          form={form}
          layout="vertical"
          initialValues={{ fullName: buyer.fullName, phone: buyer.phone, email: buyer.email }}
          onFinish={handleSubmit}
        >
          <Form.Item
            name="fullName"
            label={t('lead.fullName')}
            rules={[{ required: true, message: t('validation.required') }]}
          >
            <Input size="large" maxLength={255} />
          </Form.Item>
          <Form.Item
            name="phone"
            label={t('lead.phone')}
            rules={[
              { required: true, message: t('validation.required') },
              { pattern: PHONE_VN_WEBVIEW_RE, message: t('validation.phone') },
            ]}
            getValueFromEvent={phoneDigitsFromEvent}
          >
            <Input size="large" inputMode="tel" maxLength={PHONE_WEBVIEW_MAX_LENGTH} />
          </Form.Item>
          <Form.Item
            name="email"
            label={t('lead.email')}
            rules={[{ type: 'email', message: t('validation.email') }]}
          >
            <Input size="large" inputMode="email" maxLength={255} />
          </Form.Item>
          <Form.Item
            name="content"
            label={t('lead.content')}
            rules={[
              { max: LEAD_CONTENT_MAX, message: t('validation.maxLength', { max: LEAD_CONTENT_MAX }) },
            ]}
          >
            <Input.TextArea rows={4} maxLength={LEAD_CONTENT_MAX} showCount />
          </Form.Item>
          <Flex justify="center" style={{ marginBottom: 16 }}>
            <TurnstileWidget
              ref={turnstileRef}
              onVerify={setTurnstileToken}
              onExpire={() => setTurnstileToken(null)}
            />
          </Flex>
          {/* Chỉ còn một hành động: gửi. Đóng modal bằng dấu X. */}
          <Button
            type="primary"
            size="large"
            htmlType="submit"
            block
            disabled={!turnstileToken}
            loading={submitLead.isPending}
          >
            {t('lead.submit')}
          </Button>
        </Form>
      )}

      {view === 'sent' && <Result status="success" title={t('lead.success')} />}
    </Modal>
  );
}
