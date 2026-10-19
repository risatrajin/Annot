# Annot — ফুল হিস্ট্রি ও আইডিয়া প্রম্পট (Cursor-এ মুভ করার জন্য)

এই ফাইলটা তিন ভাগে: **(১)** আইডিয়া ও প্রম্পট, **(২)** প্রজেক্টের পুরো
ইতিহাস, **(৩)** এখনকার অবস্থা + Cursor-এ কী করতে হবে।

---

## ১. আইডিয়া

### এক বাক্যে

লাইভ প্রোটোটাইপ রিভিউ করার Chrome extension (MV3) — পেজে হোভার করলে কার্সরের
নিচের সেকশন হাইলাইট হয়, ক্লিক করলে ছোট ফর্ম খোলে, অ্যানোটেশনগুলো ডান পাশের
প্যানেলে জমা হয়, আর পুরো রিভিউ একটা PDF হয়ে বের হয়। কোনো সার্ভার নেই, কোনো
অ্যানালিটিক্স নেই, সব ব্রাউজারেই থাকে।

### মূল আইডিয়া প্রম্পট (যা দিয়ে প্রজেক্ট শুরু হয়েছিল)

প্রথম কমিটের (`3c59934`) CLAUDE.md-এর ওপেনিং — তখন নাম ছিল **BMQ**, গন্তব্য
ছিল শুধু Asana:

> BMQ is a Chrome extension (Manifest V3) for reviewing live prototypes. A
> reviewer hovers a page, the section under the cursor highlights, a click opens
> a small form (title, description, labels), notes collect in a right-side
> panel, and one button sends the batch to Asana: one parent task per prototype
> domain, one subtask per note, cropped screenshot attached, labels as Asana
> tags. No backend. Each reviewer connects with their own Asana account; nothing
> is stored outside the reviewer's browser.
>
> `extension/` is a working starter. Treat it as the reference for behavior and
> design, then harden it to production quality following this file.

এর সাথে ছিল পাঁচটা **non-negotiable** (সার্ভার নেই, Send-এর আগে কিছু ব্রাউজার
ছাড়ে না, ক্রেডেনশিয়াল শুধু `chrome.storage`-এ, DESIGN.md মানা, কপি সোজা ও
নির্দিষ্ট), একটা fixed আর্কিটেকচার ট্রি, Note shape, আর **১২ ধাপের production
work list** — auth, resilience, screenshots, anchoring, SPA, panel, report,
options, localization, quality gates, privacy, store readiness।

আজকের CLAUDE.md ওই একই ফাইলের বেড়ে ওঠা রূপ: ১১৮ KB, প্রতিটা নিয়মের সাথে
**কেন** সেটা আছে — এবং কোন ভুল করে ওই নিয়মটা এসেছে — লেখা।

### Cursor-এ পেস্ট করার মতো seed প্রম্পট

নতুন করে শুরু করতে হলে এটা দিলেই যথেষ্ট:

