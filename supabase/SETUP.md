# Connect KSN Events to an online database (Supabase)

This takes about 10 minutes. You only do it once.

## 1. Create a free Supabase account and project
1. Go to **https://supabase.com** and click **Start your project**. Sign up (GitHub or email).
2. Click **New project**.
   - **Name:** `ksn-events`
   - **Database password:** click *Generate a password* and **save it somewhere safe** (you will rarely need it — never send it to anyone).
   - **Region:** choose the one closest to Rwanda that is offered (for example *Central EU (Frankfurt)*).
   - Plan: **Free**.
3. Click **Create new project** and wait 1–2 minutes until it says the project is ready.

## 2. Create the tables (copy and paste one file)
1. In the left menu click **SQL Editor** → **New query**.
2. Open the file `site/supabase/schema.sql`, select everything, copy, and paste it into the editor.
3. Click **Run**. You should see *Success. No rows returned*.

## 3. Email login settings
1. Left menu → **Authentication** → **Sign In / Providers** → make sure **Email** is enabled.
2. While testing, you can turn **off** "Confirm email" so new organizers can log in straight away.
   (Turn it back on before launch so only real email addresses can sign up.)

## 4. Send me two values
Left menu → **Project Settings** (gear) → **API** (or **Data API**). Copy:
- **Project URL** — looks like `https://abcdefghijk.supabase.co`
- **anon / public key** — a long text starting with `eyJ...` (it may be labelled *Publishable key*)

These two are designed to be public (they go inside the website), so it is fine to paste them in the chat.

> ⚠️ **Never** share the **service_role** / *secret* key or your database password — not with me, not with anyone, and never put them in the website.

## 5. Make yourself the owner (after the site is connected)
1. Sign up on the website's organizer sign-up page with **your own email**.
2. In Supabase → **SQL Editor** → **New query**, run (put your email in):
   ```sql
   update public.profiles set role = 'owner' where email = 'YOUR-EMAIL-HERE';
   ```
3. Open `admin.html` and log in with that same email and password.

## 6. Email the tickets (PDF) to buyers
Buyers get a PDF with every ticket (one page per ticket, each with its own QR code).
To also **email** it to them automatically:

1. Create a free account at **resend.com**, add your domain (e.g. `ksn.events`) and verify it, then create an **API key**.
2. In Supabase: **Project Settings → Edge Functions → Secrets** add
   - `RESEND_API_KEY` = your Resend key (keep it secret — never paste it in the website or in chat)
   - `TICKETS_FROM` = `KSN Events <tickets@ksn.events>`
3. Deploy the function in `supabase/functions/send-tickets` (`supabase functions deploy send-tickets --no-verify-jwt`).
4. Put its address in `js/data.js` → `ticketEmailEndpoint`
   (e.g. `https://YOUR-PROJECT.supabase.co/functions/v1/send-tickets`).

Until then the ticket page says email is not switched on and buyers download the PDF.

## 7. Ticket security (QR codes)
Each QR code carries a digital signature. Right now the signing key is in `js/data.js` (`ticketKey`) — fine
for testing, but anyone who reads the website code could see it. When the database is connected:
- tickets are signed **on the server** (the key lives only in Supabase secrets), and
- check-ins are saved in the database, so a ticket scanned once is refused on **every** scanning phone
  (today "already used" is remembered on the phone that scanned it).
## 8. Owner login: Allow / Deny email
After the owner password is entered on `admin.html`, an email goes to the owner email (the `OWNER_EMAIL` secret) with
**Allow** and **Deny** buttons. The dashboard opens only after you tap **Allow** (within 10 minutes).
**Deny**, or no answer, refuses the login.

1. **SQL Editor → New query:** paste `supabase/owner-login.sql` and click **Run**.
2. **Resend** (resend.com): sign up with the email that should get the Allow / Deny emails, and create an API key.
   - Quick start: without a verified domain, Resend can only send to the email you signed up with —
     that is exactly the owner email, so it works straight away.
   - Better (also needed for ticket emails): add and verify `ksn.events` in Resend (DNS records at Namecheap),
     then add the secret `OWNER_FROM` = `KSN Events <security@ksn.events>`.
3. **Project Settings → Edge Functions → Secrets:** add
   - `RESEND_API_KEY` = your Resend key (secret — never in the website or chat)
   - `OWNER_EMAIL` = that same email (kept only in Supabase, never in the website)
4. **Edge Functions → Deploy a new function → Via editor:** name it `owner-login`, paste
   `supabase/functions/owner-login/index.ts`, turn **off** "Verify JWT", and deploy.
   (Or with the CLI: `supabase functions deploy owner-login --no-verify-jwt`.)
5. Put the function address in `js/data.js` → `ownerLoginEndpoint`
   (e.g. `https://YOUR-PROJECT.supabase.co/functions/v1/owner-login`). Until then the password alone opens the dashboard.
