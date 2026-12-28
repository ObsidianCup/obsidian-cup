/* ============================================
   OBSIDIAN CUP — Site Configuration
   ============================================
   Edit this file to control the site.
   No coding knowledge needed!
   ============================================ */

const SITE_CONFIG = {

  // ---- SEASON TOGGLES ----
  tournamentActive: false,
  // true = Season 5 registration is open: "Register" appears in the menu, and the
  // home page and the registration page say it is open and link to "Start a team".
  // Turn it on together with "Open for registration" on the organiser page.
  registrationOpen: false,
  // The day registration opened ("2027-01-05"). Accounts made before it keep the
  // "Founding player" badge. Empty = it has not opened yet, so everyone has it.
  foundingUntil: "",
  rulesVisible: true,   // shown in the menu since 14 Dec 2026 (owner: "do whatever is best")

  // ---- CURRENT SEASON INFO ----
  currentSeasonName: "Obsidian Volleyball Cup Season 4",
  currentSeasonDates: "Completed in 2026",
  currentVenue: "Dhaka, Bangladesh",
  announcementText: "The girls' Obsidian Futsal Cup and Volleyball Cup Season 4 are complete. Thank you to everyone who showed up.",

  // ---- PLAYER STORIES ----
  // The three "Anonymous Player" quotes on the Player stories page stay hidden
  // until the organiser confirms they are real players' words.
  showPlayerQuotes: false,

  // ---- REGISTRATION FORMS ----
  formInterschool: "https://obsidiancup.fillout.com/ovscinterboys",
  formBoysOpenAge: "https://obsidiancup.fillout.com/ovscboys",
  formGirlsOpenAge: "https://obsidiancup.fillout.com/ovscgirls",

  // ---- CONTACT ----
  // Two Instagram accounts since Nov 2026. instagramUrl is the volleyball one
  // (used by the volleyball fixtures and registration pages).
  instagramUrl: "https://www.instagram.com/obsidian.volleyball/",
  instagramVolleyballUrl: "https://www.instagram.com/obsidian.volleyball/",
  instagramFutsalUrl: "https://www.instagram.com/obsidian.futsal/",
  facebookUrl: "https://www.facebook.com/share/1Cb8jWH5Gy/",
  contactEmail: "obsidiancup.official@gmail.com",

  // ---- BKASH ----
  // How players pay the official number. "send" = Send Money (a personal account).
  // "payment" = Payment (a Personal Retail or merchant account: Send Money does not
  // reach those). The picture guide in My account -> Team follows this.
  bkashWay: "send",

  // ---- MOTION ----
  // "calm" or "showy" is set in js/motion-boot.js (MOTION_DEFAULT), because it
  // has to be read before the page is drawn. Preview the other mode on any
  // page by adding ?motion=showy or ?motion=calm to the address.

  // ---- VISITOR COUNTING (Google Analytics) ----
  // false = the site sets no cookies and sends nothing to Google.
  // Before turning this on, the Privacy notice must mention it and visitors
  // must be asked first (a cookie choice); ask Claude to build that.
  analyticsEnabled: false,
  analyticsId: "G-C1KZSFD68V",

  // ---- PLAYER ACCOUNTS ----
  // accountsEnabled: true shows "Log in" in the menu and the Privacy/Terms
  // links in the footer. Keep false until accounts are tested and launched.
  accountsEnabled: true,   // public since 16 Nov 2026 (owner: players can make their accounts now)
  // googleLogin: true shows "Continue with Google" (after Google is set up in Supabase).
  googleLogin: true,
  // Cloudflare Turnstile anti-bot check on sign-up, log in and password reset.
  // The SITE key is public and safe here; the SECRET key goes only into
  // Supabase (Authentication → Attack Protection). Empty = check switched off.
  turnstileSiteKey: "0x4AAAAAAFvpOwrq1WUxJns0",
  // Public connection details. These are safe to publish: the database's
  // security rules decide what each visitor can see. NEVER put the secret
  // or service_role key here.
  supabaseUrl: "https://mpxcoipozjnqkjwtondm.supabase.co",
  supabasePublishableKey: "sb_publishable_c7sEaeZLAQ_aZI0zhfjQ6w_Z-D6Z5wV",

};
