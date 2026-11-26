import type {
  BeneficiaryRelation,
  BlockingQuestion,
  IdType,
  OptionalBenefit,
  PlanCode,
  RelationToBuyer,
} from './config';

export type Gender = 'male' | 'female';
export type YesNo = 'yes' | 'no';

/** Ngày thuần dạng `YYYY-MM-DD` (giờ VN) — form + store giữ string cho
 *  serializable, DatePicker convert qua `getValueProps` / `normalize`. */
export type IsoDate = string;

export interface AddressValue {
  provinceCode?: string;
  provinceName?: string;
  wardCode?: string;
  wardName?: string;
  street?: string;
}

export interface BuyerValue {
  fullName?: string;
  idType?: IdType;
  idNumber?: string;
  phone?: string;
  /** BRD §2.2-I — bắt buộc, validate ≥18 tuổi theo §1.1 (PVIAD-223). */
  birthDate?: IsoDate;
  email?: string;
  address?: AddressValue;
}

export interface QuestionnaireValue {
  heightCm?: number;
  weightKg?: number;
  answers?: Partial<Record<BlockingQuestion, YesNo>>;
  /** Chỉ NĐBH nữ — khai báo, không chặn. */
  married?: YesNo;
  childrenCount?: number;
  pregnant?: YesNo;
}

export type OptInValue = Record<OptionalBenefit, boolean>;

export interface BeneficiaryValue {
  sameAsInsured?: boolean;
  fullName?: string;
  birthDate?: IsoDate;
  idNumber?: string;
  relationship?: BeneficiaryRelation;
}

export interface InsuredPersonValue {
  /** PVIAD-360 — quan hệ với Bên mua bảo hiểm, MỌI NĐBH đều khai ("Bản
   *  thân" chỉ dành cho NĐBH số 1). */
  relationToBuyer?: RelationToBuyer;
  fullName?: string;
  idType?: IdType;
  idNumber?: string;
  nationality?: string;
  birthDate?: IsoDate;
  gender?: Gender;
  occupation?: string;
  workplace?: string;
  phone?: string;
  email?: string;
  address?: AddressValue;
  questionnaire?: QuestionnaireValue;
  planCode?: PlanCode;
  optIn?: OptInValue;
  /** Tick xác nhận đã đọc cảnh báo thời gian chờ Thai sản. */
  maternityWaitingAck?: boolean;
  beneficiary?: BeneficiaryValue;
}

/** PVIAD-254 — Đối tượng xuất hóa đơn, mỗi loại dùng một bộ field riêng
 *  (xem `InvoiceValue`). Mirror `sktt_hlb`. */
export type InvoiceSubjectType = 'individual' | 'passport' | 'organization';

export interface InvoiceValue {
  wanted?: boolean;
  subjectType?: InvoiceSubjectType;
  /** Cá nhân / Cá nhân hộ chiếu: Họ tên người mua hàng. */
  buyerName?: string;
  /** Cá nhân: Số định danh cá nhân (12 số). */
  idNumber?: string;
  /** Cá nhân hộ chiếu: Số hộ chiếu. */
  passportNumber?: string;
  /** Tổ chức: Tên đơn vị. */
  companyName?: string;
  /** Tổ chức: Mã số thuế. */
  taxCode?: string;
  address?: string;
  email?: string;
}

export type UtmValue = Partial<Record<'utm_source' | 'utm_medium' | 'utm_campaign', string>>;

/** Toàn bộ dữ liệu Step 1. */
export interface InformationFormValues {
  buyer: BuyerValue;
  startDate?: IsoDate;
  insuredPersons: InsuredPersonValue[];
  invoice: InvoiceValue;
}

/**
 * Một NĐBH bị chặn thẩm định, kèm ĐÚNG những câu chính họ trả lời "Có".
 *
 * Hai thứ đi chung một object chứ không phải hai mảng song song: một đơn có
 * thể chặn nhiều người, và hai mảng song song thì không gì bắt chúng cùng độ
 * dài — sai một lần là gán nhầm bệnh cho người khác.
 */
export interface BlockedInsured {
  person: InsuredPersonValue;
  yesAnswers: BlockingQuestion[];
}
