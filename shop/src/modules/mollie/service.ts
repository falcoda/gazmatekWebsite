import type {
  AuthorizePaymentInput,
  AuthorizePaymentOutput,
  BigNumberInput,
  CancelPaymentInput,
  CancelPaymentOutput,
  CapturePaymentInput,
  CapturePaymentOutput,
  DeletePaymentInput,
  DeletePaymentOutput,
  GetPaymentStatusInput,
  GetPaymentStatusOutput,
  InitiatePaymentInput,
  InitiatePaymentOutput,
  Logger,
  PaymentSessionStatus,
  ProviderWebhookPayload,
  RefundPaymentInput,
  RefundPaymentOutput,
  RetrievePaymentInput,
  RetrievePaymentOutput,
  UpdatePaymentInput,
  UpdatePaymentOutput,
  WebhookActionResult,
} from "@medusajs/framework/types";
import {
  AbstractPaymentProvider,
  BigNumber,
  MedusaError,
  PaymentActions,
} from "@medusajs/framework/utils";
import { Client } from "mollie-api-typescript";
import type { PaymentResponse } from "mollie-api-typescript/models";

import {
  MOLLIE_LOCALE,
  MOLLIE_STATUS,
  type MollieOptions,
  type MolliePaymentData,
  SHOP_LANGUAGES,
  type ShopLanguage,
} from "./types";

type InjectedDependencies = {
  logger: Logger;
};

/** Mollie payment status → Medusa payment session status. */
const SESSION_STATUS: Record<string, PaymentSessionStatus> = {
  [MOLLIE_STATUS.OPEN]: "pending",
  [MOLLIE_STATUS.PENDING]: "pending",
  [MOLLIE_STATUS.AUTHORIZED]: "authorized",
  [MOLLIE_STATUS.PAID]: "captured",
  [MOLLIE_STATUS.CANCELED]: "canceled",
  [MOLLIE_STATUS.EXPIRED]: "error",
  [MOLLIE_STATUS.FAILED]: "error",
};

/** Mollie payment status → webhook action for Medusa's payment workflow. */
const WEBHOOK_ACTION: Record<string, WebhookActionResult["action"]> = {
  [MOLLIE_STATUS.AUTHORIZED]: PaymentActions.AUTHORIZED,
  [MOLLIE_STATUS.PAID]: PaymentActions.SUCCESSFUL,
  [MOLLIE_STATUS.CANCELED]: PaymentActions.CANCELED,
  [MOLLIE_STATUS.EXPIRED]: PaymentActions.FAILED,
  [MOLLIE_STATUS.FAILED]: PaymentActions.FAILED,
  [MOLLIE_STATUS.PENDING]: PaymentActions.PENDING,
};

const isShopLanguage = (value: unknown): value is ShopLanguage =>
  typeof value === "string" &&
  (SHOP_LANGUAGES as readonly string[]).includes(value);

/**
 * Mollie amounts are strings with the currency's exact number of decimals.
 * Medusa v2 amounts are decimal major units (25 = 25.00 EUR), and the shop
 * only sells in EUR, which uses two decimals.
 */
const toMollieAmount = (amount: BigNumberInput, currencyCode: string) => ({
  currency: currencyCode.toUpperCase(),
  value: new BigNumber(amount).numeric.toFixed(2),
});

/**
 * Medusa payment provider for Mollie, built on Mollie's official SDK.
 *
 * Flow: `initiatePayment` creates a Mollie payment and stores its hosted
 * checkout URL in the session data; the storefront redirects the customer
 * there. Mollie sends them back to `returnUrl`, where the storefront completes
 * the cart (which calls `authorizePayment`, reading the real status from
 * Mollie). The webhook covers customers who never come back: Medusa then
 * completes the cart itself. A webhook body only carries the payment id, the
 * status is always fetched from Mollie, so a forged call cannot mark anything
 * as paid.
 */
class MolliePaymentProviderService extends AbstractPaymentProvider<MollieOptions> {
  static identifier = "mollie";

  protected readonly logger_: Logger;
  protected readonly options_: MollieOptions;
  protected readonly client_: Client;

