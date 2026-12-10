# Alee Club — Google Play और Apple App Store पर पब्लिश करने की गाइड

ऐप ID (दोनों स्टोर पर एक ही): **`net.aleeclub.app`**
इसे बदलना नहीं है। Play / App Store पर एक बार इस्तेमाल होने के बाद यह ID हमेशा के लिए उसी ऐप की हो जाती है।

---

## 1. बैकएंड सर्वर लाइव करना (सबसे पहले)

ऐप और वेबसाइट दोनों इसी सर्वर से चलते हैं। इसे किसी भी HTTPS वाले होस्ट पर डालें (Render, Railway, AWS, DigitalOcean आदि) और डेटाबेस के लिए MongoDB Atlas लें।

1. `backend/.env.example` को कॉपी करके सर्वर पर `backend/.env` बनाएँ और सब भरें।
   - `JWT_SECRET`: `python -c "import secrets;print(secrets.token_urlsafe(48))"` से बनाएँ।
   - `ADMIN_EMAIL` / `ADMIN_PASSWORD`: एडमिन लॉगिन। मज़बूत पासवर्ड रखें। इनके बिना सर्वर शुरू नहीं होगा।
   - `REVIEW_ACCOUNT_EMAIL` / `REVIEW_ACCOUNT_PASSWORD`: Apple और Google के रिव्यूअर के लिए डेमो अकाउंट।
   - `ALLOWED_ORIGINS`: वेब ऐप का पता, जैसे `https://app.aleeclub.net`।
2. चलाएँ: `pip install -r requirements.txt` फिर `uvicorn server:app --host 0.0.0.0 --port 8001`
3. API का पता नोट करें, जैसे `https://api.aleeclub.net`।

### Razorpay (असली पेमेंट)
- dashboard.razorpay.com → KYC पूरा करें → Settings → API Keys से **Live** keys लेकर `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` में डालें।
- Settings → Webhooks → URL `https://api.aleeclub.net/api/payments/webhook`, events `payment.captured` और `order.paid`, secret को `RAZORPAY_WEBHOOK_SECRET` में डालें।
- टेस्टिंग के लिए पहले Test keys से पूरा फ़्लो चलाकर देखें।
- `PAYMENTS_DEV_MOCK` लाइव सर्वर पर **कभी** `true` न करें।

### पासवर्ड रीसेट ईमेल
`SMTP_*` भरें (Gmail App Password, Zoho Mail, Amazon SES, Brevo कुछ भी)। इसके बिना "Forgot password" छुप जाता है।

### फ़ोन OTP लॉगिन (वैकल्पिक)
MSG91 पर अकाउंट बनाएँ, DLT टेम्पलेट अप्रूव कराएँ, `MSG91_AUTH_KEY` और `MSG91_OTP_TEMPLATE_ID` भरें। जब तक ये नहीं भरे, ऐप में Phone टैब नहीं दिखेगा (ईमेल, Google, Apple से लॉगिन चलता रहेगा)।

### AI प्रोफ़ाइल स्कोर (वैकल्पिक)
console.anthropic.com से API key लेकर `ANTHROPIC_API_KEY` में डालें। इसके बिना यह फ़ीचर ऐप में छुपा रहेगा।

---

## 2. Google Sign-In सेटअप

console.cloud.google.com → APIs & Services → Credentials में तीन OAuth client बनाएँ:

| Client | क्या डालें |
|---|---|
| **Web** | Authorized JavaScript origins: `https://app.aleeclub.net` |
| **Android** | Package `net.aleeclub.app` + SHA-1 (नीचे देखें) |
| **iOS** | Bundle ID `net.aleeclub.app` |

- Android SHA-1: दो जोड़ने हैं: (1) `eas credentials` में दिखने वाली upload key का SHA-1, और (2) Play Console → **Test and release → App integrity → App signing key** का SHA-1। दूसरा न जोड़ा तो Play से डाउनलोड हुई ऐप में Google लॉगिन फ़ेल होगा।
- तीनों client ID बैकएंड `.env` में (`GOOGLE_WEB_CLIENT_ID`, `GOOGLE_ANDROID_CLIENT_ID`, `GOOGLE_IOS_CLIENT_ID`) और Web + iOS वाले EAS में (नीचे) डालें।

