# AquaMarket integration setup

See [README.md](README.md) for the current project and daily workflow. These notes cover the provider settings needed when configuring a fresh Firebase or Vercel project.

## 1. Install dependencies
Keep service account credentials and private environment files local. Install dependencies:

```powershell
cd admin
npm ci
cd ../mobile
npm ci
```

Publish the updated Firestore rules in Firebase Console. The demo unpaid order button remains for compatibility; paid orders are only written by the authenticated server. Existing unpaid orders are not converted to paid. Admin fulfillment rejects unpaid orders (cancellation allowed). Existing orders and services are preserved.

## 2. Deploy admin/API
Use Vercel with admin as root directory, Vite preset, npm run build, dist output. Add existing four VITE_FIREBASE_* variables plus the following server-only variables. Never prefix secrets with VITE_ or EXPO_PUBLIC_. FIREBASE_SERVICE_ACCOUNT_JSON is the entire JSON private key content on one line (JSON.stringify), not its file path. Use the same Firebase project. Razorpay key ID must start with rzp_test_; enable auto capture in Razorpay test mode. Never use live keys.

```
FIREBASE_SERVICE_ACCOUNT_JSON=
RAZORPAY_KEY_ID=
RAZORPAY_KEY_SECRET=
RESEND_API_KEY=
EMAIL_FROM=
TEXTBEE_API_KEY=
TEXTBEE_DEVICE_ID=
```

Resend and TextBee are optional; Resend needs authorized sender/domain (test sender may only send to your own address). TextBee needs registered Android SMS gateway device, connectivity and SIM plan; carrier SMS charges may apply. Provider quotas/eligibility apply. In-app notifications do not need either service. To test server locally use `npx vercel dev` in admin (plain Vite does not run API functions). Vercel deployment may require account setup. Use the public HTTPS deployment for mobile testing.

In mobile/.env append:
```
EXPO_PUBLIC_API_BASE=https://your-actual-admin-deployment.vercel.app
```
Restart `npx expo start --clear`. Map picker uses Leaflet + OpenStreetMap standard tiles for low-volume demo use, includes attribution, no bulk caching. Enter a textual address and pick a map pin. Checkout opens browser, tap Open test checkout, use Razorpay test card from official docs, then return to app. Orders are pending until server verifies HMAC, order ID, amount, INR and captured status. Admin shows same Firestore order. This demo does not implement webhook reconciliation or abandoned checkout recovery; retry verification in the browser if capture is delayed. Do not deploy as a production store.

## 3. Notifications and dealer
In Profile save phone with +91 prefix only for a consenting test recipient. Approve a dealer from deployed admin; dealer price is recalculated server-side. Service booking and status changes generate Firestore notifications. See Profile for notification history. External delivery status is stored on each notification as submitted/failed; submitted is not guaranteed delivery.

FCM remote push requires a native Android build with Google Play services. Register `com.aquamarket.app` in the same Firebase project and save the Android client configuration to `mobile/google-services.json`. Expo's `app.config.js` picks up that file and registers the notifications plugin. Install Android Studio and a JDK, then run `npm run android` from `mobile/`. In **Profile**, tap **Enable remote notifications**. The API sends FCM notifications directly with Firebase Admin. Confirm receipt on an Android device.

## 4. Catalog images

The app bundles 50 AI-generated product illustrations. To populate missing hosted URLs in a matching seeded catalog, set `GOOGLE_APPLICATION_CREDENTIALS` to your Firebase service account file and load the Cloudinary settings from `automation/.env`.
```powershell
cd shared
npm ci
$env:GOOGLE_APPLICATION_CREDENTIALS = "$PWD\serviceAccountKey.json"
node --env-file=../automation/.env publish-catalog-images.mjs
```
The script preserves existing hosted images and copies confirmed URLs into the seed catalog.

## 5. Acceptance checklist
- Customer test checkout: pending → captured/paid, correct amount from Firestore, same order in admin without refresh.
- Wrong payment signature rejected; client cannot set paid.
- Dealer registration → approval → wholesale order with correct price.
- Map pin persists with delivery address; service request status updates on phone.
- Profile notifications appear, and email, SMS and native FCM arrive.
- The scheduled n8n run creates an Instagram post containing the generated image, caption and hashtags.
- The recording shows the live transaction and includes the workflow execution and resulting post.
