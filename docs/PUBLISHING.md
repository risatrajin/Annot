# Annot: Chrome Web Store এ পাবলিশ

## ০.০. ০.২.০ কী পাঠাচ্ছে — লিস্টিং এটার সাথে মিলতে হবে

**এই বিল্ডে কোনো destination যুক্ত করা যায় না।** Connection ট্যাব ০.২.০ এ নেই (CLAUDE.md দেখো: Asana আর Google এর OAuth অ্যাপ এই রেপো থেকে রেজিস্টার করা যায় না, তাই অর্ধেক সারি শুধু নিজেকে ব্যাখ্যা করত)। `release.spec.mjs` এটা যাচাই করে: পাঁচটা ট্যাব, Connection নেই, প্যানেলের প্রাইমারি Send না — **Make the PDF**।

তাই লিস্টিংয়ে "sends to Asana" লেখা যাবে না। রিভিউয়ার ইনস্টল করে খুঁজবে, পাবে না, আর ওটাই রিজেক্ট।

০.২.০ এ যা আছে: পেজে অ্যানোটেট, প্যানেলে তালিকা, PDF/HTML রিপোর্ট, ডিভাইস ওয়াল, আর ঐচ্ছিক Writing help (রিভিউয়ারের নিজের API কী)। destination adapter গুলো কোডে আছে আর সুইটে চলে, কিন্তু UI থেকে পৌঁছানো যায় না।

`npm run smoke` তাই ০.২.০ এর ব্লকার নয় — ওটা যা প্রমাণ করে (Asana/Notion/ClickUp/Google সত্যিই adapter যা ভাবে তাই করে কিনা) এই বিল্ডে কেউ ছুঁতে পারে না। Connection ফেরার আগে ওটা চালাতেই হবে।

## ০.৫. Extension ID — বসানো আছে, বদলাবে না

`manifest.json` এ একটা `key` আছে (RSA পাবলিক কী)। এটার মানে extension ID সব জায়গায় এক:

**`mjgclalbennkjlhhcdnjpgaiodepapag`**

"Load unpacked" করলেও এই ID, Store এ পাবলিশ করলেও এই ID। তাই Asana Redirect URL একবার বসালেই চলে, আর টিমের কারো ইনস্টল ভাঙে না।

**প্রাইভেট কী (`.pem`) git এ নেই এবং কখনো যাবে না** (`.gitignore` এ `*.pem`)। Store এ zip আপলোড করতে ওটা লাগে না।

> **যাচাই করা হয়নি:** Store আইটেম তৈরি করলে ওরা নিজের ID দেয় কিনা, নাকি manifest এর `key` থেকে আসে — এটা লিখে রাখা আছে কিন্তু কেউ পরীক্ষা করেনি। আইটেম তৈরির পর Dashboard এ যে ID দেখাবে **সেটাই** আসল, আর যেকোনো redirect URL ওটার উপর বসাতে হবে। ০.২.০ এ কোনো OAuth নেই, তাই এখন কিছুই এর উপর নির্ভর করে না — Connection ফেরানোর আগে মিলিয়ে নিও। ওটা শুধু নিজে `.crx` বানাতে লাগে। কী-টা পাসওয়ার্ড ম্যানেজারে রাখো; হারালে `.crx` বানানো যাবে না, কিন্তু Store এর আপডেট আটকাবে না।

Redirect URL যেটা Asana তে বসাতে হবে:
```
https://mjgclalbennkjlhhcdnjpgaiodepapag.chromiumapp.org/
```

## ০. আগে ঠিক করো: Unlisted না Public

**Unlisted** (আমার পরামর্শ, শুরুতে): লিংক যার কাছে আছে সে-ই ইনস্টল করতে পারে, সার্চে আসে না। টিমকে একটা লিংক দিলেই হয়, "Load unpacked" আর লাগে না, আপডেট নিজে নিজে যায়। রিভিউ একই, কিন্তু Personal Access Token দিয়ে চালানো যায়।

**Public**: সার্চে আসে, যে কেউ ইনস্টল করে। তখন Asana OAuth থাকা উচিত (কেউ টোকেন কপি করতে চাইবে না), প্রাইভেসি পলিসি পাবলিক URL এ, আর ব্র্যান্ডিং/স্ক্রিনশট ঠিকঠাক।

## ১. ডেভেলপার অ্যাকাউন্ট (একবার)

1. https://chrome.google.com/webstore/devconsole এ Google অ্যাকাউন্ট দিয়ে ঢোকো (কোম্পানির অ্যাকাউন্ট ব্যবহার করো, ব্যক্তিগত না; পরে হাতবদল কঠিন)।
2. এককালীন $5 রেজিস্ট্রেশন ফি।
3. Account ট্যাবে ইমেইল ভেরিফাই, আর "Publisher" নাম দাও (যেমন BlueMind)। এটাই স্টোরে দেখাবে।

