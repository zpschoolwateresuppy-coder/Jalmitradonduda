package com.jalmitra.app

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.media.RingtoneManager
import android.os.Build
import android.os.PowerManager
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.work.*
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import java.util.concurrent.TimeUnit

class MyFirebaseMessagingService : FirebaseMessagingService() {

    companion object {
        private const val TAG = "JalMitraFCMService"
        private const val CHANNEL_ID = "jalmitra_water_alerts"
        private const val CHANNEL_NAME = "JalMitra Water Alerts (जलमित्र पाणी सूचना)"
        private const val CHANNEL_DESC = "Notifications regarding village water supply schedules and alerts."
    }

    override fun onCreate() {
        super.onCreate()
        Log.d(TAG, "[OS Kill Guard] MyFirebaseMessagingService created / started successfully by OS.")
        createNotificationChannel()
    }

    override fun onNewToken(token: String) {
        Log.d(TAG, "Refreshed FCM registration token: $token")
        sendTokenToWebServer(token)
    }

    override fun onMessageReceived(remoteMessage: RemoteMessage) {
        Log.d(TAG, "[FCM RAW RECEIVED] Inbound FCM signal triggered onMessageReceived.")
        Log.d(TAG, "[FCM SENDER] Message From: ${remoteMessage.from}")
        Log.d(TAG, "[FCM MESSAGE ID] ID: ${remoteMessage.messageId}")

        // Check and acquire wake lock
        val powerManager = getSystemService(Context.POWER_SERVICE) as PowerManager
        val isScreenOn = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.KITKAT_WATCH) {
            powerManager.isInteractive
        } else {
            @Suppress("DEPRECATION")
            powerManager.isScreenOn
        }
        Log.d(TAG, "[POWER DIAGNOSTIC] Device Screen Interactive: $isScreenOn")
        
        val wakeLock = powerManager.newWakeLock(
            PowerManager.PARTIAL_WAKE_LOCK,
            "JalMitra::BackgroundPushWakeLock"
        )
        // Acquire CPU to prevent premature CPU sleep / device OS killing the thread
        Log.d(TAG, "[WAKELOCK] Acquiring partial wake lock for 5000ms...")
        wakeLock.acquire(5000)

