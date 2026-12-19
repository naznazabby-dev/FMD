export const STORAGE_KEY = 'familyday2027_v1';

export const KELAS = ['Anak', 'Teens', 'Orangtua', 'Guru'] as const;
export type ParticipantClass = (typeof KELAS)[number];

export const SIZES = [
  'S Anak',
  'M Anak',
  'L Anak',
  'XL Anak',
  'SS Dewasa',
  'S Dewasa',
  'M Dewasa',
  'L Dewasa',
  'XL Dewasa',
  'XXL Dewasa',
  'X3L Dewasa',
  'X4L Dewasa',
  'X5L Dewasa',
  'X6L Dewasa',
  'X7L Dewasa',
  'X8L Dewasa',
] as const;

export const QUICK_AMOUNTS = [10000, 20000, 25000, 30000, 50000, 100000] as const;

export type PaymentMethod = 'cash' | 'transfer';

export interface PaymentMeta {
  method?: PaymentMethod;
  proofName?: string;
  proofMime?: string;
  proofAt?: string;
  note?: string;
}

export interface ReceiptRecord {
  dataUrl: string;
  name: string;
  mime: string;
  uploadedAt: string;
}

export interface Participant {
  id: string;
  name: string;
  cls: ParticipantClass;
  size: string;
  biaya: number;
  pay: Record<string, number>;
  payMeta?: Record<string, PaymentMeta>;
}

export interface AppData {
  start: string;
  weeks: number;
  biaya: number;
  people: Participant[];
}

export interface BackupPayload extends AppData {
  receipts?: Record<string, ReceiptRecord>;
}

export type TabId = 'input' | 'peserta' | 'ringkasan' | 'data';

export type PaymentStatus = 'Lunas' | 'Belum Lunas' | 'Lebih Bayar';

export interface ConfirmState {
  title: string;
  message: string;
  confirmLabel: string;
  tone?: 'danger' | 'primary';
  onConfirm: () => void;
}