> Annot — লাইভ প্রোটোটাইপ অ্যানোটেট করার Chrome extension (Manifest V3), প্লেইন
> JS, কোনো bundler বা framework নেই।
>
> রিভিউয়ার টুলবার আইকনে ক্লিক করলে ওই সাইটের জন্য review মোড চালু হয় — পেজের
> নিচের দিকে একটা bar ওঠে, হোভার করলে কার্সরের নিচের এলিমেন্ট হাইলাইট হয়,
> ক্লিক করলে একটা ৩২০px কম্পোজার কার্ড খোলে (একটাই field — প্রথম লাইন title,
> বাকিটা description; label আর priority টুলবারের মেনুতে), অ্যানোটেশন ডান পাশের
> প্যানেলে জমা হয় ক্রপ করা স্ক্রিনশট সহ, আর পুরো রিভিউ এক PDF হয়ে বের হয়।
> চাইলে ব্যাচটা Asana / Google Docs / Notion / ClickUp-এ পাঠানো যায় — ট্র্যাকারে
> প্রতি ডোমেইনে এক parent task, প্রতি অ্যানোটেশনে এক subtask; ডকুমেন্টে প্রতি
> প্রোটোটাইপে এক পেজ, প্রতি অ্যানোটেশনে এক heading।
>
> Non-negotiable: কোনো সার্ভার নেই, কোনো অ্যানালিটিক্স নেই, কোনো third-party
> script নেই। নেটওয়ার্ক কল শুধু কানেক্ট করা destination-এর API-তে — আর
> রিভিউয়ার নিজের key দিয়ে Writing help চালু করলে শুধু ওই এক provider-এ, বাটন
> চাপার সময়। Send চাপার আগে কিছুই ব্রাউজার ছাড়ে না। ক্রেডেনশিয়াল শুধু
> `chrome.storage`-এ — কখনো log-এ নয়, URL-এ নয়।
>
> Reports first: কিছু কানেক্ট না করেই পুরো টুল কাজ করবে। প্যানেলের primary
> action হলো report, যতক্ষণ কোনো destination কানেক্টেড নয়।
>
> Shape: `manifest.json` (no popup — `action.onClicked` মোড টগল করে),
> `background.js` (destination-neutral core: pacing, retry, credential, resumable
> send, `captureVisibleTab`), `destinations/<kind>.js` (এক adapter প্রতি
> destination, core কারো API চেনে না), `content.js` (closed shadow DOM-এ পুরো
> overlay), `report.html/.js`, `offscreen.html/.js` (মাইক্রোফোন), `_locales/`
> (en + bn, প্রতিটা user-visible string একটা key)।
>
> Note shape ভাঙা যাবে না — পুরোনো note storage থেকে লোড হতেই হবে। storage key
> `notes:<origin>` কখনো rename হবে না, আর ছবিগুলো আলাদা `shot:<id>`-তে থাকে
> (একটা মান শত অ্যানোটেশনে ৩৯ MB হয়ে যায়; মাপা হয়েছে — read-modify-write
> ৮৮১ms বনাম ৮ms)।
>
> Commit ছোট। মেসেজ ফরম্যাট `area: what changed`।

---

## ২. পুরো ইতিহাস

**২৬৩ কমিট**, দুটো রিলিজ (0.1.0 — ২০২৬-০৯-১১, 0.2.0 — ২০২৬-১০-০৪)। নিচে
ফেজ ধরে, কমিট রেঞ্জ সহ।

### ফেজ ০ — বেস (`3c59934` → `48a55da`)

স্টার্টার extension + docs ইমপোর্ট। fake Asana সার্ভার আর Playwright হারনেস।
Asana OAuth (PKCE) + PAT ফলব্যাক। 429/5xx-এ retry, resumable batch। তারপর
**adapter interface** — Asana হলো প্রথম adapter, শেষ নয়। এই সিদ্ধান্তটাই পরে
তিনটা destination যোগ করা সহজ করে দিয়েছে।

### ফেজ ১ — অনবোর্ডিং তিনবার লেখা (`4371f0f` → `f9348c9`)

তিন ধাপের first run → "reports first, কানেক্ট করা অপশনাল" → নিজের পেজ বাদ,
পেজের ওপরেই একটা modal। practice mode যোগ হয়ে আবার বাদ।

### ফেজ ২ — popup মরে গিয়ে bar হলো (`853463c` → `603393b`)

জেনারেট করা avatar → popup-এর জায়গায় পেজের নিচে একটা bar → Figma থেকে switch,
pill chain, union outline (exported path থেকে আসল geometry), desktop/mobile
pair। Plus Jakarta Sans বান্ডল করা হলো (পরে Inter-এ বদলায়)।

### ফেজ ৩ — ফিচারের ঢল (`009aa8a` → `5384a23`)

Settings modal (profile, writing help, destinations, reports)। ভয়েস-টু-টেক্সট
লাইভ ট্রান্সক্রিপ্ট সহ। note-এ resolve + priority। retake (before/after)।
report-এ section, version, copy-reference।

### ফেজ ৪ — পাঁচটা অডিট আর তাদের ফিক্স (`9f5d54f` → `dd06201`)

`docs/AUDIT*.md` — UX audit, user-flow audit, UI/motion audit, bug/security/code
audit। প্রতিটার পরে ফিক্সের সারি: দুটো ট্যাব আর একে অন্যের note মুছে না
(`commit(mutate)`), একটা screen মানে পুরো address, embedded prototype-এর ওপর
cover, marker "approximate" বলে স্বীকার করে, motion-এ এক curve দুই duration,
label টেক্সট — ক্লেইম signed, লিংক checked।