## ১.৫. Asana OAuth অ্যাপ — ০.২.০ এ লাগবে না

**এই ধাপটা ০.২.০ এর জন্য নয়।** Connection ট্যাব নেই, তাই কেউ Asana যুক্ত করতে পারে না। Connection ফেরানোর দিন এটা করো।

1. https://app.asana.com/0/my-apps → **Create new app**। নাম Annot, ধরন "Chrome extension"/OAuth।
2. **Redirect URL** এ দাও: `https://mjgclalbennkjlhhcdnjpgaiodepapag.chromiumapp.org/`
   manifest এ `key` থাকায় unpacked আর Store দুই জায়গাতেই ID এক, তাই একটা URL ই যথেষ্ট (উপরে ০.৫ দেখো)।
3. Client ID কপি করে `extension/background.js` এর `annot:config` ব্লকে `oauthClientId` তে বসাও।
4. Client **secret** লাগবে না, বসানোও যাবে না — extension এর ভেতরে secret রাখা মানে সেটা পাবলিক। Annot PKCE (S256) ব্যবহার করে, তাই secret ছাড়াই টোকেন এক্সচেঞ্জ হয়। Asana অ্যাপে PKCE চালু আছে কিনা দেখে নাও।
5. Scope: ডিফল্ট (`default`) যথেষ্ট — টাস্ক তৈরি, ট্যাগ, অ্যাটাচমেন্ট সব এতেই হয়।
6. ইনস্টল করে popup এ **Connect with Asana** চেপে পুরো ফ্লো একবার নিজে টেস্ট করো। ভুল Redirect URL হলে Asana "redirect_uri mismatch" দেখাবে।

`oauthClientId` খালি থাকলে Connect নিজে থেকেই শুধু token এর পথ দেখায় এবং বলে দেয় “OAuth is not configured yet — use a token.”, তাই ভুল করে অকেজো OAuth বোতাম পাবলিশ হবে না।

## ২. প্যাকেজ বানাও

```
npm run package
```

`annot-<version>.zip` বানায়, `manifest.json` zip এর গোড়ায়। শুধু `extension/` যায় — টেস্ট, docs, `.DS_Store`, `.map`, `.pem` কিছুই না।

আগে থামায় যদি: manifest আর package.json এর version আলাদা হয়, version টা x.y.z না হয়, ওই version এর tag আগেই থাকে (মানে রিলিজ হয়ে গেছে — version বাড়াও), অথবা `extension/` এ test-only config, `debugger`, `console.log` বা localhost পাওয়া যায়।

version বাড়াতে হলে `extension/manifest.json` **আর** `package.json` দুটোতেই বাড়াও — একই version আবার আপলোড হয় না।

## ৩. আইটেম তৈরি আর লিস্টিং

Developer Dashboard → **New item** → zip আপলোড। তারপর ট্যাবগুলো:

**Store listing**
- Title: Annot
- Summary (132 অক্ষর, ০.২.০ এর জন্য): `Review live prototypes. Click anything, write what should change, and hand the whole list over as one PDF.`
- Description: কী করে, কার জন্য, কীভাবে (৩-৪ প্যারা)। কোনো "best", "#1" জাতীয় দাবি না। **কোনো tracker এর নাম নেই** — এই বিল্ডে যুক্ত করা যায় না (০.০ দেখো)।
- Category: Developer Tools (বা Productivity)
- Language: English
- Icon: 128×128 PNG (`icons/128.png`)
- Screenshots: কমপক্ষে ১টা, 1280×800 বা 640×400 PNG/JPEG, সর্বোচ্চ ৫। হোভার হাইলাইট, ফর্ম, প্যানেল, Asana তে ফলাফল।
- Promo tile (ঐচ্ছিক): 440×280

