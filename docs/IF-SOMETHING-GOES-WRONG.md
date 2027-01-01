# If something goes wrong: what to do first

Written 28 Dec 2026, from current guidance (sources at the end). One page, plain steps.
If the website is down on registration day, use `docs/REGISTRATION-DAY-PLAN.md` instead.
Never write a real player's name, phone or ID in this file, in GitHub or in a chat with Claude.

## 1. Someone is worried about a child, or a child tells you something

1. **In danger now:** call **999**. Stay with the child, with another adult near.
2. Listen. Do not promise to keep it secret, and do not question the child in detail.
3. Write down the same day, in the child's own words: what was said, who, when, where. Keep the note private.
4. Tell the parent or guardian, unless the worry is about them. Then call the **Child Helpline, 1098** (day and night) for advice.
5. Keep the adult it is about away from young players until it is clear. Do not investigate or confront them alone.
6. **A sexual picture of a child:** do not save, forward or screenshot it. Note the link and account, and call the police.
7. **Online harassment of a girl or woman:** Police Cyber Support for Women, **01320000888**, cybersupport.women@police.gov.bd.

## 2. Player data was lost, or seen by the wrong person

| When | What to do |
| --- | --- |
| First hour | Stop it: change the password, and log out other devices, of the account that was used. If a key leaked, make a new one (`docs/SECURITY.md`, "If something goes wrong"). Do not delete logs or emails. |
| First hour | Write down the time, what happened, which data and about how many players. Tell Claude in a chat, without names. |
| Same day | If it could hurt someone (ID photo, phone number, date of birth, anything about a child): email those players, and the parent if they are under 18. Say what happened, which data, what we did and what they should do. |
| Same day | Report it. The Personal Data Protection Act 2026, section 20, says to tell the National Data Management Authority if serious harm is likely. The rules on how and how fast are not out yet (checked 28 Dec 2026), so do it at once and keep a copy. |
| After | Write what changed so it cannot happen again. |

**Email to send:** "We are writing because some of your Obsidian Cup data may have been seen by someone who should not
see it. What happened: [one sentence, with the date]. The data: [list]. What we did: [list]. What to do now: [for example,
change your password and be careful with calls or messages about this]. We are sorry. Questions: reply to this email."

## 3. The organiser's phone is lost or stolen

1. From another device, change the Gmail password first: every other account can be reset through it. Then log out the lost phone (Google Account → Security → Your devices).
2. **Supabase:** choose "Authenticate using a recovery code" at log in, then add the new phone before removing the old one.
3. **Organiser page:** the reset is at the top of `supabase/migrations/006_admin_two_step.sql`. It needs Supabase, so do step 2 first.
4. **GitHub, Vercel and Instagram:** use their recovery codes.
5. **bKash:** call **16247** and ask them to block the account.

This only works if the recovery codes were saved **before** the phone was lost, in a place that is not that phone.

## 4. A payment looks wrong

- **The only proof is your own bKash app.** SMS messages and screenshots are easy to fake.
- Match three things: the transaction ID, the amount that really came, and the date.
- Not there? Press "Not found". The team gets an email and time to correct it. Do not argue in messages.
- "I sent it by mistake, send it back": never send money back from a phone call or message. Check the bKash app first, and refund only
  to the number the payment came from.
- bKash never asks for a PIN or a code. Anyone who does is a thief: hang up and call **16247** yourself.
- The same transaction ID sent by two teams: the site refuses the second. Ask both captains for the time and the last 4 digits of the number.

## 5. Data was deleted, or the database is broken

1. Stop: do not run more SQL. Tell Claude what happened and when.
2. **The nightly copy** (since file 047 was run): every night a locked file goes to the organisers' Gmail, "Obsidian Cup backup";
   the newest 14 are kept. It opens only with the backup password written down that day. How to put data back:
   `supabase/restore/README.md`. The file from the organiser page ("Download full backup") is a second copy.
3. Photos are not in any backup. Players would add theirs again.

**When to download one yourself as well:** the evening before registration opens, on each payment deadline, and the day
team lists lock. Keep it only in the organiser Google Drive, never on WhatsApp, and delete copies older than 3 months.

## 6. Someone writes about a security problem

Thank them, ask for the details by email, do not discuss it in public, and open a chat with Claude the same day.

## Sources (read 28 Dec 2026)

- Personal Data Protection Act 2026: https://bdlaws.minlaw.gov.bd/act-details-1692.html, and what is in force:
  https://bdadvocacy.com/legal-updates/personal-data-protection-act-2026-in-force/
- Child safety at sports events: https://sport.nspcc.org.uk/news-and-blogs/2026-06-safer-community-events-dont-happen-by-chance/
  and pictures: https://sport.nspcc.org.uk/help-and-advice/topics/photographing-and-filming-children-in-sport/
- Child Helpline 1098: https://childhelplineinternational.org/bangladesh-bangladesh-child-helpline-1098/
- Police Cyber Support for Women: https://police.portal.gov.bd/site/page/e0c99d75-d7fc-4ccd-9023-a69df169c483
- bKash: https://www.bkash.com/en/help/avoid-fraud
- Supabase backups: https://supabase.com/docs/guides/platform/backups and lost phone:
  https://supabase.com/docs/guides/troubleshooting/lost-accessforgot-the-mfa-device-nAPT-7
