# আসল অ্যাকাউন্টে স্মোক টেস্ট

`npm test`-এর ৩৯০টা টেস্টের **একটাও** আসল Asana, Notion, ClickUp বা Google ছোঁয় না। সবগুলো fake সার্ভারের বিরুদ্ধে চলে — আর একটা fake যে পড়া থেকে লেখা, adapter-ও সেই একই পড়া থেকে লেখা। **দুটো একই ভুল করলে দুটোই পাশ করবে।**

তাই একটা প্রশ্ন টেস্ট দিয়ে উত্তর দেওয়া যায় না: *API গুলো কি সত্যিই `destinations/*.js` যা বিশ্বাস করে সেভাবে আচরণ করে?*

এই রানটা সেটার উত্তর দেয়। তোমার নিজের অ্যাকাউন্ট, আসল API।

```bash
cp .env.smoke.example .env.smoke      # gitignored
# যেগুলো টেস্ট করতে চাও শুধু সেগুলো ভরো
set -a; . ./.env.smoke; set +a
npm run smoke
```

যে ক্রেডেনশিয়াল নেই, সেই destination **skip** হয়। একটা টোকেন দিলে একটার উত্তর পাবে, বাকি তিনটা নিয়ে কিছুই বলা হবে না।

---

## কোনটা কী প্রমাণ করে

প্রতিটা destination-এ core যে ক্রমে কাজ করে, সেই ক্রমে:

| ধাপ | কী যাচাই হয় |
|---|---|
| `connect` | ক্রেডেনশিয়াল গ্রহণযোগ্য, identity ফেরত আসে |
| `listContainers` | নোট কোথায় নামতে পারে তার তালিকা |
| `findOrCreateParent` | প্রোটোটাইপের parent তৈরি হয় |
| `createItem` | নোটটা item হয়ে পৌঁছায় |
| `tag` | লেবেল ট্যাগ হিসেবে বসে |
| `attach` | স্ক্রিনশট জোড়া লাগে |

তারপর **দ্বিতীয় একটা ব্যাচ** একই জায়গায় পাঠানো হয়। এটাই আসল কথা: `findOrCreateParent`-কে এক মিনিট আগে বানানো parent-টা **খুঁজে পেতে** হবে, পাশে দ্বিতীয় একটা বানালে চলবে না। একটা fake যেটা দুবারই "পাইনি" বলে, সে কখনো এই ভুলটা দেখাবে না।

---

## ক্রেডেনশিয়াল কোথা থেকে

### Asana — `ASANA_PAT`
asana.com/0/my-apps → **Personal access token** → Create new token।
হেডলেস চলে।

### Notion — `NOTION_SECRET`
notion.so/my-integrations → **New integration** → Internal → **Internal Integration Secret** কপি করো।

তারপর **যে পেজের নিচে নোট যাবে সেটা ঐ integration-এর সাথে শেয়ার করো** — Notion-এর পেজে `...` → Connections → তোমার integration। এটা Notion-এর নিজের পারমিশন মডেল; শেয়ার না করলে integration পেজটা দেখতেই পাবে না, আর তালিকা খালি আসবে।

OAuth কেন নয়: Notion-এর টোকেন এক্সচেঞ্জে client secret লাগে, যেটা extension-এর ভিতরে রাখলে সেটা আর secret থাকে না।

হেডলেস চলে।

### ClickUp — `CLICKUP_TOKEN`
ClickUp → নিচে বাঁয়ে তোমার avatar → **Settings** → **Apps** → **API token**।
Notion-এর মতোই কারণে personal token।
হেডলেস চলে।

### Google Docs — `GOOGLE_OAUTH_CLIENT_ID` + `GOOGLE_OAUTH_CLIENT_SECRET`
Google-এ personal access token বলে কিছু নেই, তাই এটা OAuth ছাড়া চলে না।

1. console.cloud.google.com → একটা project বানাও (বা বেছে নাও)
2. **APIs & Services → Library** → **Google Docs API** আর **Google Drive API** দুটোই Enable করো
3. **OAuth consent screen** → External → অ্যাপের নাম, সাপোর্ট ইমেইল
   Scopes-এ যোগ করো: `.../auth/documents` আর `.../auth/drive.file`
   **Test users**-এ তোমার নিজের Gmail যোগ করো (নাহলে সাইন-ইন আটকাবে)
4. **Credentials → Create credentials → OAuth client ID**

   টাইপ: **Web application** — **"Chrome Extension" নয়।**

   এটা ভুল করলে `redirect_uri_mismatch`-এ আটকে যাবে, আর Google কারণটা বলবে না।
   Google Cloud-এর "Chrome Extension" টাইপটা `chrome.identity.getAuthToken`-এর
   জন্য, যেটা Chrome-এ সাইন-ইন করা প্রোফাইলের সাথে বাঁধা। Annot ওটা ব্যবহার
   করে না — করে `launchWebAuthFlow`, যেটা `chromiumapp.org`-এ ফেরত আসে, আর
   ওটা Google-এর চোখে একটা সাধারণ redirect URI।

   **Authorised redirect URIs**-এ ঠিক এটা বসাও, শেষের `/` সহ:
   ```
   https://mjgclalbennkjlhhcdnjpgaiodepapag.chromiumapp.org/
   ```
   (`docs/PUBLISHING.md`-এর ০.৫ দেখো — manifest-এ `key` থাকায় এই ID স্থির,
   unpacked আর স্টোর দুই জায়গাতেই এক।)

