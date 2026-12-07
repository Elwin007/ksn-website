# KSN Events website

Static website built from the KSN Events design (plain HTML, CSS and JavaScript, no build step).

## Pages
| File | Page |
|---|---|
| `index.html` | Home: banners, upcoming events with date and category filters, organizer call-to-action, footer |
| `event.html?id=…` | Event details: info, description, map, organizer, ticket tiers with quantity picker |
| `checkout.html?id=…&regular=2` | Checkout: buyer details, ticket holder names (when buying 2+), MTN MoMo / Airtel Money / card, order summary, then every ticket on screen, each with its own **Download PDF** button (one ticket = one PDF file, no combined file); once email is connected the buyer gets one PDF attachment per ticket |
| `scan.html` | Organizer **Scan tickets**: pick the event, scan QR codes with the phone/laptop camera (or type the ticket code). Shows **APPROVED — WELCOME!**, **ALREADY USED** (with the first check-in time), **NOT VALID — FAKE TICKET**, **WRONG EVENT** or **NOT YOUR EVENT**, plus "X of Y checked in" and recent scans |
| `login.html` (`#signup` for sign up) | Organizer log in / sign up |
| `overview.html` | Organizer Overview (analytics): total sales, customers and tickets sold for a chosen date range |
| `profile.html` | Organizer Profile (from the account menu): cover and profile photos, editable account info, public link, about section, Balance (all ticket sales, cashed out to mobile money) |
| `settings.html` | Organizer Settings (from the account menu): Account tab (Edit → Profile page with its edit form open; Delete My Account with an "I understand" check) and Security tab (change password); `#security` opens that tab |
| `events.html` | Organizer Events list: table of the organizer's events with view, copy-link and delete actions, refresh, + to create, pagination |
| `host.html?u=username` | Public organizer profile (opened from "Organized by" on an event page): cover, photo, name, @username, bio, Events hosted / Upcoming counts, Follow + Share, Upcoming events (cards with countdown) and Ended Events (same cards, black and white, "Event ended"). Hidden events are not shown |
| `preview.html?id=…` | Organizer event preview (dashboard page, not the public ticket page): opens after Publish / Save changes, shows flyer, details, description and each ticket type's price / tickets / sold / left, with **Edit again** and **Done** (back to Events) |
| `organizer.html` | Organizer Create event: flyer upload, name, from/to date and time, location, description, category, ticket options (free switch, price, quantity, type, description, sales end) |

## Owner (admin) dashboard
`admin.html` (not linked from the site — bookmark it). It opens only with the one fixed owner password, the same on every device.
Only a salted PBKDF2 fingerprint of it is in the code (`OWNER` in `admin.html`), never the password itself. After 5 wrong tries
the sign-in locks for 15 minutes on that device. To change the password, make a new salt + hash and replace `OWNER`.
**Email approval:** once `ownerLoginEndpoint` is set (supabase/SETUP.md section 8), the right password sends an email to
the owner email (`OWNER_EMAIL` secret in Supabase) with **Allow** / **Deny**; the dashboard opens only after **Allow** (10 minutes to answer).
If you change the password, also update `OWNER_PW_SALT` / `OWNER_PW_HASH` in the `owner-login` function.
Sections: **Overview** (sales, orders, tickets, organizers, live events, sales by event), **All sales** (every ticket sale, newest first, with search),
**All events** (hide/show any event on the public site, delete organizer-created events) and **Organizers** (every
registered organizer with search; **View info** opens their account details, bio, sales, events and cash-outs).

## Organizer accounts
Only organizers who signed up can log in (wrong email/phone → "No account found"; duplicate email or phone at sign-up is
refused). Accounts are kept in the `ksn-accounts` list (in the browser for now; moves to the online database once Supabase is connected).

**Organizer info is kept correct everywhere.** `KSN.repairOrganizerData()` (js/common.js) runs on every page load and on
every save. It tidies emails and usernames, makes the brand match the username, and keeps the signed-in copy,
the events' organizer name and the cash-outs in step with the account. It never deletes anything. Open pages
in other tabs refresh on their own. Problems it can't fix are listed by `KSN.auditOrganizers()` and shown as
⚠ issues in Owner dashboard → Organizers → View info: shared email/phone, non-Gmail email, missing phone,
and events whose account was deleted. The same rules are enforced in the database by `supabase/schema.sql`, section 2b.

