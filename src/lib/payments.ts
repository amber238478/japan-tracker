import { PaymentMethod } from './types'

/** 新增、編輯時可選的支付方式 */
export const PAYMENTS: PaymentMethod[] = ['現金', '信用卡-星展', '信用卡-熊本熊', 'Suica', 'ICOCA', 'PayPay', '其他']

/** 編輯舊紀錄時，把清單外的原值（例如舊的「信用卡」）也列出來，避免畫面顯示成別的 */
export const paymentOptions = (current?: string): string[] =>
  current && !(PAYMENTS as string[]).includes(current) ? [...PAYMENTS, current] : PAYMENTS

/** 統計用：清單內的加上紀錄裡實際出現過的，確保每一筆都算到 */
export const paymentsIn = (receipts: { paymentMethod: string }[]): string[] =>
  Array.from(new Set<string>([...PAYMENTS, ...receipts.map(r => r.paymentMethod)]))
