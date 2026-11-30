<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://github.com/user-attachments/assets/0aa67016-6eaf-458a-adb2-6e31a0763ed6" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/drive/1NFjIEVtVH_CjrkDAOf-HSdgeukqIwTA8

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Configure Firebase locally (kept out of Git via `.gitignore`):
   - Copy `.env.example` to `.env.local` and fill in your `VITE_FIREBASE_*` values (or copy `firebase-applet-config.example.json` to `firebase-applet-config.json`).
   - In Google Cloud Console → APIs & Services → Credentials, restrict your Firebase Browser API key to your allowed website HTTP referrers and Firebase/Identity Toolkit APIs.
3. Run the app:
   `npm run dev`
