importScripts('https://www.gstatic.com/firebasejs/10.7.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.7.0/firebase-messaging-compat.js');

// Initialize Firebase App in service worker context
firebase.initializeApp({
  projectId: "gen-lang-client-0399881241",
  appId: "1:757391430230:web:9410bbfd727d84e0c761f7",
  apiKey: "AIzaSyBmxHIVBMsCKOVECVAvleyCY6ZZ-JVUp1I",
  messagingSenderId: "757391430230",
});

const messaging = firebase.messaging();

// Skip waiting and claim clients immediately on installation and activation
self.addEventListener('install', function(event) {
  console.log('[firebase-messaging-sw.js] Service Worker installing...');
  self.skipWaiting();
});

self.addEventListener('activate', function(event) {
  console.log('[firebase-messaging-sw.js] Service Worker activating...');
  event.waitUntil(clients.claim());
});

/**
 * Handle notification clicks - opens the specified URL in the browser
 */
self.addEventListener('notificationclick', function(event) {
  console.log('[firebase-messaging-sw.js] Notification clicked:', event.notification.tag);
  event.notification.close();
  
  const url = event.notification.data?.url || '/';
  
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(windowClients => {
      // Find if we already have an open tab for this app origin
      for (var i = 0; i < windowClients.length; i++) {
        var client = windowClients[i];
        if (client.url.includes(self.location.origin) && 'focus' in client) {
          if (client.url !== url && 'navigate' in client) {
            try {
              client.navigate(url);
            } catch (navErr) {
              console.warn('[firebase-messaging-sw.js] Failed to navigate existing tab client:', navErr);
            }
          }
          return client.focus();
        }
      }
      // Otherwise open a new tab/window
      if (clients.openWindow) {
        return clients.openWindow(url);
      }
    })
  );
});

/**
 * Robust delivery via Push API listener.
 * This ensures that even when the Firebase Messaging SDK's background thread
 * fails or gets terminated by the browser, the raw push event still succeeds
 * in rendering a high-priority notification.
 */
self.addEventListener('push', function(event) {
  console.log('[firebase-messaging-sw.js] Raw Push event received:', event);
  
  if (!event.data) {
    console.warn('[firebase-messaging-sw.js] Push event contained no data.');
    return;
  }

  let payload = {};
  try {
    payload = event.data.json();
    console.log('[firebase-messaging-sw.js] Parsed push event JSON payload:', payload);
  } catch (err) {
    console.log('[firebase-messaging-sw.js] Failed to parse event data as JSON. Raw text:', event.data.text());
    payload = {
      data: {
        title: 'ZP JALMITRA UPDATE | जलमित्र अपडेट 🔔',
        body: event.data.text()
      }
    };
  }

  // Ensure payload is a valid object
  if (!payload || typeof payload !== 'object') {
    payload = {};
  }

  // Extract notifications data - supports all variations of FCM payloads
  const title = payload.notification?.title || 
                payload.data?.title || 
                payload.data?.notification?.title || 
                payload.title || 
                'JALMITRA | जलमित्र 🔔';

  const body = payload.notification?.body || 
               payload.data?.body || 
               payload.data?.notification?.body || 
               payload.body || 
               payload.data?.message ||
               'नवीन पाणी पुरवठा अपडेट उपलब्ध आहे.';

  const notifId = payload.data?.notifId || 
                  payload.data?.id || 
                  payload.notifId || 
                  payload.id || 
                  'general-water-alert';

  const url = payload.data?.url || 
              payload.url || 
              '/';

  const notificationOptions = {
    body: body,
    icon: '/school_logo.png',
    badge: '/school_logo.png',
    data: {
      url: url,
      notifId: notifId,
      receivedAt: new Date().toISOString()
    },
    // Essential Android system indicators
    requireInteraction: true,
    vibrate: [300, 100, 300, 100, 400], // Alert patterns
    tag: notifId, // Use the de-duplication tag
    renotify: true,
    
    // Actions represent notification options
    actions: [
      { action: 'open', title: 'तपशील पहा (View Details)' }
    ]
  };

  // Keep the service worker alive until the notification is rendered
  // Use a fully gated try-catch fallback mechanism to show simple notification
  // if some properties fail or cause rejection in different browsers
  const showPromise = self.registration.showNotification(title, notificationOptions)
    .catch((err) => {
      console.warn('[firebase-messaging-sw.js] Complex options display failed, retrying with bulletproof fallback:', err);
      return self.registration.showNotification(title, {
        body: body,
        icon: '/school_logo.png',
        badge: '/school_logo.png',
        tag: notifId
      });
    })
    .then(() => console.log('[firebase-messaging-sw.js] Background notification successfully rendered:', notifId))
    .catch((err2) => console.error('[firebase-messaging-sw.js] Even fail-safe fallback notification failed:', err2));

  event.waitUntil(showPromise);
});

// Firebase SDK background handler fallback
messaging.onBackgroundMessage((payload) => {
  console.log('[firebase-messaging-sw.js] Received FCM onBackgroundMessage:', payload);
  
  if (!payload || typeof payload !== 'object') {
    payload = {};
  }

  const title = payload.notification?.title || 
                payload.data?.title || 
                payload.data?.notification?.title || 
                payload.title || 
                'JALMITRA | जलमित्र 🔔';

  const body = payload.notification?.body || 
               payload.data?.body || 
               payload.data?.notification?.body || 
               payload.body || 
               payload.data?.message ||
               'नवीन पाणी पुरवठा अपडेट उपलब्ध आहे.';

  const notifId = payload.data?.notifId || 
                  payload.data?.id || 
                  payload.notifId || 
                  payload.id || 
                  'general-water-alert';

  const url = payload.data?.url || 
              payload.url || 
              '/';

  const notificationOptions = {
    body: body,
    icon: '/school_logo.png',
    badge: '/school_logo.png',
    data: {
      ...payload.data,
      url: url,
      notifId: notifId
    },
    requireInteraction: true,
    vibrate: [300, 100, 300, 100, 400],
    tag: notifId, // Explicit de-duplication key
    renotify: true
  };

  return self.registration.showNotification(title, notificationOptions)
    .catch((err) => {
      console.warn('[firebase-messaging-sw.js] onBackgroundMessage complex options failed, retrying fail-safe:', err);
      return self.registration.showNotification(title, {
        body: body,
        icon: '/school_logo.png',
        badge: '/school_logo.png',
        tag: notifId
      });
    });
});
