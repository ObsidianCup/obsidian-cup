# Registration day: what to do if something breaks

Written 14 Dec 2026 (perfection plan B1.9). One page to keep open on registration day.
Bangla posts below are Claude drafts: the owner reads them once before using them.

## The rule that never changes

**Payment gets the place; registering early does not.** There is no limit on teams (owner, 28 Dec). The payment time comes from the database (when the
transaction ID was saved), never from Instagram messages or screenshots. If the site is down,
nobody loses anything, so there is no need to take payments by DM.

## Before the day (one week ahead)

1. Supabase: switch to Pro for the registration month (no pausing, daily backups), or at least
   open the project the day before so it is awake.
2. Do the full dry run (perfection plan B1.1) on a phone: sign up, team, payment, confirm.
3. Check the official bKash number on the Season 5 event in Tournaments.
4. Save this page and the two posts below in Instagram drafts on both accounts.
5. Make sure a second organiser can log in to the organiser page.

## If the site or database is down

| Minute | What to do |
| --- | --- |
| 0 | Open https://obsidiancup.vercel.app on a phone with mobile data (not Wi-Fi) to be sure it is really down. |
| 2 | Check status.supabase.com and vercel-status.com. If one shows a problem, it is on their side: wait. |
| 5 | Post "Short delay" (below) as a story on @obsidian.volleyball (and @obsidian.futsal if futsal is open). |
| 15 | Still down: message Claude with what you see (screenshot). Do not change settings in a hurry. |
| 60 | Still down: post "New opening time" with a time at least 2 hours later, so it is fair for everyone. |

**Never** take payments by DM or bKash send-money without a transaction ID on the site.
If someone already paid while the site was down, they enter the transaction ID when it is back;
the organiser page shows the time it was saved.

## Ready posts

**Short delay**

- EN: "Registration is taking a short break: the website is having trouble. Nothing is lost and
  no places are given out until it is back. We'll post here the moment it works again."
- BN: "রেজিস্ট্রেশন কিছুক্ষণের জন্য বন্ধ: ওয়েবসাইটে সমস্যা চলছে। কোনো তথ্য হারাবে না, আর সাইট
  ঠিক না হওয়া পর্যন্ত কোনো দলকে জায়গা দেওয়া হবে না। ঠিক হলেই এখানে জানানো হবে।"

**New opening time**

- EN: "Registration now opens at [TIME], [DATE]. Every team that pays on the website by
  the deadline gets a place, exactly as before. Accounts made earlier still work."
- BN: "রেজিস্ট্রেশন খুলবে [তারিখ], [সময়]-এ। আগের নিয়মই থাকছে: শেষ সময়ের মধ্যে ওয়েবসাইটে
  পেমেন্ট করলেই জায়গা মিলবে। আগে খোলা অ্যাকাউন্ট দিয়েই চলবে।"

## Who checks what

| Who | Checks |
| --- | --- |
| Owner | Instagram messages, the organiser page Payments tab, bKash statement |
| Second organiser | Organiser page: new teams and ID checks, so the queue keeps moving |
| Claude (in chat) | Anything technical; the owner sends screenshots |

## After the day

- Compare bKash statement with the Payments tab (every transaction ID matched once).
- Note what went wrong here, with the date, for the next season.
