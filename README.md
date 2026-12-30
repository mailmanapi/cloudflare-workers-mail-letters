# Mail letters from a Cloudflare Worker

Your system puts letters in a D1 table. Once a day the Worker mails the new ones by US mail, and writes back what became of each.

```bash
git clone https://github.com/mailmanapi/cloudflare-workers-mail-letters && cd cloudflare-workers-mail-letters && npm install && npm run letter
```

That runs it on your machine with a free test key. One letter goes out, and one with a blank left in it is held. There's no account to make,
at Cloudflare or with us, and nothing is printed or charged.

| File | What it does |
| --- | --- |
| `migrations/0001_letters.sql` | The table: your number for the letter, the address and the text |
| `src/index.ts` | `scheduled` mails the waiting letters. `/mail-events` hears when one is printed, mailed, delivered or returned |
| `wrangler.jsonc` | When it runs: every day at 14:00 UTC |

## Put it online

```bash
npx wrangler d1 create mail-letters        # put the ID it prints into wrangler.jsonc
npx wrangler secret put MAILMANAPI_KEY
npm run deploy
```

Then add `https://YOUR-WORKER/mail-events` under [Webhooks](https://mailmanapi.com/account/webhooks), and put the secret it shows into
`npx wrangler secret put MAILMANAPI_WEBHOOK_SECRET`. A test key works here too, so you can run the whole thing before any letter is real.

## Mail real letters

1. Make an account at [mailmanapi.com](https://mailmanapi.com/account) and add funds.
2. Create a live key and choose "My program" under "Who approves each letter?", with a monthly cap.
3. Give it to the Worker: `npx wrangler secret put MAILMANAPI_KEY`.
4. Put your return address in `src/index.ts`.

One page by First-Class is $1.49 with postage, and there's no monthly fee: [all prices](https://mailmanapi.com/rates).
You can cancel a letter for 30 minutes after it's sent.

## What keeps it safe

- **Once.** Each letter goes out under your own number for it. Send the same one again and it's still mailed and charged once.
- **Held, not mailed.** If USPS doesn't know the address, or a blank like `[Name]` is still in the text, the letter waits as a draft and you get
  a link to look at it.
- **A price limit.** `max_total_cents` stops a letter that would cost more than you expect.

The API: [mailmanapi.com/developers/api](https://mailmanapi.com/developers/api). MailmanAPI prints the letter, puts it in an envelope and hands it to
USPS. US addresses only.
