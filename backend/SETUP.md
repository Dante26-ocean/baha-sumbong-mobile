# BahaSumbong Mobile • verification setup

This is a separate demo service for the Android project at commit `28e20c2`. Use only sample documents. Do not connect the existing website's Firebase project, Cloudinary environment or Render service. The ZIP has no credentials. The service cannot upload until you configure and deploy it.

## 1. Check the files locally

Install at the mobile project root on `feature/verification-submission`. In PowerShell run the following from that root.

```powershell
npx.cmd expo install expo-file-system
npx.cmd tsc --noEmit
npm.cmd --prefix backend ci
npm.cmd --prefix backend test
```

The second backend test skips unless a local Firestore emulator is available. It uses a demo project, simulated authentication and a fake image store. To run that test against an already running emulator, set `$env:FIRESTORE_EMULATOR_HOST = "127.0.0.1:8181"` for the test terminal, adjusting the port to match. Remove the variable after testing. Never point tests at a live database.

Review changes before committing. Include the new files under src, assets/images/verification/submitted.png, backend (including backend/.gitignore), firestore.rules and the root package files. Keep credentials, local .env files, node_modules and unrelated assets out of Git. Push only the feature branch for initial deployment.

## 2. Set up the separate service

1. Create a dedicated Cloudinary product environment for this demo. Keep its credentials in Render. No unsigned upload preset is needed.
2. Use a dedicated server service account for Firebase project `bahasumbong-mobile`. Grant only the Firestore document read/write and Firebase Auth user lookup access needed. Do not use the Android google-services.json as an Admin SDK key. A project owner should provision server credentials. Never paste private keys into chat or place them anywhere inside the repository.
3. Create a new Node web service on Render from the mobile repository and feature branch. Set root directory to `backend`, Node to 24, build command to `npm ci`, start command to `npm start` and health check path to `/health`. Do not point the old website at this service.
4. In the new Render service, add the mobile service account JSON as a secret file named `mobile-admin.json`. Supply these server environment variables.

| Name | Value |
| --- | --- |
| GOOGLE_APPLICATION_CREDENTIALS | /etc/secrets/mobile-admin.json |
| CLOUDINARY_CLOUD_NAME | Mobile environment cloud name |
| CLOUDINARY_API_KEY | Mobile environment API key |
| CLOUDINARY_API_SECRET | Mobile environment API secret |

5. Deploy and open the service's HTTPS address with `/health` appended. A response of `{"ok":true}` checks availability only. It does not test credentials or storage. If a free service sleeps, open this URL to warm it up before the demo.

## 3. Publish the matching Firestore rules

First save the current rules separately. Check for changes since you shared them. In the Firebase console for **bahasumbong-mobile**, open Firestore Database → Rules. Compare the complete root firestore.rules file, then publish it before accepting any submissions. Leave the other Firebase project alone. Do not enable test mode.

The server verifies a Firebase ID token, checks the resident's own profile and accepts only the initial or a previously rejected registration. It uploads to Cloudinary with authenticated delivery and writes users/{uid} and verificationRequests/{uid} together. Residents cannot submit directly via Firestore. An administrator must update both statuses in a single batch. No new report-photo ownership checks are included.

## 4. Connect Expo

Add this variable on a new line in the existing root .env.local. Replace the example with your own new Render service origin, without /health or any other path. Keep your Google client ID.

```dotenv
EXPO_PUBLIC_VERIFICATION_API_URL=https://YOUR-MOBILE-SERVICE.onrender.com
```

Use the same public URL on EAS. This is the only new app variable.

```powershell
$api = Read-Host "Enter the mobile service HTTPS origin"
$api = $api.Trim().TrimEnd('/')
if ($api -notmatch '^https://[a-zA-Z0-9.-]+$') { throw "Invalid origin." }
if ((Invoke-RestMethod -Uri "$api/health").ok -ne $true) { throw "Health check failed." }
eas.cmd env:set --scope project --name EXPO_PUBLIC_VERIFICATION_API_URL --type string --value "$api" --visibility plaintext --environment development --environment preview
```

After successful configuration and rules publication, bundle with `npx.cmd expo export:embed --eager --platform android --dev false`. Test a new preview APK with `eas.cmd build --platform android --profile preview` when ready. An older APK without the picker cannot test this flow.

## 5. Test with a generated sample photo

- Sign in with a test Google resident. Cancel a selection and confirm no submission. Then submit a clear sample JPEG, PNG or WebP image up to 8 MiB and 25 megapixels. The service re-encodes a single still as JPEG at up to 2200 pixels on its longest edge and removes metadata. The app sends the original file to the server over HTTPS.
- Check for one authenticated image under bahasumbong-mobile/certificates in the mobile Cloudinary environment. The matching request must contain residentId, certificateId, status and submittedAt. Both documents must say pending. A pending resident must return to the waiting screen on another sign-in.
- A connection interruption can leave the result unknown. Check the database before retrying. Confirmed rejected requests support replacement. The administrator review UI and protected admin image viewing endpoint are separate work.
- For a demo, remove test images and records after testing. Failed cleanup or an interrupted upload can leave orphaned images. Check service logs and reconcile against current requests before removing anything. This starter has no automated retention policy, OCR, email service or guaranteed review time. Define retention, consent, administrator access, abuse controls and incident procedures before handling any real identity data.

## Reference documentation

- https://firebase.google.com/docs/firestore/security/rules-conditions
- https://firebase.google.com/docs/firestore/manage-data/transactions
- https://firebase.google.com/docs/auth/admin/manage-sessions
- https://cloudinary.com/documentation/control_access_to_media
- https://render.com/docs/configure-environment-variables
- https://docs.expo.dev/guides/environment-variables/
