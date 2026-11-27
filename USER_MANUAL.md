# SWAPNO KUTHEIR | স্বপ্ন কুঠির — সম্পূর্ণ ইউজার ম্যানুয়াল ও ওনার সেটআপ গাইড (`USER_MANUAL.md`)

**অফিশিয়াল ডোমেইন:** `https://swapsnokutheir.com`  
**পরিচালনায়:** Swapno Kutheir · Redbud International Export House (Faridpur & Dhaka, Bangladesh)

---

## অংশ ১: লাইভ প্রোডাকশনের জন্য আপনার করণীয় ধাপসমূহ (Owner Setup & Launch Checklist)

অ্যাপ্লিকেশন কোড, বিল্ড ও লোকাল API সম্পূর্ণ তৈরি। এখন আপনার প্রোডাকশন অ্যাকাউন্টগুলো থেকে নিচের ৫টি ধাপ সম্পন্ন করলেই সাইট, পেমেন্ট, ভয়েস ও সাইনড Android APK পুরোপুরি লাইভ হবে:

### ধাপ ১ — ডোমেইন ও Cloudflare DNS সক্রিয় করা (`swapsnokutheir.com`)
1. **Cloudflare Dashboard → DNS Records**-এ নিশ্চিত করুন:
   - `@` (Root `swapsnokutheir.com`) → `A` রেকর্ড (`76.76.21.21` — Vercel Anycast) অথবা Vercel প্রদত্ত CNAME/A রেকর্ড।
   - `www` → `CNAME` (`cname.vercel-dns.com`), যাতে `www.swapsnokutheir.com` স্বয়ংক্রিয়ভাবে `https://swapsnokutheir.com`-এ `301` রিডাইরেক্ট হয়।
2. **SSL/TLS Mode:** `Full (strict)` সেট করুন এবং **Always Use HTTPS** অন রাখুন।

### ধাপ ২ — Vercel প্রোডাকশন এনভায়রনমেন্ট ভেরিয়েবল সেট করা
Vercel Project → **Settings → Environment Variables** (অথবা GitHub Repository Secrets) এ আপনার আসল কী-গুলো দিন:
- `GEMINI_API_KEY` — LIZA Live ভয়েস/চ্যাট ও Virtual Try-On চালু করার জন্য (Google AI Studio / Cloud Console থেকে)।
- `SESSION_SECRET` — শক্তিশালী র‍্যান্ডম ৩২+ অক্ষরের গোপন কী।
- **পেমেন্ট ও কুরিয়ার (ঐচ্ছিক কিন্তু অনলাইন পেমেন্টের জন্য প্রয়োজন):**
  - `SSLCOMMERZ_STORE_ID`, `SSLCOMMERZ_STORE_PASSWD`, `SSLCOMMERZ_WEBHOOK_SECRET`
  - `BKASH_APP_KEY`, `BKASH_APP_SECRET`
  - `NAGAD_MERCHANT_ID`, `NAGAD_PUBLIC_KEY`
  - `PATHAO_CLIENT_ID`, `PATHAO_CLIENT_SECRET`, `STEADFAST_API_KEY`, `STEADFAST_SECRET_KEY`
  - *(এই কীগুলো সেট না করা পর্যন্ত Cash on Delivery (COD) চালু থাকবে এবং অনলাইন গেটওয়ে নিরাপদে নিষ্ক্রিয় দেখাবে।)*

### ধাপ ৩ — সাইনড Android `.apk` ও Play Protect জিরো-ওয়ার্নিং কনফিগারেশন
Play Store ছাড়াই সরাসরি `.apk` ডাউনলোডে যেন কোনো সিকিউরিটি ওয়ার্নিং না আসে, সেজন্য পিসিতে একবার নিচের কাজটি করুন:
```bash
keytool -genkey -v -keystore swapnokutheir-release.jks -keyalg RSA -keysize 2048 -validity 10000 -alias swapnokutheir
keytool -list -v -keystore swapnokutheir-release.jks -alias swapnokutheir | grep SHA256
base64 -w 0 swapnokutheir-release.jks
```
1. পাওয়া `SHA256` ফিঙ্গারপ্রিন্টটি রিপোজিটরির `public/.well-known/assetlinks.json`-এ বসান।
2. GitHub Repository **Settings → Secrets and variables → Actions**-এ ৪টি সিক্রেট যোগ করুন:
   - `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` (`swapnokutheir`), `ANDROID_KEY_PASSWORD`
3. GitHub **Actions → Build Direct Android APK (Swapno Kutheir) → Run workflow** চালান; সাইনড `.apk` সরাসরি GitHub Release-এ তৈরি হয়ে ওয়েবসাইটের ডাউনলোড বাটনে যুক্ত হয়ে যাবে।

### ধাপ ৪ — Google Search Console & Rich Snippets ইনডেক্সিং
1. Google Search Console-এ `https://swapsnokutheir.com` ভেরিফাই করুন।
2. `https://swapsnokutheir.com/sitemap.xml` সাবমিট করুন।
3. `index.html` ও ডায়নামিক পেজে থাকা `Brand`, `ClothingStore`, `MerchantReturnPolicy`, `FAQPage`, এবং `Product` Schema.org ট্যাগ Google Rich Results দিয়ে টেস্ট করুন।

