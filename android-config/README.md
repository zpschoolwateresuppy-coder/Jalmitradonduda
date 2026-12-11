# JalMitra - Production Push Notification System Configuration Guide
This folder contains the complete native Android configuration and class files required to achieve 100% reliable background and killed-state push notifications when wrapping the progressive web application (PWA) into an APK or Native Android Container.

---

## 🚀 Key Fixes Implemented (End-to-End)

1. **Service Worker Promise Threading Keepalive**: 
   Updated `/public/firebase-messaging-sw.js` to hook directly into the standard `push` event using `event.waitUntil()`. This keeps the browser background worker process alive when the PWA is closed, preventing the OS from prematurely terminating the thread during payload receipt.
2. **Alert De-Duplication**: 
   Standardized `tag: notifId` in both client-side and background service handlers to elegantly merge multiple payloads representing the same alert, eliminating triple or double buzz cards.
3. **Android Custom High-Intensity Channel Hook**: 
   Constructed notification channels like `jalmitra_water_alerts` with maximum severity (`IMPORTANCE_HIGH` / `PRIORITY_MAX`) to guarantee heads-up visual popups on mobile devices.
4. **Secured Session Cleanup**: 
   Integrated automatic FCM Token sweeping directly into `handleLogout` in both `UserHome.tsx` and `OperatorDashboard.tsx`, purging tokens from Firestore on log out to block unwanted orphan alarms.
5. **Admin Groundwork for Diagnostics**: 
   Subscribed operators to `user_tokens` collections using the ID `'all'` to ensure broadcast debug pings ("Trigger Server Push Test") successfully register and reach developers.

---

## 📱 Native Android Configuration Files

We have generated and provided the precise files ready for direct integration:

1. **`AndroidManifest.xml`**: Defines vital push permissions, declares receivers (`BootReceiver`) to restart listeners on phone boot, declares the message service thread, and sets default push colors/icons.
2. **`MyFirebaseMessagingService.kt`**: Creates High-Importance channels programmatically, handles both `notification` and raw `data` payloads, handles background CPU wake states, and renders heads-up notifications.
3. **`BootReceiver.kt`**: Wakes up background threads immediately upon phone boot to ensure notifications work on **Device Restart**.

---

## ⚡ Overriding Battery Optimization and Background Restrictions

Mobile operating systems (especially Android skins like MIUI, EMUI, ColorOS, OneUI) frequently suspend background JavaScript engines to save power. To achieve 100% background delivery, please configure:

### 1. Web / PWA Level (Chrome & Firefox)
- Ask users to add the web app to their home screen (**Add to Home Screen / Install PWA**). When a PWA is installed, the Android OS assigns it a higher background scheduling priority.
- Guides on enabling Chrome notifications:
  1. Open phone **Settings** > **Apps** > **Chrome**.
  2. Tap **Notifications** and ensure **All Notifications** is checked.

### 2. Native Wrapper / APK (Capacitor / Cordova / Java)
- **Request Ignore Battery Optimizations Dialog**:
  Add this code to your native `MainActivity` to request unrestricted battery access:
  ```kotlin
  import android.content.Intent
  import android.net.Uri
  import android.provider.Settings
  import android.os.PowerManager

  val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
  if (!pm.isIgnoringBatteryOptimizations(packageName)) {
      val intent = Intent().apply {
          action = Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS
          data = Uri.parse("package:$packageName")
      }
      startActivity(intent)
  }
  ```
- **Allow Autostart / Background Run**:
  Instruct users on OEM brands to enable "Autostart / Background run" for the app under their battery or security settings (e.g., *Settings > Apps > Autostart*).

---

## 🧪 Quick Test & Debugging Steps

Follow these steps to diagnose push delivery:

1. **Confirm Status in Dashboard**:
   - Open the **System Testing & Debug** (`TestDashboard`) inside settings.
   - Confirm **Service Worker** reports `ACTIVE` and **Notification Status** reads `granted`.
2. **Trigger Local System Alert**:
   - Click **Send Test Notification**. This verifies the client service worker can successfully render notification bubbles using system configurations.
3. **Trigger Server-Authenticated Push**:
   - Log in as operator/admin.
   - Click **Trigger Server Push Test** from the debugging console.
   - This writes an unsent item into the Firestore `notifications` collection.
   - Observe server console logs inside `server.ts`. It will stream:
     `[FCM Server] Sending payload for notif <notifId> to token...`
     And output the outcome (`FCM Results: X success, Y fail`).
4. **Killed App Delivery Verification**:
   - Fully close the browser tabs or swipe-kill the wrapped APK.
   - Trigger the Test Notification again. The Android notification bar should display the alert within seconds!
