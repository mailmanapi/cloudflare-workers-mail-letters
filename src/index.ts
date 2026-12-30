import { MailmanAPI, MailmanAPIError, verifyWebhook } from "mailmanapi";

interface Env {
  DB: D1Database;
  /** npx wrangler secret put MAILMANAPI_KEY. On your own machine leave it out: a free test key is used, and nothing is printed or charged. */
  MAILMANAPI_KEY?: string;
  MAILMANAPI_WEBHOOK_SECRET?: string;
  /** Set to "yes" in .dev.vars only. */
  TRYING?: string;
}
type Letter = { id: string; name: string; line1: string; line2: string | null; city: string; state: string; zip: string; text: string };

/** The address your letters come from. Put yours here. */
const FROM = { name: "Alder Bike Works", line1: "206 Washington St SW", city: "Atlanta", state: "GA", zip: "30334" };

async function client(env: Env) {
  if (env.MAILMANAPI_KEY) return new MailmanAPI({ apiKey: env.MAILMANAPI_KEY });
  if (env.TRYING !== "yes") throw new Error("Set MAILMANAPI_KEY. Without it no letter is mailed.");
  return new MailmanAPI({ apiKey: (await new MailmanAPI().createTestKey()).key });
}

/** Mails every waiting letter. A letter that can't go out stays in the table with the reason, and the rest are mailed. */
async function mailWaiting(env: Env) {
  const { results } = await env.DB.prepare("SELECT * FROM letters WHERE status = 'waiting' ORDER BY id LIMIT 200").all<Letter>();
  if (!results.length) return;
  const mailman = await client(env);
  for (const { id, text, ...to } of results) {
    try {
      const letter = await mailman.createMail({
        product: "letter",
        service: "first_class", // or "certified", or "certified_err" for the signed receipt
        from: FROM,
        to: { name: to.name, line1: to.line1, ...(to.line2 ? { line2: to.line2 } : {}), city: to.city, state: to.state, zip: to.zip },
        document: { text },
        reference: id,
        send: true,
        hold_on_warning: true, // a doubtful address or a blank left in the text waits for you
        max_total_cents: 500, // never pay more than $5.00 for one letter
      }, { idempotencyKey: `letter-${id}` });
      await env.DB.prepare("UPDATE letters SET status = ?, mail_id = ?, note = NULL WHERE id = ?").bind(letter.state, letter.id, id).run();
      console.log(id, letter.state, letter.preview_url);
    } catch (error) {
      // Our limit or a short break in the network: the letter keeps waiting, and the next run sends it with the same key.
      if (!(error instanceof MailmanAPIError) || error.status === 429 || error.status >= 500) { console.error(id, String(error)); continue; }
      const note = [error.message, error.draft?.approval_url].filter(Boolean).join(" ");
      await env.DB.prepare("UPDATE letters SET status = 'held', note = ? WHERE id = ?").bind(note, id).run();
      console.warn(id, "held:", note);
    }
  }
}

export default {
  scheduled: (_event, env) => mailWaiting(env),

  /** MailmanAPI calls /mail-events at every step: printed, mailed, delivered, returned. */
  async fetch(request, env) {
    if (request.method !== "POST" || new URL(request.url).pathname !== "/mail-events") return new Response("Not found", { status: 404 });
    let event;
    try {
      event = verifyWebhook(await request.text(), request.headers, env.MAILMANAPI_WEBHOOK_SECRET ?? "");
    } catch {
      return new Response("Bad signature", { status: 400 });
    }
    if ("reference" in event.data) {
      const { id, state, tracking_number } = event.data;
      await env.DB.prepare("UPDATE letters SET status = ?, tracking_number = ? WHERE mail_id = ?").bind(state, tracking_number, id).run();
    }
    return new Response(null, { status: 204 });
  },
} satisfies ExportedHandler<Env>;