### ধাপ ৫ — প্রথমবার অ্যাডমিন পাসওয়ার্ড পরিবর্তন ও MFA চালু রাখা
1. `/admin` রুটে গিয়ে ওনার ইমেইল ও পাসওয়ার্ড দিয়ে লগইন করে MFA কোড ভেরিফাই করুন।
2. বিস্তারিত অর্ডার, ইনভেন্টরি ও অ্যাস্ট্রা কন্ট্রোলের জন্য `/ADMIN_GUIDELINES.md` দেখুন।

---

## অংশ ২: ক্রেতাদের জন্য অ্যাপ ব্যবহারের গাইডলাইন (Customer User Manual)

### ১. পোশাক খোঁজা ও বিস্তারিত পরীক্ষা
- **লাইভ সার্চ (`Navbar`)**: সার্চ বারে টাইপ করার সাথে সাথে পণ্যের নাম ও ক্যাটাগরি সাজেশন দেখাবে।
- **Pinch-to-Zoom ও স্পেক**: প্রতিটি পণ্যের ছবিতে আঙুল দিয়ে জুম (Pinch-to-Zoom) করে কাপড়ের বুনন, AQL 2.5 মান, GSM তথ্য এবং ৬ মাসের দামের ইতিহাস দেখা যাবে।
- **AI Virtual Try-On (`/try-on`)**: পণ্যের পেজ থেকে সরাসরি ভার্চুয়াল ট্রাই-অন ব্যবহার করা যায়; প্রাইভেসির জন্য ১-ক্লিকেই আপলোড করা ছবি মুছে ফেলা সম্ভব।

### ২. QR কোড স্ক্যানার ব্যবহার (`/track-order` ও `/verify-member`)
- **অর্ডার স্লিপ বা কুরিয়ার QR স্ক্যান:** `/track-order` পেজে গিয়ে **`QR / ট্যাগ স্ক্যান`** বাটনে চাপ দিয়ে অর্ডার স্লিপের QR স্ক্যান করলে সরাসরি রিয়েল-টাইম ডেলিভারি স্ট্যাটাস ও PDF/HTML ইনভয়েস খুলবে।
- **পোশাকের ফিজিক্যাল হ্যাংট্যাগ স্ক্যান:** পোশাকের ট্যাগের QR বা SKU (`SK-M-TEE-001` ইত্যাদি) স্ক্যান করলে `/track-order` এবং `/verify-member` উভয় পেজেই আসল AQL 2.5 এক্সপোর্ট পণ্যের তথ্য, অফিশিয়াল দাম ও প্রোডাক্ট পেজ লিংক দেখাবে।
- **মেম্বারশিপ কার্ড যাচাই:** ডিজিটাল মেম্বারশিপ কার্ডের QR কোড স্ক্যান করে মেম্বারের স্ট্যাটাস ও টিয়ার সুবিধা তাৎক্ষণিক যাচাই করা যায়।

### ৩. অর্ডার ও ৬৪ জেলায় ডেলিভারি
- ঢাকা মেট্রো ডেলিভারি ফি ৮০ টাকা, সারাদেশে ১৫০ টাকা এবং **৫,০০০+ টাকা অর্ডারে ফ্রি ডেলিভারি**।
- অর্ডার শেষে **Order Summary / Tax Invoice** প্রিন্ট বা ডাউনলোড করা যাবে।

---

## অংশ ৩: মোবাইল অ্যাপ ইনস্টলেশন গাইড (Play Store / App Store ছাড়াই)

- **Android (জিরো-ওয়ার্নিং Chrome WebAPK):** Chrome ব্রাউজারে `swapsnokutheir.com` খুলে ফুটারের **মোবাইল অ্যাপ (Android / iOS)** বাটন চাপুন অথবা Chrome মেনু (⋮) → **Install app** বেছে নিন। কোনো সিকিউরিটি ওয়ার্নিং ছাড়াই সরাসরি অ্যাপ ইনস্টল হবে।
- **Android Direct `.apk`:** একই পপআপে থাকা **Download Android .APK** বাটনে ক্লিক করে সরাসরি Capacitor `.apk` ডাউনলোড করতে পারবেন।
- **iPhone ও iPad (iOS Safari):** Apple ডিভাইসে `.apk` ফাইল চলে না; তাই Safari-তে `swapsnokutheir.com` খুলে নিচের **Share (`↑`) → Add to Home Screen** চাপলেই App Store ছাড়াই ফুল-স্ক্রিন অ্যাপ হিসেবে চলবে।

---

## অংশ ৪: অ্যাডমিন, সেলার ও অ্যাফিলিয়েট পোর্টাল
- **অ্যাডমিন ড্যাশবোর্ড (`/admin`)**: ১৬-ডিসিপ্লিন Astra Studio, অর্ডার ট্র্যাকিং আপডেট, প্রোডাক্ট ও ক্যাম্পেইন স্টুডিও, এবং ডকুমেন্টেশন (`/ADMIN_GUIDELINES.md`)।
- **সেলার পোর্টাল (`/seller`)**: নতুন ভেন্ডর আবেদন ও পণ্য ম্যানেজমেন্ট।
- **অ্যাফিলিয়েট পোর্টাল (`/affiliate`)**: রেফারেল কোড শেয়ার করে ৬% কমিশন এবং ক্রেতার ৫% ডিসকাউন্ট ট্র্যাকিং।