### ফেজ ৫ — device wall (`7e41a6a` → `d71a109`, পরে আরও)

"mobile" মানে document সরু করা নয় — **১৪টা আসল device size, আসল iframe-এ**,
যেখানে পেজের নিজের media query height-কেও উত্তর দেয়। frame-এর ভেতরেই
অ্যানোটেট করা যায়, note কোন device-এ লেখা তা মনে রাখে, marker ওই device আর ওই
screen-এ-ই থাকে। device পছন্দ হয় wall-এর নিজের checkbox dropdown থেকে।

### ফেজ ৬ — ভয়েসের সাগা (চারবার লেখা, একবার মরা)

এটা প্রজেক্টের সবচেয়ে শিক্ষণীয় অংশ:

1. `a7ed64c` — লাইভ ট্রান্সক্রিপ্ট সহ SpeechRecognition (পেজ হিসেবে)। http
   প্রোটোটাইপে secure context নেই → মাইক নেই।
2. `77e9993` — offscreen document, extension-এর নিজের origin, সেটা সব সময়
   secure। কাজ করল।
3. `ded8525` — recogniser বাদ, OS dictation-এ ভরসা।
4. `a56bc46`, `a6eefba` — আবার চেষ্টা, আবার বাদ — **Brave** API shipping করে
   কিন্তু Google-এর backend বন্ধ রাখে, তাই feature detection পাস করে এবং এক
   সেকেন্ড পরে `network` error দেয়। আগে থেকে ধরার উপায় নেই।
5. `2e8dc04` — final: যেখানে record করা যায় না সেখানে মাইকই নেই
   (`micRecords()`)। `MediaRecorder` offscreen-এ record করে, রিভিউয়ারের নিজের
   provider key সেটাকে লেখায়। `voice-real.spec.mjs` আসল `.wav` দিয়ে fake
   capture device-এ পুরো path চালায়।

শিক্ষা CLAUDE.md-এ লেখা আছে: *"SpeechRecognition তিনবার চেষ্টা হয়েছে এবং আর
কখনো করা যাবে না।"*

### ফেজ ৭ — ডিজাইন ল্যাঙ্গুয়েজ চারবার বদল

Wise (lime/sage) → Slack → Cal.com → **ElevenLabs** (`88ecc66`,
`npx getdesign@latest add elevenlabs`)। শেষটাই আছে: editorial, monochrome,
কোনো saturated action colour নেই — warm near-black `#292524` primary, Inter।

### ফেজ ৮ — নাম বদল: BMQ → Annot (`9166aab`, `d791b46`, `fb728b6`)

ভেতরে-বাইরে সব। একটা জিনিস বদলায়নি এবং কখনো বদলাবে না: storage key
`notes:<origin>` — সেটা rename করলে এ যাবৎ লেখা প্রতিটা অ্যানোটেশন অনাথ হয়ে
যায়।

### ফেজ ৯ — ক্লিন + 0.1.0 (`106a8c6` → `ab71905`)

eslint recommended, prettier, dead code, duplicate-helper চেক, এক vocabulary
(annotation/note, destination, reviewer), `content.js` ভেঙে stylesheet আর
anchoring আলাদা, error handling — কিছু চুপচাপ fail করে না, hot path, AA
contrast, four states per screen। **0.1.0 ট্যাগ।**

### ফেজ ১০ — brutal suite (`9533684` → `2cef54b`)

অ্যাডভার্সারিয়াল পাস: যে পেজ নিজেকে rewrite করে, coordinate নিয়ে মিথ্যে বলে,
নিজের এলিমেন্ট সরিয়ে নেয়, প্রতিটা event গিলে ফেলে, বা শুধুই বিশাল। escape
ভাঙার মতো input, hang/drop করা fake server, খোলা পেজের নিচ থেকে extension
টেনে নেওয়া। তিন + এক + চারটা বাগ এখান থেকে বেরিয়েছে।

### ফেজ ১১ — sheet, panel, report একই ভাষায় (`af812fe` → `f5f86d7`)

