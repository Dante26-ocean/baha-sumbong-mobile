# BahaSumbong Mobile

**A Flood-Prone Area & Drainage Mapping System**

Team CodeFlow · IT 313 · Mobile Programming · USTP Villanueva Campus

BahaSumbong lets residents in Tagoloan, Misamis Oriental place a flooding or drainage problem on a map, attach photos and follow its progress. Administrators verify residents, review evidence, manage reports and respond to questions.

This Android project is a classroom demonstration. It does not forecast floods, dispatch responders or confirm that a public agency has acted.

[Source repository](https://github.com/Dante26-ocean/baha-sumbong-mobile) · [Design decisions](DECISIONS.md) · [Team contributions](CONTRIBUTIONS.md)

## Try the app

- Android source revision · [`944c657`](https://github.com/Dante26-ocean/baha-sumbong-mobile/commit/944c657) (main)
- Final Android preview · [Open the Android preview build on Expo](https://expo.dev/accounts/dantss-team/projects/baha-sumbong-mobile/builds/e512e994-ba8f-4a69-9d87-46ce11fa1690)
- Recorded walkthrough · [Watch the final demonstration](https://drive.google.com/file/d/1iR4lpwZH8Z7k3k3ykF1j73QEAMjnKSNe/view?usp=sharing) (19:50)
- Demo access · obtain the designated Google test account and administrator access privately from the project presenter. No public administrator signup is available.

Install the APK from the final EAS build on an Android phone with internet access. Start signed out. For a first-time resident, select Google sign-in, confirm the account and submit a sample certificate. An administrator reviews the request before the resident can submit reports. Use synthetic documents and nonidentifying photos.

| Resident | Administrator |
|---|---|
| Submit a certificate and check the decision | Search, preview, approve, decline, archive and restore requests |
| Choose a map location and submit one to three photos | Inspect reports, photos, map markers and dashboard charts |
| Track status in My Reports and the notification inbox | Move a pending report to In Progress, then Resolved, or reject it with a reason |
| Edit the profile, read FAQs and submit a question | Identify the sender by current profile name and resident ID, then reply once |

<img src="docs/notifications.png" width="270" alt="Resident notification inbox with approval and report updates">

*Development preview of the resident inbox with sample data.*

## How the app fits together

```mermaid
flowchart TD
  A[Firebase Authentication] --> B[AuthContext and session]
  B --> C[Resident screens]
  B --> D[Administrator screens]
  E[Camera and gallery] --> C
  C --> F[Mobile services]
  D --> F
  F --> G[Express API on Render]
  F <-->|Authorized reads and updates| H[(Cloud Firestore)]
  G <-->|Admin SDK| H
  G <-->|Protected photos| I[Cloudinary]
  J[OpenStreetMap tiles] --> K[Map views]
  K --> C
  K --> D
```

The app uses React Native, Expo SDK 58, Expo Router and TypeScript. Firebase Authentication identifies the account. Firestore listeners update screens as records change. The Node.js API verifies requests and handles protected images, report decisions and support replies. Notifications appear inside the app.

## Run from source

Use Node.js 24, npm, Git, Android tooling and access to the configured Firebase and Expo projects. The native Firebase and Google sign-in modules require a native build. Use the installed APK for the demonstration.

1. Clone the project and install its dependencies.

```powershell
git clone https://github.com/Dante26-ocean/baha-sumbong-mobile.git
Set-Location baha-sumbong-mobile
npm.cmd ci
Copy-Item .env.example .env.local
```

2. Set `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` to the project's Google web client ID and `EXPO_PUBLIC_VERIFICATION_API_URL` to the HTTPS backend origin. Supply the matching Android Firebase configuration as `google-services.json` in the project root. Ensure the signing certificate matches the registered Android app. Keep server keys out of public Expo variables.
3. For local development, connect an Android device or start an emulator and run `npx.cmd expo run:android`. To reproduce the preview build with the configured EAS account, supply the same client configuration in the preview environment, including `GOOGLE_SERVICES_JSON` as a file variable, then run `eas.cmd build --platform android --profile preview`.
4. The deployed API can be used directly. To run a separate API instance, install dependencies in `backend` with `npm.cmd ci`. Set `GOOGLE_APPLICATION_CREDENTIALS` to the server-only service account file path and supply `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` and `CLOUDINARY_API_SECRET` through the server environment. Run `npm.cmd start` there. The mobile client requires a reachable HTTPS origin. The server checks the configured Firebase project ID. Review `firestore.rules` before deploying a separate environment.

## Tests and performance

Run from the repository root.

```powershell
npm.cmd test
npm.cmd run typecheck
```

The five dashboard tests cover Manila calendar boundaries, status badges, loading and error states, empty and populated dashboards, and equivalent chart output. Component tests replace native controls with text-only hosts. Device testing covers navigation, permission prompts and actual uploads. The separate API integration suite uses an isolated Firestore emulator at `127.0.0.1:8181`.

| Chart calculation on 10,000 generated reports | Before | After |
|---|---:|---:|
| Passes through reports | 11 | 1 |
| Report row reads | 110,000 | 10,000 |

The test checks the same output for both calculations. The reduction of 90.9% measures row reads. Device speed and network latency were not measured.

## Verification and limitations

The developer confirmed the updated Android APK worked after the support sender change. The administrator can distinguish residents with matching names by their account IDs. The displayed name follows the current profile.

The local dashboard suite passed five tests. The separate backend suite passed nine tests against the Firestore emulator. These checks cover different paths. To repeat the backend suite, start an isolated Firestore emulator on 127.0.0.1 port 8181, then run the commands below in a separate PowerShell window from the repository root.

```powershell
Set-Location backend
npm.cmd ci
$env:FIRESTORE_EMULATOR_HOST = "127.0.0.1:8181"
npm.cmd test
```

Check the skipped count before reporting the results. Tests that require the emulator can be skipped when it is unavailable.

The app needs connectivity to confirm submissions. The hosted API can take time to respond after inactivity. Notifications appear inside the app. Each support question accepts one administrator reply. A future improvement would let residents save drafts offline.

## Functionality log

[Watch the 19:50 walkthrough](https://drive.google.com/file/d/1iR4lpwZH8Z7k3k3ykF1j73QEAMjnKSNe/view?usp=sharing) · [Presentation credits](CONTRIBUTIONS.md#recorded-walkthrough)

Each time marks the start of a feature label in the video, rounded down to the nearest second. The presenter column identifies the speaker. Dante Jr. C. Mamaran operates the phone throughout. The team explains storage and account checks using the app screens.

| Functionality | Shown at (mm:ss) | Presented by |
| --- | --- | --- |
| Project introduction | 00:06 | Dante Jr. C. Mamaran |
| Team CodeFlow | 00:16 | Dante Jr. C. Mamaran |
| App launch | 00:29 | Dante Jr. C. Mamaran |
| Administrator sign-in | 00:44 | Dante Jr. C. Mamaran |
| Resident sign-in | 00:58 | Dante Jr. C. Mamaran |
| Account confirmation | 01:07 | Dante Jr. C. Mamaran |
| Resident verification | 01:18 | Dante Jr. C. Mamaran |
| Camera permission | 01:37 | Dante Jr. C. Mamaran |
| Certificate preview | 01:51 | Dante Jr. C. Mamaran |
| Certificate upload | 02:01 | Dante Jr. C. Mamaran |
| Registration submitted | 02:14 | Dante Jr. C. Mamaran |
| Pending registration | 02:22 | Dante Jr. C. Mamaran |
| Administrator home | 02:30 | Dante Jr. C. Mamaran |
| Report map | 02:43 | Dante Jr. C. Mamaran |
| Status distribution | 02:54 | Dante Jr. C. Mamaran |
| Monthly submissions | 03:06 | Dante Jr. C. Mamaran |
| Problem types | 03:12 | Dante Jr. C. Mamaran |
| Recent reports | 03:17 | Dante Jr. C. Mamaran |
| Verification requests | 03:23 | Dante Jr. C. Mamaran |
| Resident details | 03:42 | Dante Jr. C. Mamaran |
| Manual review | 03:52 | Dante Jr. C. Mamaran |
| Document viewer | 04:01 | Dante Jr. C. Mamaran |
| Approve a resident | 04:06 | Dante Jr. C. Mamaran |
| Resident dashboard | 04:19 | Dante Jr. C. Mamaran |
| Resident interface | 04:34 | Cherry Rose T. Dalapag |
| Dashboard actions | 04:55 | Cherry Rose T. Dalapag |
| Map pins | 05:10 | Cherry Rose T. Dalapag |
| Location details | 05:45 | Cherry Rose T. Dalapag |
| Recent submissions | 05:57 | Cherry Rose T. Dalapag |
| Report workflow | 06:19 | Rahyen U. Plasabas |
| Report details | 06:42 | Rahyen U. Plasabas |
| Mobile framework | 06:54 | Rahyen U. Plasabas |
| Form validation | 07:00 | Rahyen U. Plasabas |
| Photo options | 07:15 | Rahyen U. Plasabas |
| Server request | 07:21 | Rahyen U. Plasabas |
| Account checks | 07:31 | Rahyen U. Plasabas |
| Photo storage | 07:46 | Rahyen U. Plasabas |
| Report storage | 07:53 | Rahyen U. Plasabas |
| Retrieve evidence | 08:02 | Rahyen U. Plasabas |
| Status updates | 08:09 | Rahyen U. Plasabas |
| Submit a report | 08:32 | Rahyen U. Plasabas |
| My Reports | 08:46 | Daisy O. Rementizo |
| Report tracking | 09:02 | Daisy O. Rementizo |
| Help and Support | 09:20 | Daisy O. Rementizo |
| Frequently asked questions | 09:26 | Daisy O. Rementizo |
| Contact Us | 09:37 | Daisy O. Rementizo |
| Open requests | 09:54 | Daisy O. Rementizo |
| Support conversation | 10:06 | Daisy O. Rementizo |
| Resident identification | 10:18 | Daisy O. Rementizo |
| Support notification | 10:34 | Daisy O. Rementizo |
| Administrator reply | 10:40 | Daisy O. Rementizo |
| Report a Problem | 10:53 | Dante Jr. C. Mamaran |
| Select a location | 10:58 | Dante Jr. C. Mamaran |
| Map controls | 11:08 | Dante Jr. C. Mamaran |
| Place a pin | 11:13 | Dante Jr. C. Mamaran |
| Address or landmark | 11:27 | Dante Jr. C. Mamaran |
| Problem type | 11:36 | Dante Jr. C. Mamaran |
| Title and priority | 11:55 | Dante Jr. C. Mamaran |
| Description | 11:59 | Dante Jr. C. Mamaran |
| Add photos | 12:09 | Dante Jr. C. Mamaran |
| Review the report | 12:19 | Dante Jr. C. Mamaran |
| Submit and confirm | 12:32 | Dante Jr. C. Mamaran |
| View My Reports | 12:40 | Dante Jr. C. Mamaran |
| Saved report details | 12:53 | Dante Jr. C. Mamaran |
| My Profile | 13:09 | Dante Jr. C. Mamaran |
| Edit Profile | 13:14 | Dante Jr. C. Mamaran |
| Change photo | 13:19 | Dante Jr. C. Mamaran |
| Crop and preview | 13:26 | Dante Jr. C. Mamaran |
| Contact details | 13:31 | Dante Jr. C. Mamaran |
| Save changes | 13:41 | Dante Jr. C. Mamaran |
| Sign in again | 13:52 | Dante Jr. C. Mamaran |
| Profile retrieval | 14:01 | Dante Jr. C. Mamaran |
| Terms and Conditions | 14:05 | Dante Jr. C. Mamaran |
| Help topics | 14:09 | Dante Jr. C. Mamaran |
| Read a support reply | 14:22 | Dante Jr. C. Mamaran |
| About Us | 14:31 | Dante Jr. C. Mamaran |
| Community map | 14:36 | Dante Jr. C. Mamaran |
| Saved locations | 14:40 | Dante Jr. C. Mamaran |
| Map markers | 14:54 | Dante Jr. C. Mamaran |
| Open a mapped report | 15:05 | Dante Jr. C. Mamaran |
| Resident menu | 15:23 | Dante Jr. C. Mamaran |
| Log out | 15:28 | Dante Jr. C. Mamaran |
| Administrator dashboard | 15:36 | Dante Jr. C. Mamaran |
| Report analytics | 15:47 | Dante Jr. C. Mamaran |
| New report notification | 16:18 | Dante Jr. C. Mamaran |
| Review a report | 16:23 | Dante Jr. C. Mamaran |
| Photo evidence | 16:28 | Dante Jr. C. Mamaran |
| Report decision | 16:48 | Dante Jr. C. Mamaran |
| Set In Progress | 16:53 | Dante Jr. C. Mamaran |
| Notification inbox | 17:04 | Dante Jr. C. Mamaran |
| Verification filters | 17:15 | Dante Jr. C. Mamaran |
| Archive a request | 17:20 | Dante Jr. C. Mamaran |
| Archived requests | 17:29 | Dante Jr. C. Mamaran |
| Restore a request | 17:33 | Dante Jr. C. Mamaran |
| Community Reports | 17:39 | Dante Jr. C. Mamaran |
| Report filters | 17:43 | Dante Jr. C. Mamaran |
| Report search | 17:48 | Dante Jr. C. Mamaran |
| Administrator map | 17:57 | Dante Jr. C. Mamaran |
| Multiple photos | 18:09 | Dante Jr. C. Mamaran |
| Support Requests | 18:19 | Dante Jr. C. Mamaran |
| Unread notifications | 18:33 | Dante Jr. C. Mamaran |
| Mark all as read | 18:37 | Dante Jr. C. Mamaran |
| Reopen a report | 18:45 | Dante Jr. C. Mamaran |
| Project purpose | 19:01 | Dante Jr. C. Mamaran |
| Reporting from home | 19:09 | Dante Jr. C. Mamaran |
| Closing remarks | 19:34 | Dante Jr. C. Mamaran |