        try {
            var title = "JALMITRA | जलमित्र 🔔"
            var body = "नवीन पाणी पुरवठा अपडेट उपलब्ध आहे / New Water Supply Update Available"
            var notifId = System.currentTimeMillis().toInt()
            var url = "/"

            // Use proper WorkManager fallback to schedule background recovery if the payload processing is delayed
            scheduleBackgroundBackupGuard(remoteMessage)

            // Parse raw data payload manually
            if (remoteMessage.data.isNotEmpty()) {
                Log.d(TAG, "[FCM PAYLOAD DATA] Received custom payload fields: ${remoteMessage.data}")
                remoteMessage.data["title"]?.let { title = it }
                remoteMessage.data["body"]?.let { body = it }
                remoteMessage.data["url"]?.let { url = it }
                remoteMessage.data["notifId"]?.let {
                    try { notifId = it.hashCode() } catch (e: Exception) {}
                }
            } else {
                Log.w(TAG, "[FCM PAYLOAD EMPTY] Empty raw data payload! Generating high-priority local fallback container.")
            }

            // Parse notification fields as fallback/override
            remoteMessage.notification?.let {
                Log.d(TAG, "[FCM PAYLOAD NOTIFICATION] Received notification fields: title=${it.title}, body=${it.body}")
                it.title?.let { t -> title = t }
                it.body?.let { b -> body = b }
            }

            // Render native UI card
            Log.d(TAG, "[NOTIFICATION RENDER START] Invoking builder container for ID: $notifId")
            showNotification(title, body, url, notifId)
            Log.d(TAG, "[NOTIFICATION RENDER SUCCESS] Notification delivered to Android OS tray.")

        } catch (e: Exception) {
            Log.e(TAG, "[NOTIFICATION FAILURE] Failed to parse or show push card, delivering emergency local fallback", e)
            showFallbackEmergencyNotification()
        } finally {
            if (wakeLock.isHeld) {
                wakeLock.release()
                Log.d(TAG, "[WAKELOCK] Released wake lock successfully.")
            }
        }
    }

    private fun showNotification(title: String, body: String, url: String, notifId: Int) {
        val intent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
            putExtra("target_url", url)
        }
        
        val pendingIntent = PendingIntent.getActivity(
            this, 
            notifId, 
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val soundUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)
        val defaultVibration = longArrayOf(300, 100, 300, 100, 400)

        val notificationBuilder = NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_notification_water)
            .setContentTitle(title)
            .setContentText(body)
            .setAutoCancel(true)
            .setSound(soundUri)
            .setVibrate(defaultVibration)
            .setPriority(NotificationCompat.PRIORITY_MAX) // Heads-up display
            .setCategory(NotificationCompat.CATEGORY_ALARM) // Bypasses focus restrictions
            .setContentIntent(pendingIntent)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)

        val notificationManager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        notificationManager.notify(notifId, notificationBuilder.build())
    }

    private fun showFallbackEmergencyNotification() {
        val title = "JALMITRA | जलमित्र 🔔"
        val body = "नवीन पाणी पुरवठा अपडेट! (New Water Update Details Online)"
        val notifId = 999999
        showNotification(title, body, "/", notifId)
    }

    /**
     * Schedules a WorkManager job as a recovery sync fallback if the OS killed the app.
     */
    private fun scheduleBackgroundBackupGuard(remoteMessage: RemoteMessage) {
        try {
            Log.d(TAG, "[WORKMANAGER] Enqueuing rapid background sync task to guarantee service worker stay-alive...")
            val data = Data.Builder()
                .putString("title", remoteMessage.data["title"] ?: "JalMitra Update")
                .putString("body", remoteMessage.data["body"] ?: "Check supply schedule details.")
                .putString("url", remoteMessage.data["url"] ?: "/")
                .build()

            val syncRequest = OneTimeWorkRequest.Builder(NotificationSyncWorker::class.java)
                .setInputData(data)
                .setInitialDelay(5, TimeUnit.SECONDS) // Dynamic delay recovery
                .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 10, TimeUnit.SECONDS)
                .build()

            WorkManager.getInstance(this).enqueueUniqueWork(
                "jalmitra_notif_sync_recovery",
                ExistingWorkPolicy.REPLACE,
                syncRequest
            )
            Log.d(TAG, "[WORKMANAGER] Unique work enqueued successfully.")
        } catch (e: Exception) {
            Log.e(TAG, "[WORKMANAGER ERROR] WorkManager not initialized or failed to enqueue: ${e.message}")
        }
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val importance = NotificationManager.IMPORTANCE_HIGH
            val channel = NotificationChannel(CHANNEL_ID, CHANNEL_NAME, importance).apply {
                description = CHANNEL_DESC
                enableLights(true)
                enableVibration(true)
                vibrationPattern = longArrayOf(300, 100, 300, 100, 400)
                setBypassDnd(true)
            }
            
            val notificationManager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            notificationManager.createNotificationChannel(channel)
            Log.d(TAG, "Notification channel jalmitra_water_alerts established.")
        }
    }

    private fun sendTokenToWebServer(token: String) {
        // WebView bridge registration
    }
}

/**
 * Enterprise WorkManager Job fallback implementation for background recoveries.
 */
class NotificationSyncWorker(context: Context, params: WorkerParameters) : Worker(context, params) {
    override fun doWork(): Result {
        Log.d("NotificationSyncWorker", "[WORKER TRIGGER] Background recovery worker executing...")
        val title = inputData.getString("title") ?: "JALMITRA | जलमित्र 🔔"
        val body = inputData.getString("body") ?: "नवीन जल अपडेट उपलब्ध आहे"
        val url = inputData.getString("url") ?: "/"

        // Display recovery fallback push
        val intent = Intent(applicationContext, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
            putExtra("target_url", url)
        }
        val pendingIntent = PendingIntent.getActivity(
            applicationContext, 
            888888, 
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val soundUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)
        val channelId = "jalmitra_water_alerts"

        val builder = NotificationCompat.Builder(applicationContext, channelId)
            .setSmallIcon(R.drawable.ic_notification_water)
            .setContentTitle(title)
            .setContentText(body)
            .setAutoCancel(true)
            .setSound(soundUri)
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setContentIntent(pendingIntent)

        val notificationManager = applicationContext.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        notificationManager.notify(888888, builder.build())
        
        Log.d("NotificationSyncWorker", "[WORKER SUCCESS] Background worker recovery notification pushed successfully.")
        return Result.success()
    }
}