"Read the review" = পুরো রিভিউ এক sheet হিসেবে (Figma Mavcil 100-1822)। তারপর
`f5f86d7` — **report হলো ওই sheet, কাগজে**। আগে report ছিল grey ground-এ
rounded white card-এর কলাম; দুটো আলাদা ডিজাইন এক জিনিসের জন্য, তাই এক করা হলো।

### ফেজ ১২ — আরও তিনটা destination (`2a5f0d2`, `3908f4a`)

Google Docs (OAuth, `drive.file`, document = running character index),
Notion (internal integration secret, block tree), ClickUp (PAT, bare
`Authorization`, tag আগে space-এ থাকতে হয়)। `test/fake-tools.mjs`-এ প্রতিটার
আসল envelope, কারণ একই পড়া থেকে লেখা fake adapter-এর সাথে একমত হয়ে যায়।

### ফেজ ১৩ — i18n সত্যিকারের (`4b920e5`, `8bc389d`, `0d56bd0`)

প্রতিটা user-visible string `_locales`-এ key। `scripts/messages.mjs` gate:
চাওয়া key নেই, থাকা key কেউ চায় না, `en`-এ আছে `bn`-এ নেই, placeholder মেলে
না — আর সবচেয়ে কাজের চেকটা: **সোর্সে সরাসরি লেখা পুরো বাক্য**, যেটা কোনো key
চায় না তাই কোনো gate ধরত না। ওই দিনই ~৫০টা ধরা পড়ে।

### ফেজ ১৪ — 0.2.0 + hardening (`44b2d7d` → `93fa7ed`)

আসল অ্যাকাউন্টে connect, পেজই attacker (`brutal/poisoned.spec.mjs`), store
listing, privacy page, CI, license, SECURITY.md। PKCE একবার লেখা হলো
(`destinations/oauth.js`) — দুই কপিতে ছিল, আর নিরাপত্তার কোড দুই জায়গায় থাকলে
ফিক্স এক জায়গায় পড়ে। create কল আর guess-এ repeat হয় না (`req.creates`,
`createOnce`)।

**0.2.0-এর বড় সিদ্ধান্ত: Connection ট্যাব হোল্ড করা হলো।** চারটা destination
লেখা ও টেস্টেড, কিন্তু Asana আর Google-এর OAuth app রিভিউয়ারের নিজের বানানো
লাগে আর Google-এ paste করার মতো token নেই — তাই অর্ধেক row শুধু নিজেকে
explain করত। `settingsTabs()` মুছলেই ফিরে আসে; `local.annotDestinations` flag
দিয়ে suite এখনো পুরো flow চালায়।

### ফেজ ১৫ — 0.2.0-এর পরের পলিশ (`eb8c0ff` → `cc5ba56`, HEAD)

- `eb8c0ff` — **যেকোনো কিছু scroll করতে পারে**: app shell `html, body`-তে
  `overflow: hidden` দিয়ে ভেতরের pane scroll করে, তাই `scrollY` চিরকাল ০ আর
  marker এক জায়গায় বসে থাকত। capture phase-এ document-এ listener।
- `ef42d44` — একই সমস্যা frame-এর ভেতরে, এক লেভেল নিচে।
- `96aa49f`, `714ee9d`, `edef7d1`, `d3dc410`, `c8b7876` — device note-এর row
  চাপলে ওই device-এর ওই screen-এ যায়, চৌদ্দটা frame লোড করে না, ছবি ওই
  device-এরই ওঠে।
- `6772ddb` — Browse মানে পেজ একা, **marker সহ** কিছুই Annot-এর থাকে না।
- `a1e789c` — note খুললে review যে origin-এ চালু ছিল তা কখনো ছাড়ে না।
- `ade7206`, `cc5ba56` — row চাপলে অ্যানোটেশন খোলে, app মাঝপথে যা-ই করুক।

---

## ৩. এখনকার অবস্থা

### সংখ্যা