  static validateOptions(options: Record<string, unknown>): void {
    if (typeof options.apiKey !== "string" || !options.apiKey) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        "Mollie: the apiKey option is required (MOLLIE_API_KEY).",
      );
    }
    if (typeof options.returnUrl !== "string" || !options.returnUrl) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        "Mollie: the returnUrl option is required (MOLLIE_RETURN_URL).",
      );
    }
  }

  constructor(container: InjectedDependencies, options: MollieOptions) {
    super(container, options);
    this.logger_ = container.logger;
    this.options_ = options;
    this.client_ = new Client({ security: { apiKey: options.apiKey } });
  }

  private returnUrl(language: ShopLanguage): string {
    return this.options_.returnUrl.replace("{lang}", language);
  }

  private toSessionData(payment: PaymentResponse): MolliePaymentData {
    return {
      id: payment.id,
      status: payment.status,
      checkout_url: payment.links.checkout?.href ?? null,
      amount: payment.amount,
    };
  }

  private paymentId(data: Record<string, unknown> | undefined): string {
    const id = data?.id;
    if (typeof id !== "string" || !id) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        "Mollie: the payment session has no Mollie payment id.",
      );
    }
    return id;
  }

  private async fetchPayment(
    data: Record<string, unknown> | undefined,
  ): Promise<PaymentResponse> {
    return this.client_.payments.get({ paymentId: this.paymentId(data) });
  }

  private async createPayment(
    input: InitiatePaymentInput | UpdatePaymentInput,
  ): Promise<PaymentResponse> {
    const language = isShopLanguage(input.data?.language)
      ? input.data.language
      : SHOP_LANGUAGES[0];
    const sessionId =
      typeof input.data?.session_id === "string" ? input.data.session_id : "";

    return this.client_.payments.create({
      idempotencyKey: input.context?.idempotency_key,
      paymentRequest: {
        description: this.options_.description ?? "Gazmatek webshop",
        amount: toMollieAmount(input.amount, input.currency_code),
        redirectUrl: this.returnUrl(language),
        webhookUrl: this.options_.webhookUrl ?? null,
        locale: MOLLIE_LOCALE[language],
        metadata: { session_id: sessionId },
      },
    });
  }

  async initiatePayment(
    input: InitiatePaymentInput,
  ): Promise<InitiatePaymentOutput> {
    const payment = await this.createPayment(input);
    return {
      id: payment.id,
      status: SESSION_STATUS[payment.status] ?? "pending",
      data: this.toSessionData(payment),
    };
  }

  /**
   * Mollie cannot change the amount of an open payment: when the cart total
   * changed, the old payment is left to expire and a new one is created.
   */
  async updatePayment(input: UpdatePaymentInput): Promise<UpdatePaymentOutput> {
    const current = input.data as Partial<MolliePaymentData> | undefined;
    const amount = toMollieAmount(input.amount, input.currency_code);
    if (
      current?.amount?.value === amount.value &&
      current.amount.currency === amount.currency
    ) {
      return { data: input.data };
    }

    const payment = await this.createPayment(input);
    return {
      status: SESSION_STATUS[payment.status] ?? "pending",
      data: { ...input.data, ...this.toSessionData(payment) },
    };
  }

  async authorizePayment(
    input: AuthorizePaymentInput,
  ): Promise<AuthorizePaymentOutput> {
    const payment = await this.fetchPayment(input.data);
    return {
      status: SESSION_STATUS[payment.status] ?? "error",
      data: { ...input.data, ...this.toSessionData(payment) },
    };
  }

  /** Mollie captures automatically for every method the shop offers. */
  async capturePayment(
    input: CapturePaymentInput,
  ): Promise<CapturePaymentOutput> {
    const payment = await this.fetchPayment(input.data);
    if (payment.status !== MOLLIE_STATUS.PAID) {
      throw new MedusaError(
        MedusaError.Types.NOT_ALLOWED,
        `Mollie: payment ${payment.id} is ${payment.status}, not paid.`,
      );
    }
    return { data: { ...input.data, ...this.toSessionData(payment) } };
  }

  async refundPayment(input: RefundPaymentInput): Promise<RefundPaymentOutput> {
    const payment = await this.fetchPayment(input.data);
    const refund = await this.client_.refunds.create({
      paymentId: payment.id,
      // A retried refund must not pay the buyer back twice.
      idempotencyKey: input.context?.idempotency_key,
      refundRequest: {
        amount: toMollieAmount(input.amount, payment.amount.currency),
        description: this.options_.description ?? "Gazmatek webshop",
      },
    });
    this.logger_.info(`Mollie: refund ${refund.id} created for ${payment.id}`);
    return { data: { ...input.data, last_refund_id: refund.id } };
  }

  async cancelPayment(input: CancelPaymentInput): Promise<CancelPaymentOutput> {
    const payment = await this.fetchPayment(input.data);
    if (!payment.isCancelable) {
      return { data: { ...input.data, ...this.toSessionData(payment) } };
    }
    const canceled = await this.client_.payments.cancel({
      paymentId: payment.id,
    });
    return { data: { ...input.data, ...this.toSessionData(canceled) } };
  }

  /**
   * Called when a session is dropped (cart changed, other provider chosen).
   * An unpaid Mollie payment simply expires, so a failed cancel is only logged.
   */
  async deletePayment(input: DeletePaymentInput): Promise<DeletePaymentOutput> {
    if (typeof input.data?.id !== "string") {
      return { data: input.data };
    }
    try {
      return await this.cancelPayment(input);
    } catch (error) {
      this.logger_.warn(
        `Mollie: could not cancel ${input.data.id}: ${String(error)}`,
      );
      return { data: input.data };
    }
  }

  async getPaymentStatus(
    input: GetPaymentStatusInput,
  ): Promise<GetPaymentStatusOutput> {
    const payment = await this.fetchPayment(input.data);
    return {
      status: SESSION_STATUS[payment.status] ?? "error",
      data: { ...input.data, ...this.toSessionData(payment) },
    };
  }

  async retrievePayment(
    input: RetrievePaymentInput,
  ): Promise<RetrievePaymentOutput> {
    const payment = await this.fetchPayment(input.data);
    return { data: { ...input.data, ...this.toSessionData(payment) } };
  }

  /**
   * Mollie posts `id=tr_xxx` (form-encoded) and nothing else. The payment is
   * fetched from Mollie with the API key, so only Mollie's own answer counts.
   */
  async getWebhookActionAndData(
    payload: ProviderWebhookPayload["payload"],
  ): Promise<WebhookActionResult> {
    const fromBody = payload.data.id;
    const id =
      typeof fromBody === "string"
        ? fromBody
        : new URLSearchParams(payload.rawData.toString()).get("id");

    if (!id) {
      return { action: PaymentActions.NOT_SUPPORTED };
    }

    try {
      const payment = await this.client_.payments.get({ paymentId: id });
      const metadata = payment.metadata as { session_id?: unknown } | null;
      const sessionId =
        typeof metadata?.session_id === "string" ? metadata.session_id : "";
      const action =
        WEBHOOK_ACTION[payment.status] ?? PaymentActions.NOT_SUPPORTED;

      if (!sessionId && payment.status === MOLLIE_STATUS.PAID) {
        // Money received for a session that no longer exists (an older
        // checkout link paid after a new one was opened): needs a human.
        this.logger_.error(
          `Mollie: payment ${id} is paid (${payment.amount.value} ${payment.amount.currency}) but matches no payment session: check it in the Mollie dashboard and refund or fulfil it by hand.`,
        );
      }

      if (!sessionId || action === PaymentActions.NOT_SUPPORTED) {
        return { action: PaymentActions.NOT_SUPPORTED };
      }

      return {
        action,
        data: {
          session_id: sessionId,
          amount: new BigNumber(payment.amount.value),
        },
      };
    } catch (error) {
      // Rethrown so the webhook is retried: swallowing it here would lose
      // the order of a buyer who already closed the tab.
      this.logger_.error(`Mollie: webhook for ${id} failed: ${String(error)}`);
      throw error;
    }
  }
}

export default MolliePaymentProviderService;