**Privacy**
- Single purpose: `Collect design feedback on live web pages and turn it into a report.` এক লাইনে, এটা রিভিউয়ার পড়ে।
- Permission justification — **manifest এ যা আছে ঠিক তাই, বেশি নয়** (`storage`, `unlimitedStorage`, `scripting`, `offscreen`, host `<all_urls>`)। যে permission চাওয়া হয়নি তার ব্যাখ্যা দেওয়া নিজেই একটা লাল পতাকা, আর যেটা চাওয়া হয়েছে কিন্তু কেউ ব্যবহার করতে পারে না সেটা স্টোরের নিজের লেখা রিজেক্ট-কারণ:
  - `scripting`: reviewer টুলবার আইকন চাপলে ওভারলে বসানোর জন্য
  - `storage`, `unlimitedStorage`: অ্যানোটেশন আর স্ক্রিনশট ব্রাউজারে রাখার জন্য
  - `offscreen`: মাইক্রোফোন খোলার জন্য — একটা http প্রোটোটাইপের secure context নেই, তাই রেকর্ডিং extension এর নিজের origin এ হয়। শুধু Writing help চালু থাকলে, এবং প্রতিবার চাপলে।
  - Host `<all_urls>`: প্রোটোটাইপ যেকোনো ডোমেইনে থাকতে পারে (staging, Vercel, Webflow), আর `captureVisibleTab` এর জন্য দরকার
  - `activeTab`, `tabs` আর `identity` **চাওয়া হয় না**। প্রথম দুটো শুধু ওটাই দিত যা `<all_urls>` এমনিতেই দেয়। `identity` (`launchWebAuthFlow`) Connection এর সাথে ফিরবে — এই বিল্ডে কোনো পথ ওটায় পৌঁছায় না। `release.spec.mjs` দুটোকে বেঁধে রেখেছে: কোনো destination এ `oauthClientId` বসালেই manifest এ `identity` ফেরত চাই, নইলে টেস্ট ফেল।
- Remote code: **No** (MV3 তে বাইরের স্ক্রিপ্ট লোড করা যায় না; আমরা করি না)
- Data usage: "Website content" (স্ক্রিনশট, পেজ URL, এলিমেন্টের লেখা), "Personal communications" (অ্যানোটেশনের লেখা), "Authentication information" (Writing help এর API কী, যদি চালু করা হয়)। Writing help চালু থাকলে লেখা — আর মাইক চাপলে অডিও — reviewer এর বাছা provider এ যায়; ওটাও বলো। প্রতিটার পাশে টিক: not sold, not used for unrelated purposes, not for creditworthiness। Certify করো।
- Privacy policy URL: **https://raajin.notion.site/Annot-Privacy-Policy-3ea771897838815e9a9ae94b8a564d5e** — `docs/PRIVACY.md` এর পাবলিশ করা কপি। দুটো এক লেখা, আর এক থাকতে হবে: স্টোর Notion এর দিকে পাঠায়, কিন্তু রেপোর কপিটা আলাদা কথা বললে পরের রিলিজে কোনটা সত্যি তা কেউ জানবে না।

**Distribution**
- Visibility: Unlisted (শুরুতে) বা Public
- Regions: All

## ৪. সাবমিট আর রিভিউ

Submit for review। সাধারণত ১-৩ দিন, `<all_urls>` থাকায় কখনো এক সপ্তাহ। রিজেক্ট হলে ইমেইলে কারণ আসে; সবচেয়ে সাধারণ কারণ: permission justification অস্পষ্ট, প্রাইভেসি পলিসি লিংক নেই, বা স্ক্রিনশটে extension এর কাজ বোঝা যায় না।

`<all_urls>` নিয়ে রিভিউ দ্রুত করতে চাইলে বিকল্প: `optional_host_permissions` ব্যবহার করো, আর "Review this page" চাপলে `chrome.permissions.request` দিয়ে ওই সাইটের অনুমতি চাও। তাতে ইনস্টলে ভয়ঙ্কর warning দেখায় না, রিভিউ সহজ হয়। CLAUDE.md এ এটা production কাজের তালিকায় যোগ করতে পারো।

## ৫. আপডেট

manifest এ version বাড়াও → নতুন zip → Dashboard এ আইটেম খুলে **Package → Upload new package** → Submit। ইউজারদের Chrome কয়েক ঘণ্টার মধ্যে নিজে নিজে আপডেট নেয়।

## ৬. রিভিউয়ের আগে নিজে চেক করো

- fresh Chrome profile এ zip থেকে ইনস্টল করে পুরো ফ্লো: টুলবার আইকন → নাম দাও → নোট লেখো → প্যানেল → **Make the PDF**। (connect/send ০.২.০ এ নেই।)
- console এ কোনো error নেই
- extension এর নাম, আইকন, description সব জায়গায় Annot
- টোকেন কোথাও লগ হচ্ছে না (`grep -rn "console.log" extension/`)
- `npm test` পুরোটা সবুজ
- `manifest.json` এ `version` বেড়েছে
- **`docs/PRIVACY.md` ০.২.০ এর কথা বলে**, আর শুধু ০.২.০ এর: কোনো destination এর নাম নেই, কারণ এই বিল্ডে কিছু যুক্ত করা যায় না। Connection ফেরার দিন "কী কোথায় যায়" সেকশনটা ফিরবে — পেজটা নিজেই বলে "this page will say what goes where before anything does", তাই ওটা প্রতিশ্রুতি। version বাড়ালে তারিখ, version লাইন আর Notion এর কপি তিনটেই মিলিয়ে নাও; পুরনো হয়ে যাওয়া প্রাইভেসি পলিসি কম বলার চেয়ে খারাপ
