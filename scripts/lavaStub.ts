/**
 * A local stand-in for lava.top's API (PAY-006, docs/decisions/0317), for `npm run e2e` only.
 * lava has no sandbox (OPS-056 Q6), so the buy -> pay -> return -> refund path is tested
 * against this. The app reaches it through LAVA_API_ORIGIN (lib/payments/lava/origin.ts, which
 * accepts plain http on loopback only); nothing in production can point here.
 *
 * Shapes are lava's published OpenAPI 1.23.8 (the same source as lib/payments/lava/fixtures.ts):
 *   POST /api/v3/invoice        X-Api-Key; CreateInvoiceV3Request -> InvoicePaymentParamsResponse
 *   GET  /api/v2/invoices/{id}  X-Api-Key; -> InvoiceResponseV3 (status, receipt{amount,currency})
 * and the stub's own pages, standing in for lava's payment page and its cabinet:
 *   GET  /pay/{id}              the "payment page": Pay and Cancel buttons
 *   POST /pay/{id}/complete     marks it COMPLETED, sends payment.success (flat shape) to the
 *                               app's webhook with the shared secret, then 303 to the return URL
 *   POST /pay/{id}/cancel       marks it FAILED, sends payment.failed, then 303 to the return URL
 *   POST /test/refund/{id}      sends refund.success (wrapped shape, full); answers the webhook's
 *                               status and outcome as JSON
 *   POST /test/complete-silently/{id}[?amountMinor=N]
 *                               PAY-007 (0319): marks it COMPLETED and sends NO webhook, the lost
 *                               delivery the reconcile cron must cover; with amountMinor, lava's
 *                               read-back then reports that amount instead of the offer's
 * Each webhook is awaited before the redirect, so a test sees the effect without polling; the
 * race the return page's "waiting" state covers is tested by not paying at all.
 */

import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { randomUUID } from "node:crypto";

export type StubOffer = { amountMinor: number; currency: "EUR" | "USD" };

type Invoice = {
  id: string;
  email: string;
  offerId: string;
  currency: "EUR" | "USD";
  amountMinor: number;
  returnUrl: string;
  status: "NEW" | "COMPLETED" | "FAILED";
};

export type LavaStub = { origin: string; close: () => Promise<void> };

