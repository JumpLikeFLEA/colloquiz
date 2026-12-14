/**
 * lava.top payloads for tests (PAY-005, docs/decisions/0316).
 *
 * Source: lava's published OpenAPI document, https://gate.lava.top/docs/documentation.yaml,
 * "lava.top Public API" version 1.23.8, fetched 2026-12-14. lava has no sandbox (OPS-056 Q6), so
 * none of these was recorded from a live delivery; the live pilot (OPS-058) is where the first
 * real ones are recorded.
 *
 * - The five webhook bodies are the spec's own examples under
 *   `/example-of-webhook-route-contract` (successful_purchase_webhook_payload,
 *   failed_purchase_webhook_payload, successful_subscription_recurring_webhook_payload,
 *   refund_success_webhook_payload, chargeback_initiated_webhook_payload), copied verbatim.
 * - The invoice create response and the read-back have NO example in the spec. They are built
 *   from the schemas `InvoicePaymentParamsResponse` (POST /api/v3/invoice, 201) and
 *   `InvoiceResponseV3` (GET /api/v2/invoices/{id}, 200): every field name and enum value is the
 *   schema's, the values are ours.
 */

export const PAYMENT_SUCCESS = {
  eventType: "payment.success",
  product: { id: "d31384b8-e412-4be5-a2ec-297ae6666c8f", title: "Тестовый продукт" },
  buyer: { email: "test@lava.top" },
  contractId: "7ea82675-4ded-4133-95a7-a6efbaf165cc",
  amount: 40254.19,
  currency: "EUR",
  timestamp: "2024-02-05T09:38:27.33277Z",
  status: "completed",
  errorMessage: "",
} as const;

export const PAYMENT_FAILED = {
  eventType: "payment.failed",
  product: { id: "d31384b8-e412-4be5-a2ec-297ae6666c8f", title: "Тестовый продукт" },
  buyer: { email: "emwbwj@lava.top" },
  contractId: "7ea82675-4ded-4133-95a7-a6efbaf165cc",
  amount: 40254.19,
  currency: "EUR",
  timestamp: "2024-02-05T09:38:27.33277Z",
  status: "failed",
  errorMessage: "Payment window is opened but not completed",
} as const;

export const SUBSCRIPTION_RECURRING_SUCCESS = {
  eventType: "subscription.recurring.payment.success",
  product: { id: "72d53efb-3696-469f-b856-f0d815748dd6", title: "Тестовая подписка" },
  buyer: { email: "emwbwj@lava.top" },
  contractId: "d41db415-ad71-4f2a-8d8c-27eefee91e66",
  parentContractId: "c5a0cacc-3453-44b0-9532-aa492f1ba191",
  amount: 2049.85,
  currency: "EUR",
  timestamp: "2024-02-05T08:44:49.123932Z",
  status: "subscription-active",
  errorMessage: "",
} as const;

export const REFUND_SUCCESS = {
  event_id: "7ea82675-4ded-4133-95a7-a6efbaf165cc",
  event_type: "refund.success",
  created_at: "2024-02-05T09:38:27.33277Z",
  data: {
    refund_id: "7ea82675-4ded-4133-95a7-a6efbaf165cc",
    parent_invoice_id: "c5a0cacc-3453-44b0-9532-aa492f1ba191",
    refund_type: "full",
    initiator: "creator",
    amount: 40254.19,
    currency: "EUR",
    product: {
      product_name: "Тестовый продукт",
      product_id: "d31384b8-e412-4be5-a2ec-297ae6666c8f",
      product_type: "DIGITAL_PRODUCT",
      tier_id: "836b9fc5-7ae9-4a27-9642-592bc44072b7",
    },
    customer_email: "test@lava.top",
    balance_impact: { debited_amount: 38000.0, currency: "EUR" },
    subscription_cancelled: false,
  },
} as const;

export const CHARGEBACK_INITIATED = {
  event_id: "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
  event_type: "chargeback.initiated",
  created_at: "2024-02-05T09:38:27.33277Z",
  data: {
    chargeback_id: "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
    parent_invoice_id: "c5a0cacc-3453-44b0-9532-aa492f1ba191",
    dispute_date: "2024-02-05",
    reason_category: "fraud",
    reason_description: "Fraudulent transaction",
    amount: 40254.19,
    currency: "EUR",
    product: {
      product_name: "Тестовый продукт",
      product_id: "d31384b8-e412-4be5-a2ec-297ae6666c8f",
      product_type: "DIGITAL_PRODUCT",
      tier_id: "836b9fc5-7ae9-4a27-9642-592bc44072b7",
    },
    customer_email: "test@lava.top",
    balance_impact: { debited_amount: 40254.19, provider_fee: 500.0, currency: "EUR" },
    subscription_cancelled: false,
  },
} as const;

/** Built from `InvoicePaymentParamsResponse`; no example in the spec. */
export const INVOICE_CREATED = {
  id: "7ea82675-4ded-4133-95a7-a6efbaf165cc",
  status: "new",
  amountTotal: { currency: "EUR", amount: 40254.19 },
  paymentUrl: "https://payment-widget-url",
} as const;

/** Built from `InvoiceResponseV3`; no example in the spec. A paid one-time purchase. */
export const INVOICE_READBACK_COMPLETED = {
  id: "7ea82675-4ded-4133-95a7-a6efbaf165cc",
  type: "INVOICE",
  datetime: "2024-02-05T09:38:27.33277Z",
  status: "COMPLETED",
  receipt: { amount: 40254.19, currency: "EUR", fee: 3220.34 },
  buyer: { email: "test@lava.top", cardMask: "**** **** **** 1234" },
  product: { name: "Тестовый продукт", offer: "Тестовый оффер" },
  clientUtm: { utm_source: null, utm_medium: null, utm_campaign: null, utm_term: null, utm_content: null },
} as const;