## 3. Sign in with Apple
Apple Developer → Certificates, IDs & Profiles → Identifiers → `net.aleeclub.app` → **Sign In with Apple** चालू करें। EAS बिल्ड यह अपने-आप सेट कर देता है। बैकएंड में `APPLE_AUDIENCES=net.aleeclub.app` रहने दें।

---

## 4. ऐप बिल्ड करना (EAS)

```bash
cd frontend
npm install -g eas-cli
eas login
eas init            # नया EAS प्रोजेक्ट जोड़ेगा (पुराना projectId Emergent का था)
```

expo.dev → Project → **Environment variables** → `production` में डालें:

| Variable | उदाहरण |
|---|---|
| `EXPO_PUBLIC_BACKEND_URL` | `https://api.aleeclub.net` |
| `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` | `xxxx.apps.googleusercontent.com` |
| `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` | `yyyy.apps.googleusercontent.com` |
| `EXPO_PUBLIC_DELETE_ACCOUNT_URL` | `https://app.aleeclub.net/delete-account` |

फिर:
```bash
eas build -p android --profile production   # .aab बनेगा, EAS अपनी upload key से साइन करेगा
eas build -p ios --profile production       # Apple Developer अकाउंट से लॉगिन माँगेगा
```

> `android/` और `ios/` फ़ोल्डर रिपो में नहीं रखे जाते। EAS इन्हें `app.json` से हर बार नया बनाता है, इसलिए permissions और ID हमेशा `app.json` वाले ही रहेंगे।

## 5. वेब ऐप + एडमिन पैनल

```bash
cd frontend
EXPO_PUBLIC_BACKEND_URL=https://api.aleeclub.net npx expo export -p web
```
`dist/` फ़ोल्डर को किसी भी static host (Netlify, Vercel, Cloudflare Pages) पर `app.aleeclub.net` पर डालें। एडमिन पैनल वेब पर `/admin` पर खुलता है (एडमिन लॉगिन से)।

ये पेज स्टोर फ़ॉर्म में काम आएँगे:
- Privacy Policy: `https://app.aleeclub.net/privacy-policy`
- Terms: `https://app.aleeclub.net/legal/terms`
- Account deletion: `https://app.aleeclub.net/delete-account`

---

## 6. Google Play Console

1. **Create app** → नाम `Alee Club`, App, Free। पहली बार `.aab` अपलोड करते ही package `net.aleeclub.app` जुड़ जाएगा।
   - Contact email: वही डालें जो Admin → Content & Videos → Support email में है (अभी `alee_club97@yahoo.co.in`)।
2. **Testing**: अगर developer अकाउंट *personal* है और 13 नवंबर 2023 के बाद बना है, तो production से पहले **कम से कम 12 testers के साथ 14 दिन closed testing** ज़रूरी है। *Organization* अकाउंट पर यह शर्त नहीं है।
3. **App content**:
   - Privacy policy URL: ऊपर वाला।
   - **App access**: "All or some functionality is restricted" → रिव्यू अकाउंट का ईमेल/पासवर्ड दें।
   - **Ads**: No ads।
   - **Target audience**: 13–15, 16–17, 18+। ("Appeals to children" पूछे तो सच बताएँ: Kids इवेंट माता-पिता अपने अकाउंट से रजिस्टर करते हैं।)
   - **Content rating**: User-generated content: नहीं (फ़ोटो सिर्फ़ एडमिन/जज देखते हैं, दूसरे यूज़र नहीं)। Purchases: हाँ (असली इवेंट की फ़ीस)।
   - **Data safety** (नीचे टेबल)।
   - **Account deletion**: URL `https://app.aleeclub.net/delete-account`।
   - **Financial features**: None।
4. **Store listing**: नीचे वाला टेक्स्ट, 512×512 आइकन, 1024×500 feature graphic, कम से कम 2 फ़ोन स्क्रीनशॉट।

