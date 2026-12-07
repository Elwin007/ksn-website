/*
 * KSN Events — site data.
 * Site settings. Events are created by organizers in their dashboard (none are built in).
 *
 * Event fields (as stored for organizer-created events):
 *   id        short url name, used in event.html?id=...
 *   date      YYYY-MM-DD   start / end  "19:00" (24h)
 *   cat       one of SITE.categories
 *   poster    optional image path (e.g. "assets/posters/jazz.jpg"); without one the card uses `color`
 *   tiers     [{ id, name, price, note }]
 */
window.SITE = {
  name: 'KSN Events',
  domain: 'ksn.events',
  currency: 'RWF',
  serviceFee: 0,              // flat fee per order in RWF — set your fee here (0 hides the line)
  maxPerTier: 10,
  categories: ['Concerts', 'Parties', 'Festivals', 'Sports', 'Comedy'],
  /* "Continue with Google": paste your Google OAuth Client ID here (looks like 1234-abc.apps.googleusercontent.com).
     How to get it: see "Google sign-in" in README.md. Empty = the button explains that it is not set up yet. */
  googleClientId: '251703219078-9ncrfvfv5d97dou34dj34ql2v24n15tv.apps.googleusercontent.com',
  /* Tickets: every ticket's QR code carries a digital signature made with this key, so a made-up or
     edited ticket fails at the door. DEMO KEY: anyone who reads the website code can see it. When Supabase
     is connected, signing moves to the server (supabase/functions/send-tickets) and this key is removed. */
  ticketKey: 'ksn-demo-key-7Q2xV9mPz4Lk8RtW3nYb',
  /* Email: the address of the "send-tickets" function (Supabase Edge Function using Resend).
     Empty = not connected yet: buyers download their PDF tickets instead. See supabase/SETUP.md. */
  ticketEmailEndpoint: '',
  /* Owner login email approval: the address of the "owner-login" function (Supabase Edge Function using Resend).
     Empty = not connected yet: the owner password alone opens admin.html. See supabase/SETUP.md section 8. */
  ownerLoginEndpoint: 'https://ekiocwvfqujlswlggltg.supabase.co/functions/v1/owner-login',
  contact: {
    phone: '+25078660088',
    whatsapp: '250786650088',
    email: 'kigalishadesnight@gmail.com',
    instagram: 'https://www.instagram.com/ksn.events',
    facebook: 'https://www.facebook.com/ksn.event',
    tiktok: 'https://www.tiktok.com/@ksn.event',
    youtube: 'https://youtube.com/@ksn.events'
  },
  banners: [
    { src: 'assets/banner-hero.jpg', alt: 'KSN – Engineered Experiences. A crowd at a KSN event.' }   // add href: '…' to make a banner clickable
  ]
};

/* No built-in events: every event on the site is created by an organizer in their dashboard. */
window.EVENTS = [];