export async function startLavaStub(opts: {
  port: number;
  appOrigin: string;
  apiKey: string;
  webhookSecret: string;
  /** By lava offer id and currency: `${offerId}:${currency}`. */
  offers: Record<string, StubOffer>;
}): Promise<LavaStub> {
  const origin = `http://127.0.0.1:${opts.port}`;
  const invoices = new Map<string, Invoice>();

  const sendWebhook = async (body: unknown) => {
    const res = await fetch(`${opts.appOrigin}/api/payments/lava/webhook`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Api-Key": opts.webhookSecret },
      body: JSON.stringify(body),
    });
    const json = (await res.json().catch(() => ({}))) as { outcome?: string };
    return { status: res.status, outcome: json.outcome ?? null };
  };

  const decimal = (minor: number) => minor / 100;

  const server: Server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? "/", origin);
      const path = url.pathname;
      const authed = req.headers["x-api-key"] === opts.apiKey;

      if (req.method === "POST" && path === "/api/v3/invoice") {
        if (!authed) return json(res, 401, { error: "unauthorized" });
        const body = JSON.parse(await readBody(req)) as Record<string, string>;
        const offer = opts.offers[`${body.offerId}:${body.currency}`];
        if (!offer) return json(res, 400, { error: "unknown offer" });
        const id = randomUUID();
        invoices.set(id, {
          id,
          email: body.email,
          offerId: body.offerId,
          currency: offer.currency,
          amountMinor: offer.amountMinor,
          returnUrl: body.successful_return_url,
          status: "NEW",
        });
        return json(res, 201, {
          id,
          status: "NEW",
          amountTotal: { amount: decimal(offer.amountMinor), currency: offer.currency },
          paymentUrl: `${origin}/pay/${id}`,
        });
      }

      const readback = /^\/api\/v2\/invoices\/([^/]+)$/.exec(path);
      if (req.method === "GET" && readback) {
        if (!authed) return json(res, 401, { error: "unauthorized" });
        const inv = invoices.get(readback[1]);
        if (!inv) return json(res, 404, { error: "not found" });
        return json(res, 200, {
          id: inv.id,
          status: inv.status,
          receipt: { amount: decimal(inv.amountMinor), currency: inv.currency, fee: 0 },
        });
      }

      const pay = /^\/pay\/([^/]+)(?:\/(complete|cancel))?$/.exec(path);
      if (pay) {
        const inv = invoices.get(pay[1]);
        if (!inv) return html(res, 404, "<p>No such invoice.</p>");
        if (req.method === "GET" && !pay[2]) {
          return html(
            res,
            200,
            `<h1>lava stub</h1><p>${inv.currency} ${decimal(inv.amountMinor)}</p>` +
              `<form method="post" action="/pay/${inv.id}/complete"><button type="submit">Pay</button></form>` +
              `<form method="post" action="/pay/${inv.id}/cancel"><button type="submit">Cancel</button></form>`,
          );
        }
        if (req.method === "POST" && pay[2]) {
          const success = pay[2] === "complete";
          inv.status = success ? "COMPLETED" : "FAILED";
          await sendWebhook({
            eventType: success ? "payment.success" : "payment.failed",
            product: { id: inv.offerId, title: "Stub product" },
            buyer: { email: inv.email },
            contractId: inv.id,
            amount: decimal(inv.amountMinor),
            currency: inv.currency,
            timestamp: new Date().toISOString(),
            status: success ? "completed" : "failed",
            errorMessage: success ? "" : "Cancelled on the stub",
          });
          res.writeHead(303, { Location: inv.returnUrl });
          return res.end();
        }
      }

      const silent = /^\/test\/complete-silently\/([^/]+)$/.exec(path);
      if (req.method === "POST" && silent) {
        const inv = invoices.get(silent[1]);
        if (!inv) return json(res, 404, { error: "not found" });
        inv.status = "COMPLETED";
        const amount = Number(url.searchParams.get("amountMinor"));
        if (Number.isInteger(amount) && amount > 0) inv.amountMinor = amount;
        return json(res, 200, { id: inv.id, status: inv.status, amountMinor: inv.amountMinor });
      }

      const refund = /^\/test\/refund\/([^/]+)$/.exec(path);
      if (req.method === "POST" && refund) {
        const inv = invoices.get(refund[1]);
        if (!inv) return json(res, 404, { error: "not found" });
        const result = await sendWebhook({
          event_id: randomUUID(),
          event_type: "refund.success",
          created_at: new Date().toISOString(),
          data: {
            refund_id: randomUUID(),
            parent_invoice_id: inv.id,
            refund_type: "full",
            initiator: "creator",
            amount: decimal(inv.amountMinor),
            currency: inv.currency,
            customer_email: inv.email,
          },
        });
        return json(res, 200, result);
      }

      return json(res, 404, { error: "not found" });
    } catch (e) {
      return json(res, 500, { error: e instanceof Error ? e.message : "error" });
    }
  });

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(opts.port, "127.0.0.1", () => resolve());
  });
  return { origin, close: () => new Promise<void>((resolve) => server.close(() => resolve())) };
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", (c) => (data += c));
    req.on("end", () => resolve(data));
    req.on("error", reject);
  });
}

function json(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
}

function html(res: ServerResponse, status: number, body: string) {
  res.writeHead(status, { "Content-Type": "text/html; charset=utf-8" });
  res.end(`<!doctype html><meta name="viewport" content="width=device-width"><title>lava stub</title>${body}`);
}
