# How the site's Bangla is written (owner's decisions, 18 to 19 Nov 2026)

Use this for every Bangla line on the site. Owner's own words in quotes.

1. **Style: like Prothom Alo sports.** Bangla sentences; everyday English words written in
   Bangla letters (টুর্নামেন্ট, চ্যাম্পিয়ন, রানার্সআপ, ভেন্যু, স্টল পার্টনার). Season = আসর
   (৪র্থ আসর). Team names, brand names (Obsidian Cup, Obsidian Volleyball Cup), partner
   names and @handles stay in English letters. Bangla digits for numbers and dates.
2. **No pronouns.** "make the tense or the POV in a way that doesn't use any pronouns":
   no আপনি, তুমি, আমরা, আমাদের. Use impersonal forms (যাবে, হবে, লাগবে), noun phrases, or a
   plain verb (খুলুন) for buttons.
3. **The idea, not the words.** "It doesn't have to be the same thing everywhere, just the
   right idea." What is classy in English can be cringe in Bangla: "our air we breathe"
   is energising in English but cringe in Bangla; "fragrance partner" is classy, but
   সুগন্ধি পার্টনার sounds cheap ("chapri") → ফ্র্যাগ্রান্স পার্টনার. Drop poetic English
   taglines rather than translating them word for word.
4. **Spoken, not textbook** (from the owner's bangla-spoken-voice skill): এটা not এটি; no
   stiff joining words (অর্থাৎ, এক্ষেত্রে, প্রকৃতপক্ষে, বাস্তবে); short sentences that sound
   natural said aloud; standard spoken Bangla, not dialect (no বানাইলেন). The skill's
   video rules (hooks, camera, one lesson per reel) do not apply to the website.

## Learned from real Bangla (28 Dec 2026)

The owner: "everything u have is like very literal and you know that literal translations arent always correct".
Read before writing: the Personal Data Protection Act (bdlaws.minlaw.gov.bd, act 1692), the government primary-school
football policy 2026, bKash terms, an icddr,b research release, Prothom Alo sport.

5. **Drop the pronoun, keep the verb.** "No pronouns" never meant a passive. Bangla shows the person in the verb.
   - no: কোন কোন খেলা খেলা হয়? জেলা দলে কি খেলা হয়েছে?
   - yes: কোন খেলা খেলেন? জেলা বা বিভাগীয় দলে কখনো খেলেছেন?
6. **Condition or time first, result last. One fact in one sentence.** Official policy writes: "নির্ধারিত সময়ে মাঠে উপস্থিত
   না হলে ১৫ মিনিট অপেক্ষার পর প্রতিপক্ষকে বিজয়ী ঘোষণা করা হবে". No semicolon chains, no English-style colon after half a
   sentence, no যেখানে / যা / যারা clause hanging at the end.
   - no: ছবি লাগবে, যাতে ম্যাচের দিন চেহারা মেলানো যায়।  yes: ছবি লাগবে। ম্যাচের দিন ওই ছবি দেখেই চেহারা মেলানো হবে।
7. **Say what happens, not the English image.** Place released: জায়গা বাতিল (not জায়গা ছেড়ে দেওয়া হয়েছে). Players are freed:
   খেলোয়াড়েরা অন্য দলে যোগ দিতে পারবেন (not মুক্ত হবে). Team confirmed: দলের জায়গা নিশ্চিত (not দল নিশ্চিত). Verified:
   যাচাই হয়েছে (not যাচাইকৃত). Waiting for a check: যাচাই বাকি. Not X: নয় / নন (not a sentence ending in না).
8. **One word for one thing.** রেজিস্ট্রেশন (নিবন্ধন only in জন্ম নিবন্ধন) · এন্ট্রি ফি · লেট ফি · ট্রানজেকশন আইডি · লেভেল ·
   জেন্ডার · আইডি · সেভ · রানার্সআপ · আন্তস্কুল · অনূর্ধ্ব-১৯ · উন্মুক্ত বিভাগ · অধিনায়ক, সহ-অধিনায়ক · মা-বাবা বা অভিভাবক ·
   প্লেয়ার অ্যাকাউন্ট, প্লেয়ার কোড. bKash and Instagram stay in English letters. Players get respectful verbs (খেলেন, পারবেন).
9. **Legal text:** new laws are in সাধু ভাষা; do not copy that. Take the shape: one condition per sentence, and the usual words
   (সম্মতি প্রত্যাহার, আইনগত বাধ্যবাধকতা, কার্যকর হবে). Meaning, numbers and dates must match the English exactly.

Tools: `docs/translation/site-text.json` (English + Bangla per line), then
`python3 scripts/build_bn.py`. Find English left on a page in Bangla mode:
`node scripts/site-tests/bn-gaps.js [/page]` (site served on localhost:8765).
Some Bangla also lives in `js/lang.js` (TRANSLATIONS.bn) and `js/oc-accounts.js` (OC_TEXT.bn).