5. Client ID আর client secret দুটোই `.env.smoke`-এ বসাও।

   Web application ক্লায়েন্টে Google একটা secret দেয় আর এক্সচেঞ্জে সেটা চায়।
   এটা আসল অর্থে গোপন কিছু না — PKCE (S256) হলো যেটা আসলে এক্সচেঞ্জ পাহারা
   দেয় — কিন্তু Google ছাড়া নেবে না। `config` ফিল্ড হিসেবে রাখা, কনস্ট্যান্ট
   না, যাতে repo-তে কখনো ক্রেডেনশিয়াল না থাকে।

**এই রানটা হেডলেস চলে না।** একটা উইন্ডো খুলবে, তুমি নিজে Google-এ সাইন ইন করবে, স্ক্রিপ্ট তিন মিনিট অপেক্ষা করবে। ক্রেডেনশিয়াল আমি বা স্ক্রিপ্ট কেউ টাইপ করে না — তুমি করো।

`drive.file` হলো সরু scope-টা: Annot নিজে যে ফাইলগুলো বানিয়েছে শুধু সেগুলোয় পৌঁছায়, তোমার Drive-এর আর কিছুতে না।

### Asana OAuth (ঐচ্ছিক) — `ASANA_OAUTH_CLIENT_ID`
টোকেন পাথ ছাড়াও OAuth পাথ দেখতে চাইলে। `docs/PUBLISHING.md`-এর ১.৫ ধাপ অনুসরণ করো, তারপর এটা সেট করলে connect-এ OAuth বাটন আসবে — তখন টোকেন বক্সটা "Use a token instead"-এর পিছনে যায়, আর harness নিজেই সেটা চাপে।

---

## ঐচ্ছিক

- `SMOKE_CONTAINER` — কোন project / list / page / folder-এ নামবে। না দিলে **তালিকার প্রথমটা** নেওয়া হয়, যেটা আসল অ্যাকাউন্টে খুব কমই তুমি যেটা চেয়েছিলে সেটা। দাও।
- `HEADLESS=1` — টোকেন পাথ তিনটা উইন্ডো ছাড়া চালাও।

---

## রানটা কী রেখে যায়

**এটা কিছু মোছে না।** যে adapter মুছতে পারে সে ভুল জিনিসও মুছতে পারে, আর কোনো adapter-এর delete নেই।

প্রতিটা destination-এ যা তৈরি হয়:

- একটা parent: **`Prototype review: 127.0.0.1`**
- তার নিচে দুটো নোট, দুটোতেই `Annot smoke <তারিখ সময়>` লেখা
- দুটোতেই `Bug` ট্যাগ আর একটা স্ক্রিনশট

রান শেষে কনসোল প্রতিটার URL ছাপে। দেখে নিয়ে হাতে মুছে ফেলো।

---

## harness নিজে ভাঙা নেই, সেটা কে বলে

`test/e2e/smoke.spec.mjs`.

স্টেপগুলো `test/smoke/flow.mjs`-এ — connect, নোট লেখা, পাঠানো, কোথায় নামল পড়া। আসল রান ওগুলো আসল API-তে চালায়; সাধারণ suite ওগুলো **fake-এর বিরুদ্ধে প্রতিবার** চালায়।

ভাগটাই মূল কথা: ক্রেডেনশিয়াল হাতে নিয়ে বসে আবিষ্কার করা যে *harness*-টাই ভাঙা — এটা কারো প্রাপ্য না। তাই harness-এর যে অংশ আসল API নয়, সেটা `npm test`-এ ঢাকা। **যা অপ্রমাণিত থেকে যায় সেটা ঠিক ততটুকুই, যতটুকুর জন্য অ্যাকাউন্ট লাগে।**

(লেখার সময় এটা দুটো আসল বাগ ধরেছিল: `page.evaluate` থেকে `chrome.storage` পড়া — যেটা পেজের world-এ নেই — আর দ্বিতীয় নোটটা প্রথমটার marker-এর উপর ক্লিক করা। দুটোই তোমার প্রথম আসল রানে ফেল করত।)

---

## যা এই রানেও প্রমাণ হয় না

- **Chrome Web Store-এ পাবলিশ করার পর** OAuth redirect আচরণ। ID স্থির (`key` manifest-এ), তাই একই হওয়ার কথা — কিন্তু "কথা" আর "দেখা" এক না।
- **রেট লিমিট চাপে।** দুটো নোট ১৫০/মিনিটের ধারেকাছেও যায় না। pacing কোড আছে, fake-এ পরীক্ষিত, আসল ৪২৯-এ দেখা হয়নি।
- **টোকেন রিফ্রেশ।** Google-এর access token এক ঘণ্টা বাঁচে; এই রান তার অনেক আগেই শেষ।