### Data safety
| Data | Collected | Shared | Optional? | क्यों |
|---|---|---|---|---|
| Name | Yes | No | Required | App functionality, Account management |
| Email address | Yes | No | Required | Account management |
| Phone number | Yes | No | Required | App functionality |
| Photos | Yes | No | Optional | App functionality |
| Other info (age, height, city, bio, guardian details) | Yes | No | Required | App functionality |
| Purchase history | Yes | No | Required | App functionality |
| Other user-generated content (bio, achievements) | Yes | **Yes** (AI score, सिर्फ़ जब यूज़र दबाए) | Optional | App functionality |

- Data encrypted in transit: **Yes**
- Users can request deletion: **Yes** (ऐप में और वेब लिंक से)
- Razorpay पेमेंट प्रोसेसर है, कार्ड/UPI डेटा ऐप इकट्ठा नहीं करती।

---

## 7. Apple App Store Connect

1. Apple Developer Program ($99/साल)। Trust/कंपनी के नाम से **Organization** अकाउंट बेहतर है (D-U-N-S नंबर चाहिए)।
2. App Store Connect → My Apps → **+** → Bundle ID `net.aleeclub.app`, SKU `aleeclub-app`। जो App ID मिले उसे `frontend/eas.json` में `ascAppId` में डालें।
3. **App Privacy**: "Data Not Used to Track You"। Contact Info (Name, Email, Phone), User Content (Photos, Other), Purchases, Identifiers (User ID) — सब "Linked to user", purpose "App Functionality"।
4. **Age rating** questionnaire भरें। Kids Category में **न** डालें।
5. **App Review Information**: रिव्यू अकाउंट ईमेल/पासवर्ड, और नोट: *"Registration fees are for physical pageant events in India and are paid with Razorpay (Guideline 3.1.3(e)). Accounts can be deleted in Profile → Delete my account."*
6. Screenshots: 6.9" iPhone (1320×2868)। iPad सपोर्ट बंद है, तो iPad screenshots नहीं चाहिए।
7. `eas submit -p ios` से बिल्ड भेजें → पहले **TestFlight** पर टेस्ट करें → फिर Submit for Review।

---

## 8. Store listing टेक्स्ट (सच्चा, जो ऐप में है वही)

**Short description (80 अक्षर तक)**
```
Apply for Miss & Mr Teen India, Kids and Mrs India auditions by Alee Club.
```

**Full description**
```
Alee Club is the official app for Alee Club pageants and auditions — home of Miss & Mr Teen India, one of the oldest teen pageants in India, directed by Rampguru Sambita Bose.

WHAT YOU CAN DO
• Browse upcoming auditions and events by city and category
• Register for an event and pay the registration fee securely with Razorpay (UPI, cards, net banking)
• Track your application from submission to screening, shortlist and selection
• Receive updates and announcements from the Alee Club team in the app
• Download your certificate when you are shortlisted or selected
• Build your profile with photos, bio and achievements

FOR FAMILIES
Participants under 18 are registered with a parent or guardian's consent. Parents register children for Kids events from their own account.

PRIVACY
We never see your card or UPI details. You can delete your account at any time from your profile.

Support: alee_club97@yahoo.co.in · www.aleeclub.net
```
(AI score और Phone OTP सर्वर पर चालू करने के बाद ही इनका ज़िक्र description में जोड़ें।)

---

## 9. लॉन्च से पहले आख़िरी जाँच
- [ ] सर्वर HTTPS पर लाइव, `.env` पूरा, `PAYMENTS_DEV_MOCK=false`
- [ ] Razorpay Live keys + webhook, एक असली ₹1 टेस्ट इवेंट से पेमेंट करके देखा
- [ ] Forgot password ईमेल आता है
- [ ] एडमिन ने डेमो इवेंट्स की फ़ीस, तारीख़ें और वेन्यू सही किए
- [ ] रिव्यू अकाउंट से लॉगिन होता है
- [ ] Android: Google लॉगिन Play से डाउनलोड हुई ऐप में चलता है (App signing SHA-1)
- [ ] iPhone: Sign in with Apple और Google दोनों चलते हैं
- [ ] Profile → Delete my account काम करता है, और वेब पर `/delete-account` खुलता है