| | |
| --- | --- |
| কমিট | ২৬৩ |
| ভার্সন | 0.2.0 (manifest + package একমত; **`v0.2.0` ট্যাগ এখনো দেওয়া হয়নি**) |
| extension JS | ~১২,৪০০ লাইন — `content.js` ৭,৭২০, `styles.js` ১,২৯৪, `background.js` ১,০৯১ |
| e2e টেস্ট | ৪২৯ (fake API-র বিরুদ্ধে, আসল unpacked extension) |
| destination | ৪টা লেখা (Asana, Google Docs, Notion, ClickUp) + ১ shim; 0.2.0-তে UI থেকে unreachable |
| AI provider | ৭টা (Anthropic, Gemini, OpenAI, Groq, Mistral, Kimi, DeepSeek) — ৪টা audio নেয় |
| device | ১৪টা |
| ভাষা | en, bn |
| ব্যাকএন্ড | নেই |

### কমান্ড

```bash
npm test          # Playwright, আসল unpacked extension
npm run check     # eslint + prettier + messages + unused-icons + suite
npm run smoke     # আসল অ্যাকাউন্ট, .env.smoke থেকে, CI-তে কখনো নয়
npm run package   # annot-<version>.zip
```

### যা বাকি

1. **`v0.2.0` ট্যাগ** — `scripts/package.mjs` ট্যাগ থাকলে build আটকায়, তাই
   এখন বিল্ড হবে কিন্তু রিলিজ লেখা অসম্পূর্ণ।
2. **Connection ট্যাব ফেরানো** — Asana ও Google-এর OAuth client id ভরলে
   `settingsTabs()` মুছে দিলেই হয়। `release.spec.mjs` manifest-এ `identity`
   permission-কে এর সাথে বেঁধে রেখেছে।
3. **Store সাবমিশন** — `docs/PUBLISHING.md` (বাংলায়), `store/` এ পাঁচটা
   screenshot আছে।
4. **`options.html`** — ১২ ধাপের লিস্টে আছে, বাকি সব Settings modal-এ চলে
   গেছে; শুধু JPEG quality পড়ে আছে।

### Cursor-এ মুভের জন্য

- **CLAUDE.md ১১৮ KB** — Cursor-এর rules context-এ পুরোটা ঢুকবে না, আর ঢোকানো
  উচিতও না। যা করবে:
  - `CLAUDE.md` রেখে দাও — এটা প্রজেক্টের আসল ব্রিফ আর প্রতিটা সিদ্ধান্তের
    "কেন"।
  - `AGENTS.md` বানাও (Cursor পড়ে): CLAUDE.md-এর **Non-negotiables**,
    **Architecture ট্রি**, **Storage keys**, **Note shape**, **Conventions** —
    এই পাঁচটা সেকশন, আর শেষে এক লাইন: *"বিস্তারিত ও প্রতিটা নিয়মের কারণ
    `CLAUDE.md`-এ; কোনো surface ছোঁয়ার আগে ওটার ওই সেকশনটা পড়ো।"*
  - অথবা `.cursor/rules/` এ কয়েকটা `.mdc` ফাইল — `overlay.mdc`,
    `destinations.mdc`, `design.mdc`, `i18n.mdc` — প্রতিটায় glob দিয়ে, যাতে
    শুধু সম্পর্কিত ফাইল খোলার সময় লোড হয়।
- **`content.js` ৭,৭২০ লাইন একটা ফাইল** — Cursor-এর ইনডেক্সে ঠিক আছে, কিন্তু
  এক রিকোয়েস্টে পুরোটা context-এ নেবে না। নির্দিষ্ট function-এর নাম ধরে বলো
  (`renderMarkers`, `openWall`, `noteCard`, `panelMenu`, `showNote`) — CLAUDE.md
  প্রায় প্রতিটা behaviour-এর সাথে function-এর নাম লিখে রেখেছে, এই কারণেই।
- **`.claude/worktrees/keen-banach-d05c74/`** — পুরো রিপোর ডুপ্লিকেট কপি, আর
  তার ভেতরে একটা `.env.smoke` (gitignored, কিন্তু আসল credential থাকতে পারে)।
  Cursor-এ যাওয়ার আগে worktree-টা সরিয়ে দাও, নইলে ইনডেক্সে সব ফাইল দুইবার
  আসবে।
- **`Video/`** untracked — commit করবে কি না ঠিক করো।