**Deleting removes it everywhere.** `KSN.deleteEvents()` and `KSN.deleteAccountEverywhere()` (js/common.js) are used by
every delete button (organizer Events page, Settings → Delete My Account, owner dashboard). Deleting an **event** also
removes its ticket sales and its "hidden" flag. Deleting an **account** also removes all their events (and those
events' sales), their cash-out requests and their notification state, and signs them out. Pages already open in
other tabs update straight away. The database does the same with `on delete cascade` (`supabase/schema.sql`).

## Tickets (PDF, QR code, one ticket per person)
- **Every ticket is separate.** Buying 3 tickets makes 3 tickets, each with its own code (`KSN-XXXX-XXXX`), its own QR
  code and its own holder name. The buyer can type a name for each one; empty ones get a code name (`Guest 2`, `Guest 3`…).
- **One PDF per ticket.** Tickets are downloaded one by one: each ticket has its own **Download PDF** button and file
  (e.g. `KSN-ticket-2-of-3-Elise-Uwase-KSN-7F3K-92QX.pdf`), so each guest gets only their own ticket. There is no combined file.
- **Scanning the QR shows the ticket buyer's information.** Any phone camera shows the holder's name, who bought it,
  the phone (hidden in the middle, e.g. `078***0088`), event, date, venue, ticket type, "2 of 3" and the code.
  The organizer's **Scan tickets** page shows the full details: name, bought by, full phone, email, ticket, price, order and event.
- **The QR code can't be faked.** Every line on it is signed (HMAC-SHA256). Changing anything (name, Regular → VIP,
  "2 of 3", venue…) or making up a code breaks the signature and the scanner says **NOT VALID — FAKE TICKET**.
- **Hard to copy.** Each ticket has its own security background: fine wavy lines and tiny repeated text with its code
  and holder name, made from the ticket code, so pasting another QR, name or code over it shows. A copy is useless anyway:
  each code is let in only once. The ticket pictures on the website can't be right-clicked / saved; tickets are given only as the PDF.
- **Locked PDF.** It opens without a password and can be printed, but editing, copying and taking parts out are switched off
  (random owner password that is never stored). The ticket is a flat picture inside, so there is no text to edit.
- **Valid once.** The first scan marks the ticket used; every later scan shows **ALREADY USED** and when it was first scanned.
- **Email:** each ticket is sent as its own PDF attachment to the buyer's email by `supabase/functions/send-tickets` (Resend). Set it up with
  `supabase/SETUP.md` section 6, then put the function URL in `ticketEmailEndpoint` in `js/data.js`. Until then the
  buyer sees "Email delivery is not switched on yet — please download your tickets (PDF) below".
- Libraries (loaded only when needed): qrcode-generator 1.4.4, jsPDF 2.5.1, jsQR 1.4.0.

**Limits until Supabase is connected:** the signing key (`ticketKey` in `js/data.js`) is in the website, so it is
demo-level only. Move signing and checking to the server (SETUP.md section 7) before real sales. "Already used" is
remembered on the scanning device, so use **one** scanning phone per event until check-ins are saved in the database.
No file can stop a screenshot or a photo, and the PDF lock is respected by normal PDF apps but can be removed with
special tools. What really protects the tickets is the signed, one-time QR code.

## Google sign-in ("Continue with Google")
The button on `login.html` signs organizers in with their Gmail:
- **Gmail that already has a KSN account** → logged straight in.
- **New Gmail** → the sign-up form opens with name and Gmail filled in; they choose a username and add a phone number
  (password optional). They can set a password later in Settings → Security.
- Only verified `@gmail.com` addresses are accepted, the same rule as normal sign-up.

It needs a free **Google OAuth Client ID** (one-time setup, done by you in your Google account):
1. Open https://console.cloud.google.com/ and create a project (e.g. "KSN Events").
2. **APIs & Services → OAuth consent screen**: choose *External*, app name "KSN Events", your support email, then save.
   Add the scopes `openid`, `email`, `profile`. While the app is in *Testing*, add the Gmail accounts that may sign in
   as test users (or click *Publish app* to open it to everyone).
3. **APIs & Services → Credentials → Create credentials → OAuth client ID** → type *Web application*.
   Under **Authorized JavaScript origins** add `http://localhost:8080` (and later your real site, e.g. `https://ksn.events`).
4. Copy the **Client ID** (ends with `.apps.googleusercontent.com`) into `googleClientId` in `js/data.js`.
   The Client ID is public — it is safe in the website. Never put the *Client secret* in the website.

When Supabase is connected, switch this to Supabase's Google provider so the login is checked on the server.

## Editing content
- **Events:** there are no built-in events — organizers create them in their dashboard.
- **Service fee, categories, contact and social links:** `js/data.js`
- **Home banners:** `SITE.banners` in `js/data.js` (add more and the slider arrows/dots appear)
- **Colours and styles:** `css/style.css`
- Past events are hidden automatically.

## Preview locally
```powershell
powershell -ExecutionPolicy Bypass -File serve.ps1
```
Then open http://localhost:8080/

## Before going live (front end only right now)
- **The owner dashboard and all data live in each visitor's browser.** Organizers, events, orders and payouts are not shared between devices until a real database + server is added, and the owner password must then be checked on the server.
- **Cash out is simulated.** The Balance card records a request in the browser; connect the payment provider's payout API in `profile.html` (see the comment above `balances()`).
- **Payments are simulated.** Connect MTN MoMo, Airtel Money and a card provider in `checkout.html` (see the `TODO`).
- **Organizer accounts, published events and orders (shown on the Overview) are kept in the visitor's browser only.** A backend (database + login) is needed so events show to everyone and tickets/orders are recorded.
- **Ticket emails** need the `send-tickets` function + Resend (see Tickets above). SMS delivery and the dashboard sections marked "coming soon" need the backend too.
- **Ticket signing and check-ins** must move to the server before real sales (see Tickets above).
- **Google sign-in works in the browser now** (see above), but like the other accounts it is only checked in the browser until Supabase is connected.
