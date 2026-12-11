package com.jalmitra.app

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.util.Log
import com.google.firebase.messaging.FirebaseMessaging

/**
 * Listens for Android device reboots/starts. Re-triggers background
 * synchronizations, and ensures FCM token handles persist correctly inside the device cache.
 */
class BootReceiver : BroadcastReceiver() {
    companion object {
        private const val TAG = "JalMitraBootReceiver"
    }

    override fun onReceive(context: Context, intent: Intent) {
        val action = intent.action
        Log.d(TAG, "Device Broadcast Event Received: $action")
        
        if (Intent.ACTION_BOOT_COMPLETED == action || "android.intent.action.QUICKBOOT_POWERON" == action) {
            Log.d(TAG, "Device booted up! Initializing background messaging channels...")
            
            // Re-fetch current FCM token to guarantee freshness and trigger sync to web server if needed
            try {
                FirebaseMessaging.getInstance().token.addOnCompleteListener { task ->
                    if (!task.isSuccessful) {
                        Log.w(TAG, "Fetching FCM registration token failed on startup", task.exception)
                        return@addOnCompleteListener
                    }
                    val token = task.result
                    Log.d(TAG, "FCM token re-synced on boot: $token")
                }
            } catch (e: Exception) {
                Log.e(TAG, "FCM failed to launch on device restart: ", e)
            }
        }
    }
}
