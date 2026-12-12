# Alee Club ऑडिशन प्लेटफ़ॉर्म — नए फ़ीचर और सेटअप

## क्या-क्या जुड़ा
- **स्मूथ रजिस्ट्रेशन**: "Myself / My child" चुनें, प्रोफ़ाइल से फ़ॉर्म अपने-आप भरता है, स्टेप इंडिकेटर, पहले से रजिस्टर्ड होने पर "Pay now / Track" दिखता है, एक पैरेंट कई बच्चों को रजिस्टर कर सकता है।
- **ऑडिशन ट्रैकर** (`/track/<id>`): राउंड, कॉल-लेटर (तारीख, समय, जगह, रोल नंबर), फ़ीस बाकी, इवेंट अपडेट, वोटिंग लिंक, जीते हुए टाइटल, पब्लिक-कंसेंट स्विच।
- **Stars टैब**: फ़्री फ़ैन वोटिंग (People's Choice), रिज़ल्ट, स्टार स्टोरीज़। होम पर कैंपेन बैनर और लाइव वोटिंग।
- **एडमिन**: Rounds & Auditions, Fan Voting, Results, Star Stories, Campaigns & Banners।
- **वेबसाइट**: `#spotlight` सेक्शन (लाइव वोटिंग, रिज़ल्ट, स्टार स्टोरीज़) जो API `/api/public/highlights` से आता है।

## नियम (Play / App Store)
- वोटिंग हमेशा फ़्री है। वोट कभी बेचें नहीं, क्योंकि पैसे वाले वोट को स्टोर जुआ मानते हैं।
- पब्लिक वोटिंग या रिज़ल्ट में वही कैंडिडेट दिखेगा जिसने सहमति दी हो। 18 से कम उम्र वालों के लिए गार्डियन की सहमति ज़रूरी है।
- प्रमोशन वाले कैंपेन उन्हें नहीं जाते जिन्होंने "Offers & promotions" बंद किया है।

## सर्वर पर डिप्लॉय
1. `pip install -r requirements.txt` चलाएँ (नया पैकेज `h2`, जो iPhone पुश के लिए है)।
2. `sudo systemctl restart aleeclub.service` चलाएँ। शेड्यूलर (कैंपेन और रिज़ल्ट) अपने-आप चलता है। इसे बंद करना हो तो `.env` में `SCHEDULER_ENABLED=false` रखें। अगर uvicorn एक से ज़्यादा worker के साथ चलता है, तब भी हर कैंपेन सिर्फ़ एक बार जाता है।
3. वेबसाइट के डोमेन (जैसे `https://aleeclub.io`) को `.env` के `ALLOWED_ORIGINS` में जोड़ें।
4. वेब ऐप फिर से बनाएँ: `cd frontend && yarn install && npx expo export -p web`।

## फ़ोन पुश नोटिफ़िकेशन (वैकल्पिक)
पुश सेट न हो तो भी इन-ऐप नोटिफ़िकेशन काम करते रहते हैं।
- **Android (Firebase)**:
  1. Firebase में प्रोजेक्ट बनाएँ और उसमें Android ऐप `net.aleeclub.app` जोड़ें।
  2. `google-services.json` फ़ाइल `frontend/` में रखें (इसे commit न करें), फिर नया AAB बनाएँ।
  3. सर्वर पर Firebase का service-account JSON रखें और `.env` में `FCM_SERVICE_ACCOUNT_FILE=/path/to/file.json` जोड़ें।
- **iPhone (APNs)**: Apple Developer में Keys > APNs key (.p8) बनाएँ। फिर `.env` में यह जोड़ें: `APNS_KEY_FILE=/path/AuthKey.p8`, `APNS_KEY_ID=...`, `APNS_TEAM_ID=...`। TestFlight या dev build पर टेस्ट करने के लिए `APNS_SANDBOX=true` भी रखें।
