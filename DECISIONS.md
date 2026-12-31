# Implementation decisions

## Native Android app
React Native and Expo allow the report form to use the camera and gallery. Native Firebase and Google sign-in require a matching native build. The project therefore uses an installed Android APK for demonstration.

## Shared session and live data
AuthContext holds the signed-in session. Firestore listeners keep report lists and dashboard totals current across screens. This gives prompt updates while connected, with additional reads as records change. A cached result alone cannot confirm a new submission.

## Protected media and status changes
The Express API verifies the account before privileged operations and keeps Cloudinary signing credentials on the server. This adds an upload step and a possible delay after server inactivity. Saving a decision with its notification in a Firestore transaction keeps those writes together.

## Support sender identity
A request stores the authenticated resident ID. The administrator view looks up the display name in the profile data already loaded for the dashboard. Identical names remain distinguishable by ID. A later name change appears on older requests. If the profile is unavailable, the stored ID remains useful. Each request accepts one administrator reply.

## Dashboard performance
The original code scanned the list four times for statuses, six times for months and once for problem categories. One loop now updates all three groups. Memoization reuses the result when the inputs stay the same. The test retains the previous calculation for reproducible comparison.

## Implementation references

Media [`fccc09b`](https://github.com/Dante26-ocean/baha-sumbong-mobile/commit/fccc09b) · Notifications [`506001e`](https://github.com/Dante26-ocean/baha-sumbong-mobile/commit/506001e) · Analytics [`2561bba`](https://github.com/Dante26-ocean/baha-sumbong-mobile/commit/2561bba) · Sender identity [`4b687b4`](https://github.com/Dante26-ocean/baha-sumbong-mobile/commit/4b687b4)
