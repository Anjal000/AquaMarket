# AquaMarket

Android water purifier storefront, Vercel admin panel, and daily AI product publishing workflow for Califnco Round 1.

## Project links

- [Admin panel](https://aquamarket-admin.vercel.app/)
- [Android app source](mobile/)
- [Admin and checkout API source](admin/)
- [n8n workflow](automation/n8n-workflow.json)

## Run the apps

The Android app uses Firebase Auth and Firestore. Configure `mobile/.env` from its example. In Firebase, register `com.aquamarket.app` and place its `google-services.json` in `mobile/`. Expo loads the Android configuration and notifications plugin from `app.config.js`.

```powershell
cd mobile
npm ci
npm run android
```

To make a standalone test APK on Windows, run `npx expo prebuild --platform android` from `mobile/`, then run `.\gradlew.bat :app:assembleRelease` from `mobile/android/`. Set `JAVA_HOME` and `ANDROID_HOME` to your JDK and Android SDK before building. The APK is under `mobile/android/app/build/outputs/apk/release/`.

Use a native Android build with Google Play services to test FCM. Grant notification permission from **Profile → Enable remote notifications**. Configure the sender and SMS gateway as described in [SETUP.md](SETUP.md), then confirm delivery on a consenting test recipient's device. The 50 catalog images are bundled as fallbacks for hosted images. To publish bundled images for a seeded catalog, run `publish-catalog-images.mjs` from `shared/` with the Firebase service account configured and the automation environment loaded. It fills missing images for matching product records.

For local admin development, set the Firebase variables in `admin/.env`, then run `npm ci` followed by `npm run dev` from `admin/`. Use the Vercel deployment for server checkout and admin actions, or use a local Vercel development server with the server environment configured. Set up an approved admin profile for testing and use Razorpay test mode.

## Daily Instagram workflow

The Node script uses Groq for the caption and hashtags, Cloudflare Workers AI for the image, and Cloudinary for a public JPEG. It uses Cloudflare Workers AI as the alternative to Hugging Face because the project already had a configured Cloudflare endpoint and the preview verified image generation through it. The n8n workflow is configured for 9:00 a.m. India time.

1. Use the settings in `automation/.env.example` to configure your private `automation/.env`. For a professional account using [Instagram Login](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login/get-started), set `META_LOGIN_TYPE=instagram`, save the Instagram User access token from the App Dashboard in `META_ACCESS_TOKEN`, and set `META_API_VERSION` to a supported version such as `v27.0`. The token needs `instagram_business_basic` and `instagram_business_content_publish`. The script can read the account ID from the token. For Facebook Login, set `META_LOGIN_TYPE=facebook` and provide the Facebook Page token and the linked professional Instagram account ID.
   From `automation/`, run `node --env-file=.env daily-post.mjs --check-instagram` to confirm the token resolves to your intended account.
2. From `automation/`, preview generation with `node --env-file=.env daily-post.mjs`.
3. On the machine that will run the workflow, start the local instance with `docker compose up -d`. Open `http://localhost:5678`, create the local n8n owner account, and import `n8n-workflow.json`.
4. Publish the workflow after configuring Meta and keep the machine and container running. In **Executions**, check the scheduled run and confirm that the matching image, caption, and hashtags appear on Instagram. The script records successful publication in `last-post.json`.

## Submission recording

Record a live Android checkout sequence showing the same order ID on the phone, in the admin panel without refreshing, and in Firestore. Include the map pin, captured Razorpay test payment, delivered notifications, dealer approval and bulk order, and the scheduled n8n run with its Instagram post. Keep the video at or below three minutes, enable link viewing, and include the project links and recording in the official invitation form.
