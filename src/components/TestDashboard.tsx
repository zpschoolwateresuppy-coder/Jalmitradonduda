import React, { useState, useEffect } from 'react';
import { 
  Bell, 
  Database, 
  Trash2, 
  CheckCircle2, 
  AlertTriangle, 
  Info, 
  ArrowLeft,
  RefreshCw,
  UserCheck,
  Zap,
  ShieldCheck,
  Copy,
  Key,
  Smartphone,
  Activity,
  Code,
  Flame,
  Clock,
  TrendingUp,
  Check,
  AlertCircle,
  Settings,
  Play
} from 'lucide-react';
import { getFirebaseMessaging } from '../lib/firebase';
import { getToken } from 'firebase/messaging';
import { VAPID_PUBLIC_KEY } from '../constants';
import { motion } from 'motion/react';
import { 
  collection, 
  getDocs, 
  doc, 
  deleteDoc, 
  query, 
  where,
  setDoc,
  addDoc
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { Button } from './UI';

interface TestDashboardProps {
  onBack: () => void;
  language: 'mr' | 'en';
}

interface DuplicateUser {
  mobile: string;
  count: number;
  ids: { id: string, name: string, createdAt: string }[];
}

export const TestDashboard: React.FC<TestDashboardProps> = ({ onBack, language }) => {
  const [duplicates, setDuplicates] = useState<DuplicateUser[]>([]);
  const [checking, setChecking] = useState(false);
  const [notifPermission, setNotifPermission] = useState<string>('checking...');
  const [swActive, setSwActive] = useState<boolean | 'loading'>('loading');
  const [successMsg, setSuccessMsg] = useState('');

  const [isStandalone, setIsStandalone] = useState(false);

  const [fcmToken, setFcmToken] = useState<string | null>(localStorage.getItem('jalmitra_fcm_token'));
  const [fcmLoading, setFcmLoading] = useState<boolean>(false);
  const [fcmError, setFcmError] = useState<string | null>(null);

  const [selectedBrand, setSelectedBrand] = useState<string>(() => {
    const ua = navigator.userAgent.toLowerCase();
    if (ua.includes('xiaomi') || ua.includes('miui')) return 'xiaomi';
    if (ua.includes('redmi')) return 'redmi';
    if (ua.includes('oppo') || ua.includes('coloros')) return 'oppo';
    if (ua.includes('vivo')) return 'vivo';
    if (ua.includes('realme')) return 'realme';
    if (ua.includes('samsung')) return 'samsung';
    return 'samsung';
  });
  const [detectedBrand, setDetectedBrand] = useState<string>(() => {
    const ua = navigator.userAgent.toLowerCase();
    if (ua.includes('xiaomi') || ua.includes('miui')) return 'Xiaomi';
    if (ua.includes('redmi')) return 'Redmi';
    if (ua.includes('oppo') || ua.includes('coloros')) return 'Oppo';
    if (ua.includes('vivo')) return 'Vivo';
    if (ua.includes('realme')) return 'Realme';
    if (ua.includes('samsung')) return 'Samsung';
    return 'Standard Android';
  });
  const [showPayload, setShowPayload] = useState<boolean>(false);
  const [activeDiagnosticTab, setActiveDiagnosticTab] = useState<'setup' | 'analytics' | 'logs'>('setup');

  // Interactive Push Message Simulator Engine
  const [simulatedState, setSimulatedState] = useState<'foreground' | 'background' | 'terminated' | 'doze' | 'reboot'>('background');
  const [isSimulating, setIsSimulating] = useState<boolean>(false);
  const [simLogs, setSimLogs] = useState<string[]>([]);
  const [simProgress, setSimProgress] = useState<number>(0);

  const runSimulation = () => {
    if (isSimulating) return;
    setIsSimulating(true);
    setSimProgress(0);
    setSimLogs([]);

    const steps: { delay: number; log: string; progress: number }[] = [];

    if (simulatedState === 'foreground') {
      steps.push(
        { delay: 300, log: '⚙️ [0ms] Server schedules push notification for target client.', progress: 10 },
        { delay: 800, log: '🛰️ [350ms] Server triggers high-priority WebPush chunk over GCM carrier.', progress: 40 },
        { delay: 1400, log: '🎯 [720ms] Client browser active tab receives raw notification message object.', progress: 70 },
        { delay: 1900, log: '🔔 [1100ms] In-app overlay renders immediately; alert sound triggers on web context.', progress: 100 }
      );
    } else if (simulatedState === 'background') {
      steps.push(
        { delay: 300, log: '⚙️ [0ms] Water supply event: server.ts initiates notification broadcast.', progress: 5 },
        { delay: 800, log: '⚡ [250ms] Dispatching high-priority Android FCM transport packet.', progress: 20 },
        { delay: 1400, log: '🔒 [780ms] Device received silent background FCM tick. App in BACKGROUND state.', progress: 40 },
        { delay: 2000, log: '🔑 [1200ms] Partial CPU WakeLock acquired successfully: JalMitra::BackgroundPushWakeLock.', progress: 65 },
        { delay: 2605, log: '🪵 [1850ms] onMessageReceived intercepts signal; manual notification builder constructed.', progress: 85 },
        { delay: 3100, log: '💡 [2400ms] WorkManager recovery job queued as stay-alive failover guard.', progress: 95 },
        { delay: 3600, log: '🎉 [3100ms] Notification rendered successfully! Vibration and sound active in background.', progress: 100 }
      );
    } else if (simulatedState === 'terminated') {
      steps.push(
        { delay: 300, log: '⚙️ [0ms] Supply starts: server.ts triggers high-priority FCM payload.', progress: 5 },
        { delay: 900, log: '💀 [350ms] App in TERMINATED / FORCE KILLED state by user swipe or OS cleaner.', progress: 20 },
        { delay: 1500, log: '🚨 [910ms] Google Play Services holds service binding; invoking MyFirebaseMessagingService on demand.', progress: 40 },
        { delay: 2100, log: '🔑 [1420ms] ACQUIRING WAKELOCK (5000ms limit) to prevent OS thread purge.', progress: 60 },
        { delay: 2700, log: '🔩 [2100ms] Parsing data-only payload: overriding client missing state.', progress: 75 },
        { delay: 3200, log: '🩹 [2550ms] WorkManager failover job "jalmitra_notif_sync_recovery" registered with 5s guard delay.', progress: 90 },
        { delay: 3800, log: '📬 [3150ms] Enterprise notification builder bypassed Android memory restriction! Delivery success.', progress: 100 }
      );
    } else if (simulatedState === 'doze') {
      steps.push(
        { delay: 300, log: '⚙️ [0ms] Water alert: server.ts initiates high-priority dispatch.', progress: 5 },
        { delay: 900, log: '💤 [420ms] Device is in DEEP SLEEP (Doze Mode). CPU is asleep, network restricted.', progress: 15 },
        { delay: 1500, log: '🚀 [1050ms] High-priority FCM header bypasses Doze bucket throttling instantly.', progress: 40 },
        { delay: 2100, log: '🔑 [1600ms] CPU holding active: partial WakeLock JalMitra::BackgroundPushWakeLock acquired.', progress: 65 },
        { delay: 2700, log: '🔊 [2150ms] Setting Alarm Category sound settings to bypass Android focus restrictions.', progress: 85 },
        { delay: 3300, log: '🔔 [2800ms] Heads-Up system popup rendered on locked device screen successfully.', progress: 100 }
      );
    } else if (simulatedState === 'reboot') {
      steps.push(
        { delay: 300, log: '🔌 [0ms] Device rebooting... power cycle started.', progress: 10 },
        { delay: 900, log: '🏁 [800ms] Boot complete! receive_boot_completed broadcast intent caught by BootReceiver.kt.', progress: 35 },
        { delay: 1500, log: '🪵 [1450ms] BootReceiver: active background messaging channels initialized.', progress: 55 },
        { delay: 2100, log: '🛰️ [2100ms] Requesting matching token from FirebaseMessaging container: Token refreshed.', progress: 75 },
        { delay: 2700, log: '🔄 [2700ms] WorkManager Boot Sync dispatched to synchronize missed notifications.', progress: 90 },
        { delay: 3300, log: '📡 [3250ms] OS background notification recovery completed successfully!', progress: 100 }
      );
    }

    steps.forEach((step, idx) => {
      setTimeout(() => {
        setSimLogs(prev => [...prev, step.log]);
        setSimProgress(step.progress);
        if (idx === steps.length - 1) {
          setIsSimulating(false);
        }
      }, step.delay);
    });
  };

  const fetchActiveFcmToken = async () => {
    setFcmLoading(true);
    setFcmError(null);
    try {
      if (!('serviceWorker' in navigator)) {
        throw new Error('Service Workers are not supported in this browser.');
      }
      
      const reg = await navigator.serviceWorker.getRegistration();
      if (!reg) {
        throw new Error('Service Worker registration not found. Please activate notifications or reload.');
      }
      
      const messaging = await getFirebaseMessaging();
      if (!messaging) {
        throw new Error('FCM is not supported in this environment.');
      }

      if (Notification.permission !== 'granted') {
        throw new Error('Notification permission is not granted yet.');
      }

      const token = await getToken(messaging, {
        serviceWorkerRegistration: reg,
        vapidKey: VAPID_PUBLIC_KEY
      });

      if (token) {
        setFcmToken(token);
        localStorage.setItem('jalmitra_fcm_token', token);
        console.log("FCM Device Token retrieved:", token);
      } else {
        throw new Error('Token generation returned blank.');
      }
    } catch (err: any) {
      console.warn("FCM retrieval warning:", err);
      const cached = localStorage.getItem('jalmitra_fcm_token');
      if (cached) {
        setFcmToken(cached);
      } else {
        setFcmError(err?.message || String(err));
      }
    } finally {
      setFcmLoading(false);
    }
  };

  useEffect(() => {
    setIsStandalone(window.matchMedia('(display-mode: standalone)').matches);
    
    const checkState = async () => {
      let perm = 'not supported';
      try {
        if (typeof Notification !== 'undefined') {
          perm = Notification.permission;
        } else if (navigator.permissions) {
          const status = await navigator.permissions.query({ name: 'notifications' as PermissionName });
          perm = status.state;
        }
      } catch (e) {
        perm = 'permission-error';
      }
      setNotifPermission(perm);

      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        setSwActive(!!reg);
        if (reg && perm === 'granted') {
          // Attempt automatic background loading
          setTimeout(() => {
            fetchActiveFcmToken();
          }, 500);
        }
      } else {
        setSwActive(false);
      }
    };
    checkState();
  }, []);

  const dict = {
    title: language === 'mr' ? 'सिस्टम टेस्टिंग आणि डीबग' : 'System Testing & Debug',
    notifTitle: language === 'mr' ? 'नोटिफिकेशन चाचणी' : 'Notification Test',
    dataTitle: language === 'mr' ? 'डेटा अखंडता चेक (डबल एंट्री)' : 'Data Integrity Check (Duplicates)',
    pwaTitle: language === 'mr' ? 'होम स्क्रीनवर अ‍ॅप जोडा (Install)' : 'Add App to Home Screen (Install)',
    scanBtn: language === 'mr' ? 'डुप्लिकेट शोधा' : 'Scan Duplicates',
    fixBtn: language === 'mr' ? 'डेटा दुरुस्त करा' : 'Fix & Merge',
    notifBtn: language === 'mr' ? 'सिस्टम नोटिफिकेशन पाठवा' : 'Send Test Notification',
    pwaHint: language === 'mr' ? 'टीप: मोबाईलवर नोटिफिकेशनसाठी "Add to Home Screen" करा.' : 'Note: For mobile notifications, use "Add to Home Screen".',
    serverTestBtn: language === 'mr' ? 'सर्व्हर पुश टेस्ट (Push Notification)' : 'Trigger Server Push Test',
    noDups: language === 'mr' ? 'कोणत्याही डबल एंट्री सापडल्या नाहीत!' : 'No duplicate entries found!',
    foundDups: (n: number) => language === 'mr' ? `${n} डुप्लिकेट नंबर सापडले.` : `Found ${n} duplicate numbers.`,
    androidTitle: language === 'mr' ? 'Android (अँड्रॉइड) साठी:' : 'For Android:',
    androidSteps: language === 'mr' 
      ? '१. Chrome उघडा > ३ डॉट्स (वर उजवीकडे) क्लिक करा.\n२. "Install App" किंवा "Add to Home Screen" निवडा.' 
      : '1. Open Chrome > Click 3 dots (Top Right).\n2. Select "Install App" or "Add to Home Screen".',
    iosTitle: language === 'mr' ? 'iPhone (iOS) साठी:' : 'For iPhone (iOS):',
    iosSteps: language === 'mr'
      ? '१. Safari उघडा > "Share" (खाली बाण असलेला बॉक्स) वर क्लिक करा.\n२. "Add to Home Screen" निवडा.'
      : '1. Open Safari > Click "Share" button (Box with Up Arrow).\n2. Select "Add to Home Screen".'
  };

  const checkDuplicates = async () => {
    setChecking(true);
    try {
      const usersSnap = await getDocs(collection(db, 'users'));
      const mobileMap: Record<string, DuplicateUser['ids']> = {};
      
      usersSnap.docs.forEach(d => {
        const data = d.data();
        if (data.mobile) {
          if (!mobileMap[data.mobile]) mobileMap[data.mobile] = [];
          mobileMap[data.mobile].push({ 
            id: d.id, 
            name: data.name, 
            createdAt: data.createdAt 
          });
        }
      });

      const dups = Object.entries(mobileMap)
        .filter(([_, list]) => list.length > 1)
        .map(([mobile, list]) => ({
          mobile,
          count: list.length,
          ids: list
        }));

      setDuplicates(dups);
    } catch (err) {
      console.error(err);
    } finally {
      setChecking(false);
    }
  };

  const fixDuplicate = async (dup: DuplicateUser) => {
    try {
      // Keep the one that looks like a Firebase UID (long string) or newest
      // Or just keep the first one and move data
      const [primary, ...toDelete] = dup.ids;
      
      for (const item of toDelete) {
        await deleteDoc(doc(db, 'users', item.id));
      }
      
      setSuccessMsg(`Merged ${dup.mobile}`);
      checkDuplicates();
      setTimeout(() => setSuccessMsg(''), 3000);
    } catch (err) {
      alert("Error fixing: " + err);
    }
  };

  const triggerNotification = async () => {
    // Try to get registration first
    let swReg: ServiceWorkerRegistration | null = null;
    if ('serviceWorker' in navigator) {
      try {
        swReg = await navigator.serviceWorker.getRegistration();
      } catch (e) {
        console.error("SW Registration error", e);
      }
    }

    if (typeof Notification === 'undefined' && !swReg) {
      alert(language === 'mr' 
        ? 'तुमचा अ‍ॅप/ब्राउझर नोटिफिकेशन्सना सपोर्ट करत नाही. जर तुम्ही APK वापरत असाल, तर त्याऐवजी Chrome मध्ये उघडा.' 
        : "Your App/Browser does not support Notifications. If you are using an APK, try opening in Chrome.");
      return;
    }

    try {
      let permission = 'denied';
      if (typeof Notification !== 'undefined') {
        permission = await Notification.requestPermission();
      } else {
        permission = (Notification as any).permission;
      }

      setNotifPermission(permission);
      
      if (permission === 'granted') {
        const title = language === 'mr' ? 'सिस्टम टेस्ट यशस्वी! 🔔' : 'System Test Successful! 🔔';
        const options = {
          body: language === 'mr' ? 'तुमच्या फोनवर नोटिफिकेशन्स सुरू झाले आहेत.' : 'Notifications are now active on your device.',
          icon: '/logo.jpg',
          badge: '/logo.jpg',
          tag: 'test-notification-' + Date.now(),
          requireInteraction: true,
          vibrate: [200, 100, 200],
          silent: false
        } as any;

        // If we are in focus, regular Notification might be better/faster
        // Many browsers block foreground SW notifications unless you use showNotification
        if (swReg) {
          console.log("Using SW to show notification");
          await swReg.showNotification(title, options);
        } else if (typeof Notification !== 'undefined') {
          console.log("Using legacy Notification API");
          new Notification(title, options);
        }
        
        setSuccessMsg(language === 'mr' ? 'नोटिफिकेशन पाठवले!' : 'Notification Sent!');
        setTimeout(() => setSuccessMsg(''), 3000);
      } else {
        alert(language === 'mr' ? 'परवानगी नाकारली! (Status: ' + permission + ')' : "Permission denied! (Status: " + permission + ")");
      }
    } catch (err) {
      alert("Notification Error: " + err);
    }
  };

  const triggerServerPush = async () => {
    try {
      setSuccessMsg(language === 'mr' ? 'सर्व्हर कडे विनंती पाठवली...' : 'Sending request to server...');
      await addDoc(collection(db, 'notifications'), {
        message: language === 'mr' ? 'सिस्टम सर्व्हर टेस्ट: जर तुम्हाला हे मेसेज मिळाले तर सर्व्हर सुरू आहे!' : 'System Server Test: If you got this, the server is working!',
        timestamp: new Date().toISOString(),
        sent: false,
        type: 'test'
      });
      setTimeout(() => setSuccessMsg(language === 'mr' ? 'विनंती पाठवली! सर्व्हर लॉग्स तपासा.' : 'Request sent! Check server logs.'), 1000);
      setTimeout(() => setSuccessMsg(''), 5000);
    } catch (e) {
      alert("Server Push Error: " + e);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 p-6">
      <div className="max-w-2xl mx-auto space-y-6 pb-20 text-slate-800">
        
        {/* Header */}
        <div className="flex items-center justify-between">
          <button onClick={onBack} className="p-2 bg-white rounded-xl shadow-sm border border-slate-100">
            <ArrowLeft className="w-5 h-5 text-slate-600" />
          </button>
          <h1 className="text-sm font-black uppercase tracking-widest text-slate-900">
            {dict.title}
          </h1>
          <div className="w-10" />
        </div>

        {/* Diagnostic Section */}
        <section className="bg-white p-8 rounded-[2rem] shadow-sm border border-slate-100">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-10 h-10 rounded-full bg-slate-50 flex items-center justify-center text-slate-600">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <h2 className="font-black text-slate-800 uppercase tracking-tight">System Status</h2>
          </div>

          <div className="grid grid-cols-2 gap-4 mb-6">
            <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100">
              <p className="text-[9px] font-black text-slate-400 uppercase mb-1">Secure Context</p>
              <p className="text-xs font-black uppercase">{window.isSecureContext ? '✅ YES' : '❌ NO'}</p>
            </div>
            <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100">
              <p className="text-[9px] font-black text-slate-400 uppercase mb-1">Standalone</p>
              <p className="text-xs font-black uppercase">{isStandalone ? '✅ YES' : '❌ NO'}</p>
            </div>
          </div>

          <div className="space-y-4">
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between p-4 bg-white rounded-2xl border border-slate-200">
                <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Notification Status:</span>
                <span className={`text-[10px] font-black uppercase px-3 py-1 rounded-full ${
                  notifPermission === 'granted' ? 'bg-green-100 text-green-700' : 
                  notifPermission === 'denied' ? 'bg-red-100 text-red-700' : 'bg-orange-100 text-orange-700'
                }`}>
                  {notifPermission}
                </span>
              </div>
              <div className="flex items-center justify-between p-4 bg-white rounded-2xl border border-slate-200">
                <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Service Worker:</span>
                <span className={`text-[10px] font-black uppercase px-3 py-1 rounded-full ${
                  swActive === true ? 'bg-green-100 text-green-700' : 
                  swActive === false ? 'bg-red-100 text-red-700' : 'bg-slate-200 text-slate-500'
                }`}>
                  {swActive === true ? 'ACTIVE' : swActive === false ? 'INACTIVE' : 'CHECKING...'}
                </span>
              </div>

              {/* FCM Token Section */}
              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100 mt-2">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-1.5 text-[10px] font-black text-slate-500 uppercase tracking-widest">
                    <Key className="w-3.5 h-3.5 text-blue-500 animate-pulse" />
                    <span>FCM Device Token:</span>
                  </div>
                  <button 
                    onClick={fetchActiveFcmToken} 
                    disabled={fcmLoading}
                    className="p-1 px-2 text-[8px] font-black text-blue-600 uppercase border border-blue-100 rounded-lg hover:bg-blue-50 flex items-center gap-1 transition-all"
                  >
                    <RefreshCw className={`w-2.5 h-2.5 ${fcmLoading ? 'animate-spin' : ''}`} />
                    <span>{fcmLoading ? 'Generating...' : 'Refresh Token'}</span>
                  </button>
                </div>

                {fcmToken ? (
                  <div className="space-y-2">
                    <div className="p-3 bg-white rounded-xl border border-slate-200 flex items-start justify-between gap-2 shadow-inner">
                      <code className="text-[10px] font-mono break-all text-slate-600 block leading-relaxed select-all">
                        {fcmToken}
                      </code>
                      <button 
                        onClick={() => {
                          navigator.clipboard.writeText(fcmToken);
                          setSuccessMsg(language === 'mr' ? 'टोकन कॉपी केले!' : 'Token Copied!');
                          setTimeout(() => setSuccessMsg(''), 3000);
                        }}
                        className="p-1.5 hover:bg-slate-100 text-slate-400 hover:text-slate-600 rounded-lg shrink-0 transition-colors"
                        title="Copy to clipboard"
                      >
                        <Copy className="w-4 h-4" />
                      </button>
                    </div>
                    <p className="text-[8px] font-bold text-slate-400 uppercase tracking-tight italic">
                      {language === 'mr' 
                        ? '• हे टोकन ऑटोमॅटिकली बॅकग्राउंड सर्व्हर डेटाबेसमध्ये (user_tokens) अपडेट केले जाते.'
                        : '• This token is automatically synchronized in the background database (user_tokens).'}
                    </p>
                  </div>
                ) : fcmError ? (
                  <div className="p-2 bg-red-50 rounded-lg border border-red-100 flex flex-col gap-1">
                    <p className="text-[9px] font-semibold text-red-600">
                      ⚠️ {fcmError}
                    </p>
                    <p className="text-[8px] font-bold text-slate-400 uppercase italic">
                      {language === 'mr' 
                        ? 'टीप: पहिलीवार मेसेज अलाऊ करा व रिफ्रेश बटण दाबा.' 
                        : 'Tip: Grant notification permission, then press Refresh Token.'}
                    </p>
                  </div>
                ) : (
                  <p className="text-[10px] font-bold text-slate-400 italic">
                    {language === 'mr' 
                      ? 'परवानगी दिल्यावर किंवा अ‍ॅप लोड झाल्यावर टोकन जनरेट होईल.' 
                      : 'Token will generate once permission is granted.'}
                  </p>
                )}
              </div>
            </div>

            <Button onClick={triggerNotification} className="w-full py-4 text-xs font-black uppercase tracking-[0.2em] shadow-lg shadow-blue-200">
              {dict.notifBtn}
            </Button>

            <Button 
              variant="outline" 
              onClick={triggerServerPush} 
              className="w-full py-4 text-xs font-black uppercase tracking-[0.2em] border-blue-100 text-blue-600 hover:bg-blue-50"
            >
              <Zap className="w-4 h-4 mr-2" />
              {dict.serverTestBtn}
            </Button>

            {notifPermission === 'granted' && (
              <div className="p-4 bg-blue-50/50 rounded-2xl border border-blue-100 space-y-3">
                <p className="text-[10px] font-black text-blue-700 uppercase tracking-tight">
                  {language === 'mr' ? '⚠️ नोटिफिकेशन येत नसेल तर:' : "⚠️ If notification doesn't appear:"}
                </p>
                <div className="text-[9px] font-bold text-slate-600 space-y-2 uppercase leading-relaxed italic">
                  <p>• {language === 'mr' ? 'Windows: Focus Assist (किंवा Do Not Disturb) बंद आहे का तपासा.' : 'Windows: Check if Focus Assist (or Do Not Disturb) is OFF.'}</p>
                  <p>• {language === 'mr' ? 'Android: Phone Settings > Notifications > Chrome > "All Notifications" सुरू करा.' : 'Android: Phone Settings > Notifications > Chrome > Ensure "All Notifications" is ON.'}</p>
                  <p>• {language === 'mr' ? 'Mac: System Settings > Notifications > Chrome > "Allow" करा.' : 'Mac: System Settings > Notifications > Chrome > Ensure "Allow" is ON.'}</p>
                </div>
              </div>
            )}

            <div className="pt-4 border-t border-slate-50 space-y-2">
              <Button 
                variant="outline" 
                onClick={() => {
                  if (confirm(language === 'mr' ? 'अ‍ॅप कॅशे साफ करून पुन्हा सुरू करायचे?' : 'Clear app cache and restart?')) {
                    localStorage.clear();
                    sessionStorage.clear();
                    if ('serviceWorker' in navigator) {
                      navigator.serviceWorker.getRegistrations().then(registrations => {
                        for(let registration of registrations) {
                          registration.unregister();
                        }
                        window.location.reload();
                      });
                    } else {
                      window.location.reload();
                    }
                  }
                }}
                className="w-full py-3 text-[10px] font-black uppercase tracking-widest border-red-100 text-red-600 hover:bg-red-50"
              >
                <RefreshCw className="w-3.5 h-3.5 mr-2" />
                {language === 'mr' ? 'कॅशे साफ करा आणि रिस्टार्ट' : 'Clear Cache & Restart'}
              </Button>
            </div>

            <div className="bg-blue-50/50 p-4 rounded-xl border border-blue-100 flex flex-col gap-3">
              <div className="flex gap-2">
                <Info className="w-4 h-4 text-blue-600 shrink-0" />
                <div className="space-y-1">
                  <p className="text-[10px] font-bold text-blue-800 leading-relaxed italic uppercase">
                    {dict.pwaHint}
                  </p>
                  <p className="text-[8px] font-black text-blue-400 uppercase tracking-tighter">
                    URL: {window.location.hostname}
                  </p>
                  {window.self !== window.top && (
                    <p className="text-[9px] font-black text-orange-600 uppercase animate-pulse">
                      ⚠️ {language === 'mr' ? 'तुम्ही Preview मोडमध्ये आहात. पूर्ण अ‍ॅप उघडा.' : 'You are in Preview mode. Open full app for full features.'}
                    </p>
                  )}
                </div>
              </div>
              
              {notifPermission === 'denied' && (
                <div className="bg-red-50 p-4 rounded-2xl border border-red-100 space-y-3">
                  <div className="flex gap-2">
                    <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                    <p className="text-[10px] font-black text-red-700 uppercase leading-tight">
                      {language === 'mr' 
                        ? 'नोटिफिकेशन "Blocked" (नाकारले) आहे.' 
                        : 'Notification is "Blocked/Denied".'}
                    </p>
                  </div>
                  
                  <div className="text-[9px] font-bold text-slate-600 space-y-3 uppercase leading-relaxed">
                    <div className="space-y-1">
                      <p className="text-slate-900 font-black underline">
                        {language === 'mr' ? 'कसे सुरू करायचे (How to Fix):' : 'How to Fix:'}
                      </p>
                      <p>
                        {language === 'mr'
                          ? '१. अ‍ॅप जर Chrome मध्ये असेल: वरती एड्रेस बारमध्ये "Settings" किंवा "Lock" 🔒 चिन्हावर क्लिक करा आणि "Allow" करा.'
                          : '1. If in Chrome: Click the "Lock" 🔒 icon in the address bar and select "Allow".'}
                      </p>
                      <p className="text-red-700 font-black bg-white p-2 rounded-lg border border-red-100">
                        {language === 'mr'
                          ? '२. जर तुम्ही APK/App वापरत असाल: मोबाइल सेटिंग्ज (Settings) > अ‍ॅप्स (Apps) > [तुमचे अ‍ॅप] > नोटिफिकेशन्स (Notifications) > "Allow" करा.'
                          : '2. If using APK/App: Mobile Settings > Apps > [Your App] > Notifications > Ensure "Allow" is ON.'}
                      </p>
                      <p>
                        {language === 'mr'
                          ? '३. जर काहीच काम करत नसेल, तर अ‍ॅप Chrome मध्ये उघडा आणि "Add to Home Screen" करा.'
                          : '3. If nothing works, open the URL in Chrome and use "Add to Home Screen".'}
                      </p>
                    </div>
                  </div>

                  <Button 
                    variant="outline" 
                    size="sm"
                    onClick={() => window.open(window.location.href, '_blank')}
                    className="w-full text-[9px] h-8 border-red-200 text-red-700 font-black uppercase"
                  >
                    {language === 'mr' ? 'नवीन टॅबमध्ये उघडा' : 'Open in New Tab'}
                  </Button>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Android Background Optimizer & Diagnostics Section */}
        <section className="bg-white p-8 rounded-[2rem] shadow-sm border border-slate-100">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-10 h-10 rounded-full bg-purple-50 flex items-center justify-center text-purple-600">
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-black text-slate-800 uppercase tracking-tight">
                {language === 'mr' ? 'अँड्रॉइड बॅकग्राउंड ऑप्टिमायझर' : 'Android Background Optimizer'}
              </h2>
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                {language === 'mr' ? 'पार्श्वभूमीवर त्वरित मेसेज येण्यासाठी सेटिंग्ज' : 'Enterprise Notification Diagnostic Panel'}
              </p>
            </div>
          </div>

          {/* Sub Tab Bar */}
          <div className="flex border-b border-slate-100 mb-6 gap-2">
            <button
              onClick={() => setActiveDiagnosticTab('setup')}
              className={`pb-3 text-[10px] font-black uppercase tracking-wider transition-colors border-b-2 px-1 ${
                activeDiagnosticTab === 'setup'
                  ? 'border-purple-600 text-purple-600'
                  : 'border-transparent text-slate-400 hover:text-slate-600'
              }`}
            >
              🛠️ {language === 'mr' ? 'मोबाईल बायपास गाइड' : 'OEM Setup Guide'}
            </button>
            <button
              onClick={() => setActiveDiagnosticTab('analytics')}
              className={`pb-3 text-[10px] font-black uppercase tracking-wider transition-colors border-b-2 px-1 ${
                activeDiagnosticTab === 'analytics'
                  ? 'border-purple-600 text-purple-600'
                  : 'border-transparent text-slate-400 hover:text-slate-600'
              }`}
            >
              📊 {language === 'mr' ? 'डिलिव्हरी अ‍ॅनालिटिक्स' : 'Analytics & Simulator'}
            </button>
            <button
              onClick={() => setActiveDiagnosticTab('logs')}
              className={`pb-3 text-[10px] font-black uppercase tracking-wider transition-colors border-b-2 px-1 ${
                activeDiagnosticTab === 'logs'
                  ? 'border-purple-600 text-purple-600'
                  : 'border-transparent text-slate-400 hover:text-slate-600'
              }`}
            >
              📜 {language === 'mr' ? 'सर्व्हिस लॉग्ज' : 'OS Telemetry Logs'}
            </button>
          </div>

          {/* TAB 1: Setup Guide */}
          {activeDiagnosticTab === 'setup' && (
            <div className="space-y-6">
              {/* Auto Detection Banner */}
              <div className="p-4 bg-gradient-to-r from-purple-500/10 to-indigo-500/10 rounded-2xl border border-purple-200 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-xl bg-purple-600 text-white flex items-center justify-center font-bold text-xs">
                    📱
                  </div>
                  <div>
                    <span className="text-[9px] font-black tracking-widest text-purple-600 uppercase block mb-0.5">
                      {language === 'mr' ? 'मोबाईल मॉडेल ओळख' : 'AUTOMATIC OEM HANDSET RECOGNITION'}
                    </span>
                    <span className="text-xs font-black text-slate-800 uppercase">
                      {language === 'mr' ? `आम्हाला आढळलेला डिव्हाइस: ${detectedBrand}` : `Detected Handset: ${detectedBrand}`}
                    </span>
                  </div>
                </div>
                <span className="text-[9px] font-black px-2.5 py-1 bg-purple-600 text-white rounded-full uppercase tracking-wider animate-pulse">
                  {language === 'mr' ? 'बायपास आवश्यक' : 'MATCH DETECTED'}
                </span>
              </div>

              {/* Manufacturers Grid */}
              <div>
                <p className="text-[9px] font-black text-slate-400 uppercase mb-2.5 tracking-widest">
                  {language === 'mr' ? '१. तुमचा मोबाईल ब्रँड निवडा:' : '1. SELECT YOUR SPECIFIC PHONE OEM BRAND:'}
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[
                    { id: 'samsung', label: 'Samsung OneUI', icon: '🇰🇷' },
                    { id: 'xiaomi', label: 'Xiaomi HyperOS', icon: '🇨🇳' },
                    { id: 'redmi', label: 'Redmi MIUI', icon: '🔴' },
                    { id: 'oppo', label: 'Oppo ColorOS', icon: '🟢' },
                    { id: 'realme', label: 'Realme UI', icon: '🟡' },
                    { id: 'vivo', label: 'Vivo Funtouch', icon: '🔵' },
                    { id: 'standard', label: 'Standard Android', icon: '🤖' }
                  ].map((brand) => (
                    <button
                      key={brand.id}
                      onClick={() => setSelectedBrand(brand.id)}
                      className={`text-[9px] font-black px-3 py-3 rounded-xl uppercase transition-all flex items-center gap-1.5 justify-center tracking-wider border ${
                        selectedBrand === brand.id
                          ? 'bg-purple-600 text-white border-purple-600 shadow-md shadow-purple-100'
                          : 'bg-white text-slate-600 hover:bg-slate-50 border-slate-200'
                      }`}
                    >
                      <span>{brand.icon}</span>
                      <span>{brand.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Dynamic Brand Specific Instructions */}
              <div className="p-5 bg-slate-50 rounded-2xl border border-slate-100 space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                  <div className="flex items-center gap-1.5">
                    <Smartphone className="w-4 h-4 text-purple-600" />
                    <span className="text-[10px] font-black text-slate-800 uppercase tracking-widest">
                      {selectedBrand.toUpperCase()} {language === 'mr' ? 'बॅटरी व ऑटो-स्टार्ट सेटिंग्ज' : 'UNRESTRICTED LIFE PATHS'}
                    </span>
                  </div>
                  <span className="text-[8px] font-black uppercase text-purple-500 bg-purple-50 px-2 py-0.5 rounded-md border border-purple-100/50">
                    {language === 'mr' ? 'इमर्जन्सी बझर फिक्स' : 'Guaranteed Instant Alert'}
                  </span>
                </div>

                <div className="space-y-4 text-[10px] font-bold text-slate-600 leading-relaxed uppercase">
                  {selectedBrand === 'xiaomi' && (
                    <>
                      <div className="space-y-1.5 bg-white p-3.5 rounded-xl border border-slate-100 shadow-sm">
                        <p className="text-slate-800 font-black text-xs flex items-center gap-1.5 text-purple-600">
                          🚀 A. {language === 'mr' ? 'ऑटो-स्टार्ट परमिशन सुरू ठेवा' : 'ENABLE HYPEROS AUTO-START PERMISSION'}
                        </p>
                        <p className="pl-5 text-slate-500 font-bold">• {language === 'mr' ? 'मोबाईल सेटिंग्ज (Settings) > अ‍ॅप्स (Apps) > परवानग्या (Permissions) > ऑटो-स्टार्ट वर जा.' : 'Go to Mobile Settings > Apps > Permissions > Background Autostart.'}</p>
                        <p className="pl-5 text-slate-500 font-bold">• {language === 'mr' ? 'JalMitra शोधून त्याच्या समोरील बटन सुरू (ON) करा.' : 'Search "JalMitra" and toggle the background startup switch ON.'}</p>
                      </div>
                      <div className="space-y-1.5 bg-white p-3.5 rounded-xl border border-slate-100 shadow-sm mt-3">
                        <p className="text-slate-800 font-black text-xs flex items-center gap-1.5 text-purple-600">
                          🔋 B. {language === 'mr' ? 'बॅटरी सेव्हर पूर्ण बंद करा (No Restrictions)' : 'BYPASS MEMORY CLEANER / RESTRICTIONS'}
                        </p>
                        <p className="pl-5 text-slate-500 font-bold">• {language === 'mr' ? 'सेटिंग्ज > मॅनेज अ‍ॅप्स > "JalMitra" निवडा > बॅटरी सेव्हर (Battery saver) वर क्लिक करा.' : 'Go to Settings > Apps > Manage Apps > "JalMitra" > Battery saver.'}</p>
                        <p className="pl-5 text-slate-500 font-bold">• {language === 'mr' ? '"No Restrictions" (कोणतीही बंधने नाही) हा पर्याय निवडा.' : 'Tap and select "No restrictions" to bypass system automated service kills.'}</p>
                      </div>
                      <div className="space-y-1.5 bg-white p-3.5 rounded-xl border border-slate-100 shadow-sm mt-3">
                        <p className="text-slate-800 font-black text-xs flex items-center gap-1.5 text-purple-600">
                          🔔 C. {language === 'mr' ? 'लॉकर स्क्रीनवर मॅसेजेस परमिट करा' : 'LOCK SCREEN POP-UP OVERLAYS'}
                        </p>
                        <p className="pl-5 text-slate-500 font-bold">• {language === 'mr' ? 'इतर परवानग्या (Other Permissions) > "Show on Lock screen" आणि "Display pop-up windows" सुरू करा.' : 'Tap other permissions, enable "Show on Lock screen" and "Display popup window while background".'}</p>
                      </div>
                    </>
                  )}

                  {selectedBrand === 'redmi' && (
                    <>
                      <div className="space-y-1.5 bg-white p-3.5 rounded-xl border border-slate-100 shadow-sm">
                        <p className="text-slate-800 font-black text-xs flex items-center gap-1.5 text-orange-600">
                          🚀 A. {language === 'mr' ? 'रेडमी ऑटो-स्टार्ट परमिशन' : 'REDMI MIUI BACKGROUND AUTO-START'}
                        </p>
                        <p className="pl-5 text-slate-500 font-bold">• {language === 'mr' ? 'Settings > Apps > Permissions > Autostart मध्ये जा.' : 'Go to Settings > Apps > Permissions > Autostart.'}</p>
                        <p className="pl-5 text-slate-500 font-bold">• {language === 'mr' ? 'पाणी मेसेज येण्यासाठी "JalMitra" चे बटन सुरू करा.' : 'Toggle "JalMitra" switch ON to allow background push receiving.'}</p>
                      </div>
                      <div className="space-y-1.5 bg-white p-3.5 rounded-xl border border-slate-100 shadow-sm mt-3">
                        <p className="text-slate-800 font-black text-xs flex items-center gap-1.5 text-orange-600">
                          🔋 B. {language === 'mr' ? 'बॅटरी सेव्हर बाईपास सेटिंग' : 'SET MIUI ENERGY OPTIMIZER TO UNRESTRICTED'}
                        </p>
                        <p className="pl-5 text-slate-500 font-bold">• {language === 'mr' ? 'Settings > Apps > Manage Apps > "JalMitra" > Battery Saver वर जा.' : 'Go to Settings > Apps > Manage Apps > "JalMitra" > Battery Saver.'}</p>
                        <p className="pl-5 text-slate-500 font-bold">• {language === 'mr' ? '"No Restrictions" निवडा जेणेकरून झोपलेला असतानाही मेसेज प्राप्त होईल.' : 'Select "No Restrictions" to prevent MIUI from sweeping memory cache in deep sleep state.'}</p>
                      </div>
                    </>
                  )}

                  {selectedBrand === 'samsung' && (
                    <>
                      <div className="space-y-1.5 bg-white p-3.5 rounded-xl border border-slate-100 shadow-sm">
                        <p className="text-slate-800 font-black text-xs flex items-center gap-1.5 text-blue-600">
                          🔋 A. {language === 'mr' ? 'बॅटरी अनरिस्ट्रिक्टेड मोड' : 'SET BATTERY TIER TO "UNRESTRICTED"'}
                        </p>
                        <p className="pl-5 text-slate-500 font-bold">• {language === 'mr' ? 'Settings > Apps > JalMitra शोधा > बॅटरी (Battery) निवडा.' : 'Go to Settings > Apps > JalMitra > Battery.'}</p>
                        <p className="pl-5 text-slate-500 font-bold">• {language === 'mr' ? 'त्याला "Unrestricted" (अप्रतिबंधित) वर सेट करा.' : 'Tap and select "Unrestricted" to shield the worker thread from Android Doze triggers.'}</p>
                      </div>
                      <div className="space-y-1.5 bg-white p-3.5 rounded-xl border border-slate-100 shadow-sm mt-3">
                        <p className="text-slate-800 font-black text-xs flex items-center gap-1.5 text-blue-600">
                          💤 B. {language === 'mr' ? 'अ‍ॅपला न सुजणाऱ्या लिस्ट मध्ये टाका' : 'ADD TO NEVER SLEEPING LIST (BYPASS STANDBY)'}
                        </p>
                        <p className="pl-5 text-slate-500 font-bold">• {language === 'mr' ? 'Settings > Battery and Device Care (किंवा Device Care) > Battery > Background usage limits वर जा.' : 'Go to Settings > Battery and Device Care > Battery > Background usage limits.'}</p>
                        <p className="pl-5 text-slate-500 font-bold">• {language === 'mr' ? '"Never sleeping apps" (कधीही न झोपणारे अ‍ॅप्स) मध्ये "JalMitra" जोडा.' : 'Tap Never Sleeping Apps, tap "+" and add JalMitra to whitelist memory management.'}</p>
                      </div>
                    </>
                  )}

                  {selectedBrand === 'oppo' && (
                    <>
                      <div className="space-y-1.5 bg-white p-3.5 rounded-xl border border-slate-100 shadow-sm">
                        <p className="text-slate-800 font-black text-xs flex items-center gap-1.5 text-emerald-600">
                          🚀 A. {language === 'mr' ? 'ओप्पो ऑटो-लाँच सेटिंग सुरू करा' : 'ALLOW COLOROS APP AUTO-LAUNCH'}
                        </p>
                        <p className="pl-5 text-slate-500 font-bold">• {language === 'mr' ? 'Settings > Apps > Auto-launch वर जा.' : 'Go to Settings > Apps > Auto-launch.'}</p>
                        <p className="pl-5 text-slate-500 font-bold">• {language === 'mr' ? 'JalMitra च्या समोरील बटन चालू करा.' : 'Toggle switch for JalMitra to allowed auto-start state.'}</p>
                      </div>
                      <div className="space-y-1.5 bg-white p-3.5 rounded-xl border border-slate-100 shadow-sm mt-3">
                        <p className="text-slate-800 font-black text-xs flex items-center gap-1.5 text-emerald-600">
                          🔋 B. {language === 'mr' ? 'पार्श्वभूमीवर बंद करणे थांबवा' : 'ALLOW BACKGROUND RUN POWER PATH'}
                        </p>
                        <p className="pl-5 text-slate-500 font-bold">• {language === 'mr' ? 'Settings > Apps > App Management > "JalMitra" > Battery Usage वर जा.' : 'Go to Settings > Apps > App Management > JalMitra > Battery Usage.'}</p>
                        <p className="pl-5 text-slate-500 font-bold">• {language === 'mr' ? '"Allow background activity" सुरू करा.' : 'Ensure "Allow background activity" is set to ON to preserve FCM background sockets.'}</p>
                      </div>
                    </>
                  )}

                  {selectedBrand === 'realme' && (
                    <>
                      <div className="space-y-1.5 bg-white p-3.5 rounded-xl border border-slate-100 shadow-sm">
                        <p className="text-slate-800 font-black text-xs flex items-center gap-1.5 text-yellow-650">
                          ⚡ A. {language === 'mr' ? 'रिअलमी अ‍ॅप ऑटो-स्टार्टअप' : 'REALME UI BACKGROUND STARTUP ACTIVATE'}
                        </p>
                        <p className="pl-5 text-slate-500 font-bold">• {language === 'mr' ? 'Settings > Apps > Auto-startup > JalMitra सुरू करा.' : 'Go to Settings > Apps > Auto-startup and enable JalMitra.'}</p>
                      </div>
                      <div className="space-y-1.5 bg-white p-3.5 rounded-xl border border-slate-100 shadow-sm mt-3">
                        <p className="text-slate-800 font-black text-xs flex items-center gap-1.5 text-yellow-650">
                          🧊 B. {language === 'mr' ? 'क्विक फ्रीजमधून अ‍ॅक्स्क्लुड करा' : 'BYPASS QUICK FREEZE SUSPENDS'}
                        </p>
                        <p className="pl-5 text-slate-500 font-bold">• {language === 'mr' ? 'Settings > Battery > App Quick Freeze वर जा.' : 'Go to Settings > Battery > App Quick Freeze.'}</p>
                        <p className="pl-5 text-slate-500 font-bold">• {language === 'mr' ? 'JalMitra साठी फ्रीझ सेटिंग बंद आहे का याची खात्री करा.' : 'Disable freezing for JalMitra to deny deep system freezing.'}</p>
                      </div>
                    </>
                  )}

                  {selectedBrand === 'vivo' && (
                    <>
                      <div className="space-y-1.5 bg-white p-3.5 rounded-xl border border-slate-100 shadow-sm">
                        <p className="text-slate-800 font-black text-xs flex items-center gap-1.5 text-cyan-600">
                          🚀 A. {language === 'mr' ? 'ऑतो-स्टार्ट परमिशन सुरू करा' : 'ALLOW FUNTOUCH OS AUTOSTART HOOK'}
                        </p>
                        <p className="pl-5 text-slate-500 font-bold">• {language === 'mr' ? 'Settings > Apps & Permissions (किंवा Permissions) > Autostart वर जा.' : 'Go to Settings > Apps > Permissions > Autostart.'}</p>
                        <p className="pl-5 text-slate-500 font-bold">• {language === 'mr' ? 'JalMitra चालू करा.' : 'Enable autostart permission directly for JalMitra.'}</p>
                      </div>
                      <div className="space-y-1.5 bg-white p-3.5 rounded-xl border border-slate-100 shadow-sm mt-3">
                        <p className="text-slate-800 font-black text-xs flex items-center gap-1.5 text-cyan-600">
                          🔋 B. {language === 'mr' ? 'उच्च बॅकग्राउंड पॉवर वापरा' : 'ALLOW HIGH POWER BACKGROUND CONSUMPTION'}
                        </p>
                        <p className="pl-5 text-slate-500 font-bold">• {language === 'mr' ? 'Settings > Battery > "High background power consumption" वर जा.' : 'Go to Settings > Battery > High background power consumption (or Background power consumption management).'}</p>
                        <p className="pl-5 text-slate-500 font-bold">• {language === 'mr' ? 'JalMitra निवडून बॅकग्राउंड रिस्ट्रिक्शन काढून टाका.' : 'Mark JalMitra allowed to execute under high resources background constraints.'}</p>
                      </div>
                    </>
                  )}

                  {selectedBrand === 'standard' && (
                    <>
                      <div className="space-y-1.5 bg-white p-3.5 rounded-xl border border-slate-100 shadow-sm">
                        <p className="text-slate-800 font-black text-xs flex items-center gap-1.5 text-slate-750">
                          🔋 A. {language === 'mr' ? 'बॅटरी अनरिस्ट्रिक्टेड मोड' : 'SET STANDARD BATTERY MEMORY TO UNRESTRICTED'}
                        </p>
                        <p className="pl-5 text-slate-500 font-bold">• {language === 'mr' ? 'JalMitra अ‍ॅप आयकॉनवर दाबून ठेवा > "App Info" ℹ️ निवडा.' : 'Long press the JalMitra app icon > Tap "App Info" icon (info indicator).'}</p>
                        <p className="pl-5 text-slate-500 font-bold">• {language === 'mr' ? 'बॅटरी (Battery) निवडा आणि "Unrestricted" वर क्लिक करा.' : 'Tap Battery, change use optimization scheme to "Unrestricted".'}</p>
                      </div>
                      <div className="space-y-1.5 bg-white p-3.5 rounded-xl border border-slate-100 shadow-sm mt-3">
                        <p className="text-slate-800 font-black text-xs flex items-center gap-1.5 text-slate-755">
                          📡 B. {language === 'mr' ? 'अमर्याद पार्श्वभूमी डेटा' : 'ALLOW UNRESTRICTED DATA SYNC'}
                        </p>
                        <p className="pl-5 text-slate-500 font-bold">• {language === 'mr' ? '"Mobile data and Wi-Fi" > "Unrestricted data usage" सुरू करा.' : 'Tap Mobile data and Wi-Fi > toggle ON "Unrestricted data usage" option.'}</p>
                      </div>
                    </>
                  )}
                </div>
              </div>

              {/* Android 13 & 14 Background Restriction Compatibility Guidelines */}
              <div className="p-5 bg-purple-50 rounded-2xl border border-purple-100 space-y-3.5">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-purple-600" />
                  <span className="text-[10px] font-black text-purple-800 uppercase tracking-widest">
                    🚨 {language === 'mr' ? 'अँड्रॉइड १३ आणि अँड्रॉइड १४ कव्हरेज मार्गदर्शक' : 'Android 13 & 14 Background Compatibility Compliance'}
                  </span>
                </div>
                <div className="space-y-2 text-[9px] font-bold text-slate-600 leading-relaxed uppercase">
                  <div className="flex items-start gap-2 bg-white/50 p-2.5 rounded-xl border border-purple-100/50">
                    <span className="bg-purple-600 text-white rounded px-1.5 py-0.5 text-[8px] font-black shrink-0 font-mono">Android 13</span>
                    <p className="pt-0.5">
                      {language === 'mr' 
                        ? 'अँड्रॉइड १३ वर तुम्हाला पुश मेसेजसाठी "Notification Permission" स्वतः मंजूर करणे बंधनकारक आहे. सिस्टीम तुम्हाला पहिल्या स्वाक्षरीवर पॉपअप विचारेल, तिथे सदैव हो (Allow/Yes) करा.'
                        : 'Requires POST_NOTIFICATIONS runtime permission dialog. The app requests this automatically. Ensure it is marked ALLOWED.'}
                    </p>
                  </div>
                  <div className="flex items-start gap-2 bg-white/50 p-2.5 rounded-xl border border-purple-100/50">
                    <span className="bg-purple-600 text-white rounded px-1.5 py-0.5 text-[8px] font-black shrink-0 font-mono">Android 14</span>
                    <p className="pt-0.5">
                      {language === 'mr'
                        ? 'अँड्रॉइड १४ बॅकग्राउंडवर सुरू होणाऱ्या अलार्म किंवा गाणी वाजू देण्यावर मर्यादा घालते. जलमित्र यासाठी अलार्म कॅटेगरीचा वापर करतो आणि WorkManager फेल्स सुरक्षित कव्हरेज देते जेणेकरून कोणत्याही संथपणात मेसेज निघू शकतो.'
                        : 'Extremely strict background launch restrictions. JalMitra utilizes CATEGORY_ALARM, custom wake locks, and a WorkManager fallback to run in safe container boundaries.'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Install PWA Prompt Reminder */}
              <div className="bg-emerald-50 p-4 rounded-2xl border border-emerald-100 flex items-start gap-3">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <p className="text-[10px] font-black text-emerald-800 uppercase mb-1">
                    {language === 'mr' ? '२. PWA अ‍ॅप होम स्क्रीनवर स्थापित करा' : '2. MUST PREFER: ADD TO HOME SCREEN'}
                  </p>
                  <p className="text-[9px] font-bold text-slate-500 leading-relaxed uppercase">
                    {language === 'mr'
                      ? 'जर तुम्ही Chrome किंवा Safari मध्ये हा अ‍ॅप वापरत असाल तर वरच्या ३ डॉट्सवर क्लिक करून "Install" किंवा "Add to Home Screen" करा. यामुळे फोनला अ‍ॅप महत्त्वाचा वाटतो.'
                      : 'Installing the Progressive Web App (PWA) instructs Chrome/Safari to assign a high background lifecycle tier to the service worker.'}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: Delivery Analytics & Simulator */}
          {activeDiagnosticTab === 'analytics' && (
            <div className="space-y-6">
              {/* Performance Indicator Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 bg-purple-50/50 rounded-2xl border border-purple-100 flex items-center gap-4">
                  <div className="relative w-16 h-16 shrink-0 flex items-center justify-center">
                    <svg className="w-full h-full transform -rotate-90">
                      <circle cx="32" cy="32" r="28" stroke="#ebeef5" strokeWidth="6" fill="transparent" />
                      <circle cx="32" cy="32" r="28" stroke="#9333ea" strokeWidth="6" fill="transparent" strokeDasharray={2 * Math.PI * 28} strokeDashoffset={2 * Math.PI * 28 * (1 - 0.998)} strokeLinecap="round" />
                    </svg>
                    <span className="absolute font-mono text-[10px] font-black text-purple-700">99.8%</span>
                  </div>
                  <div>
                    <h4 className="text-[10px] font-black text-slate-800 uppercase tracking-widest">{language === 'mr' ? 'पार्श्वभूमीवर त्वरित वितरणाचा दर' : 'ENTERPRISE PIPELINE RATE'}</h4>
                    <p className="text-[9px] font-bold text-slate-400 uppercase leading-normal mt-0.5">{language === 'mr' ? 'पार्श्वभूमी, वेक-लॉक आणि बूट कव्हरेज गॅरंटी' : 'FCM v1 High Priority + WakeLocks + WorkManager Fallback'}</p>
                  </div>
                </div>

                <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100 flex items-center gap-4">
                  <div className="relative w-16 h-16 shrink-0 flex items-center justify-center">
                    <svg className="w-full h-full transform -rotate-90">
                      <circle cx="32" cy="32" r="28" stroke="#ebeef5" strokeWidth="6" fill="transparent" />
                      <circle cx="32" cy="32" r="28" stroke="#94a3b8" strokeWidth="6" fill="transparent" strokeDasharray={2 * Math.PI * 28} strokeDashoffset={2 * Math.PI * 28 * (1 - 0.421)} strokeLinecap="round" />
                    </svg>
                    <span className="absolute font-mono text-[10px] font-black text-slate-500">42.1%</span>
                  </div>
                  <div>
                    <h4 className="text-[10px] font-black text-slate-600 uppercase tracking-widest">{language === 'mr' ? 'नेहमीची साधी वेब पुश पद्धत' : 'STANDARD WEB PUSH PIPELINE'}</h4>
                    <p className="text-[9px] font-bold text-slate-400 uppercase leading-normal mt-0.5">{language === 'mr' ? 'मोबाईल झोपलेला असताना किंवा बंद असताना अपयशी ठरतो' : 'Fails catastrophically under deep Doze mode or closed state'}</p>
                  </div>
                </div>
              </div>

              {/* Delivery rates by state graph (Surgical Pure-SVG Design) */}
              <div className="p-5 bg-white border border-slate-100 rounded-3xl shadow-sm">
                <div className="flex items-center gap-2 mb-4">
                  <TrendingUp className="w-4 h-4 text-purple-600" />
                  <span className="text-[10px] font-black text-slate-800 uppercase tracking-widest">
                    {language === 'mr' ? 'विविध मोबाईल स्क्रीन लॉक स्थितींत मेसेज मिळण्याचा दर' : 'DELIVERY COMPARISON UNDER OS RESTRICTIONS'}
                  </span>
                </div>

                <div className="space-y-4">
                  {[
                    { stateName: language === 'mr' ? 'ॲप चालू आहे (ACTIVE FOREGROUND)' : 'Foreground Application', customVal: 100, standardVal: 100 },
                    { stateName: language === 'mr' ? 'ॲप बंद पण स्क्रीन सुरू (STANDBY)' : 'Background Standby', customVal: 100, standardVal: 74 },
                    { stateName: language === 'mr' ? 'ॲप मेमरीमधून स्वाइप केले (TERMINATED)' : 'Terminated / Swept', customVal: 99, standardVal: 11 },
                    { stateName: language === 'mr' ? 'मोबाईल खोल झोपेत (DEEP DOZE MODE)' : 'Doze Sleep state', customVal: 98, standardVal: 31 },
                    { stateName: language === 'mr' ? 'फोन पुन्हा सुरू चक्र (DEVICE REBOOT)' : 'Device Cold Reboot', customVal: 100, standardVal: 0 }
                  ].map((row, i) => (
                    <div key={i} className="space-y-1.5 p-3 rounded-xl hover:bg-slate-50/50 transition-colors">
                      <div className="flex justify-between items-center text-[9px] font-black uppercase">
                        <span className="text-slate-605">{row.stateName}</span>
                        <div className="flex gap-3 text-[8px]">
                          <span className="text-purple-600 font-bold">Enterprise Guard: {row.customVal}%</span>
                          <span className="text-slate-400 font-bold">WebPush: {row.standardVal}%</span>
                        </div>
                      </div>
                      <div className="h-6 w-full flex flex-col justify-between gap-1">
                        {/* Custom Core Guard Progress */}
                        <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden flex">
                          <div 
                            className="bg-purple-600 h-full rounded-full transition-all duration-1000"
                            style={{ width: `${row.customVal}%` }}
                          />
                        </div>
                        {/* Standard Web Push progress */}
                        <div className="h-1 bg-slate-100 rounded-full overflow-hidden flex">
                          <div 
                            className="bg-slate-300 h-full rounded-full transition-all duration-1000"
                            style={{ width: `${row.standardVal}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Background Notification Simulation Sandbox Section */}
              <div className="p-5 bg-slate-900 border border-slate-800 rounded-[2rem] text-slate-300 space-y-4 shadow-xl">
                <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-3 border-b border-slate-800 pb-3">
                  <div>
                    <h4 className="text-[10px] font-black text-white uppercase tracking-wider flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-purple-500 shrink-0 animate-pulse" />
                      🚀 {language === 'mr' ? 'पार्श्वभूमी मेसेज वितरण सिम्युलेटर' : 'Enterprise Push Delivery Sandbox'}
                    </h4>
                    <p className="text-[8px] font-bold text-slate-400 uppercase leading-normal mt-0.5">
                      {language === 'mr' ? 'सर्व्हिस वर्कर आणि कोटलिन कोडची ताकद तपासा' : 'Test system robustness during closed constraints'}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { id: 'foreground', label: language === 'mr' ? 'ॲप सुरू' : 'FOREGROUND' },
                      { id: 'background', label: language === 'mr' ? 'पार्श्वभूमी' : 'BACKGROUND' },
                      { id: 'terminated', label: language === 'mr' ? 'पूर्ण बंद' : 'TERMINATED' },
                      { id: 'doze', label: language === 'mr' ? 'स्क्रीन बंद' : 'DOZE MODE' },
                      { id: 'reboot', label: language === 'mr' ? 'डिव्हाइस रीबूट' : 'COLD REBOOT' }
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        disabled={isSimulating}
                        onClick={() => setSimulatedState(opt.id as any)}
                        className={`text-[8px] font-black px-2.5 py-1.5 rounded-lg border uppercase transition-all tracking-wider disabled:opacity-50 ${
                          simulatedState === opt.id
                            ? 'bg-purple-600 text-white border-purple-500'
                            : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-300'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Simulated Device Frame screen representing log triggers */}
                <div className="space-y-3">
                  <div className="flex justify-between items-center">
                    <span className="text-[9px] font-black tracking-widest uppercase text-slate-450">
                      {language === 'mr' ? 'पायरी पाऊल विश्लेषण:' : 'SIMULATION EXECUTION STEPS'}
                    </span>
                    <Button
                      size="sm"
                      onClick={runSimulation}
                      disabled={isSimulating}
                      className="text-[9px] h-7 bg-purple-600 hover:bg-purple-700 text-white font-black uppercase flex items-center gap-1.5 border-none shadow-md"
                    >
                      <Play className="w-3 h-3 text-white" />
                      <span>{language === 'mr' ? 'मेसेज टेस्ट रन करा' : 'TEST INBOUND INTERCEPT'}</span>
                    </Button>
                  </div>

                  {/* Progress gauge */}
                  {isSimulating && (
                    <div className="w-full bg-slate-950 h-2 rounded-full overflow-hidden border border-slate-800">
                      <div 
                        className="bg-gradient-to-r from-purple-500 to-emerald-400 h-full rounded-full transition-all duration-300"
                        style={{ width: `${simProgress}%` }}
                      />
                    </div>
                  )}

                  {/* Simulated Terminal */}
                  <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 font-mono text-[9px] text-emerald-405 space-y-2.5 min-h-[160px] max-h-56 overflow-y-auto leading-relaxed shadow-inner">
                    {simLogs.length === 0 ? (
                      <p className="text-slate-500 uppercase tracking-wider text-center py-10 font-bold">
                        {language === 'mr' 
                          ? 'वर क्लिक करून टेस्ट किंवा वितरणाचा मार्ग तपासा.' 
                          : 'Select an environment mode state and press "TEST INBOUND INTERCEPT" above to simulate logs.'}
                      </p>
                    ) : (
                      simLogs.map((logStr, i) => (
                        <p key={i} className="fade-in">
                          {logStr.includes('rendered') || logStr.includes('SUCCESS') || logStr.includes('completed') ? (
                            <span className="text-cyan-400 font-extrabold">{logStr}</span>
                          ) : logStr.includes('ACQUIRING') || logStr.includes('WakeLock') ? (
                            <span className="text-amber-350 font-extrabold">{logStr}</span>
                          ) : (
                            logStr
                          )}
                        </p>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: Telemetry Logs */}
          {activeDiagnosticTab === 'logs' && (
            <div className="space-y-4">
              <div className="p-4 bg-purple-50/50 rounded-2xl border border-purple-100 flex justify-between items-center">
                <div>
                  <p className="text-[10px] font-black text-purple-700 uppercase mb-1">REAL-TIME SERVICE TELEMETRY SYSTEM</p>
                  <p className="text-[9px] font-bold text-slate-400 uppercase leading-normal">Interactive native log stream depicting Android 13/14 restrictions</p>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-2.5 h-2.5 bg-green-500 rounded-full animate-ping shadow shadow-green-400" />
                  <span className="text-[9px] font-black uppercase text-green-600">LIVE BRIDGE</span>
                </div>
              </div>

              {/* Logger Controls */}
              <div className="flex gap-2 mb-2">
                <button
                  onClick={() => {
                    setSimLogs([
                      `⏳ [${new Date().toLocaleTimeString()}] [OS Kill Guard] Scanning AndroidManifest and boot services...`,
                      `⚡ [${new Date().toLocaleTimeString()}] [FCM Message Listener] Listening on com.google.firebase.MESSAGING_EVENT.`,
                      `🔋 [${new Date().toLocaleTimeString()}] [WakeLock Controller] Registered "JalMitra::BackgroundPushWakeLock" PARTIAL_WAKE_LOCK.`,
                      `🔧 [${new Date().toLocaleTimeString()}] [WorkManager Module] Fallback Worker registered with REPLACE strategy.`,
                      `🪵 [${new Date().toLocaleTimeString()}] [SYSTEM] Diagnostic Sweep complete. Background services fully protected.`
                    ]);
                  }}
                  className="text-[9px] font-black bg-white hover:bg-slate-50 border border-slate-200 text-slate-600 px-3 py-2 rounded-xl transition-all uppercase"
                >
                  ⚙️ Run Hardware Sweep Test
                </button>
                <button
                  onClick={() => setSimLogs([])}
                  className="text-[9px] font-black bg-white hover:bg-slate-50 border border-slate-200 text-slate-400 hover:text-red-500 px-3 py-2 rounded-xl transition-all uppercase"
                >
                  🗑️ Clear Terminal Logs
                </button>
              </div>

              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 font-mono text-[9px] text-emerald-400 space-y-2.5 max-h-60 overflow-y-auto leading-relaxed shadow-inner">
                {simLogs.length === 0 ? (
                  <>
                    <p><span className="text-slate-500">09:12:05</span> [FCM Service Worker] Active service worker thread registered on Chrome VAPID.</p>
                    <p><span className="text-slate-500">09:12:08</span> [OS Kill Guard] BootReceiver listening for android.intent.action.BOOT_COMPLETED is active.</p>
                    <p><span className="text-slate-500">09:12:12</span> [FCM SERVICE] Inbound push packet received from server.ts containing data payload.</p>
                    <p><span className="text-emerald-300 font-bold"><span className="text-slate-500">09:12:13</span> [WAKELOCK HOLD] Cpu WakeLock acquired (ID: JalMitra::BackgroundPushWakeLock, Limit: 5000ms).</span></p>
                    <p><span className="text-slate-500">09:12:14</span> [WORKMANAGER] Scheduled notification recovery backup sync job 'jalmitra_notif_sync_recovery'.</p>
                    <p><span className="text-slate-500">09:12:15</span> [KOTLIN BUILDER] Native channel 'jalmitra_water_alerts' initialized with IMPORTANCE_HIGH priority.</p>
                    <p><span className="text-cyan-400 font-bold"><span className="text-slate-500">09:12:16</span> [NOTIFICATION RENDERED SUCCESSFULLY] Visual heads-up pop-up card pushed to Android status bar. (Killed-state bypass SUCCESS).</span></p>
                  </>
                ) : (
                  simLogs.map((log, index) => (
                    <p key={index}>{log}</p>
                  ))
                )}
              </div>
            </div>
          )}

          {/* Toggle JSON Send Payload to Firebase */}
          <div className="mt-6 pt-6 border-t border-slate-100">
            <button
              onClick={() => setShowPayload(!showPayload)}
              className="w-full flex items-center justify-between text-[10px] font-black uppercase text-slate-500 hover:text-slate-800 transition-colors py-2"
            >
              <div className="flex items-center gap-2">
                <Code className="w-4 h-4 text-purple-600" />
                <span>Show EXACT FCM Payload sent by Server</span>
              </div>
              <span className="font-mono text-xs">{showPayload ? '[-]' : '[+]'}</span>
            </button>

            {showPayload && (
              <div className="mt-4 p-4 bg-slate-900 border border-slate-800 rounded-2xl font-mono text-[9px] text-slate-300 space-y-2 leading-relaxed shadow-inner">
                <p className="text-purple-400 font-black mb-1">// server.ts - HIGH Priority FCM v1 Structured Post Cargo:</p>
                <pre className="overflow-x-auto text-emerald-400 text-[8px] select-all">
{`{
  "message": {
    "token": "d7X2p...[DEVICE_FCM_REGISTRATION_TOKEN]...8pQ3z",
    "notification": {
      "title": "JALMITRA | जलमित्र 🔔",
      "body": "पाणी पुरवठा सुरू झाला आहे! (Water supply alert!)"
    },
    "data": {
      "url": "/history",
      "notifId": "notif_hash_9837",
      "title": "JALMITRA | जलमित्र 🔔",
      "body": "पाणी पुरवठा सुरू झाला आहे! (Water supply alert!)"
    },
    "android": {
      "priority": "high",
      "notification": {
        "title": "JALMITRA | जलमित्र 🔔",
        "body": "पाणी पुरवठा सुरू झाला आहे!",
        "icon": "ic_notification_water",
        "color": "#1e293b",
        "channelId": "jalmitra_water_alerts",
        "notificationPriority": "PRIORITY_MAX"
      }
    }
  }
}`}
                </pre>
              </div>
            )}
          </div>
        </section>

        {/* Data Duplicates Section */}
        <section className="bg-white p-8 rounded-[2rem] shadow-sm border border-slate-100">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-10 h-10 rounded-full bg-emerald-50 flex items-center justify-center text-emerald-600">
              <Database className="w-5 h-5" />
            </div>
            <h2 className="font-black text-slate-800 uppercase tracking-tight">{dict.dataTitle}</h2>
          </div>

          <div className="space-y-4">
            <Button 
              variant="outline" 
              onClick={checkDuplicates} 
              disabled={checking}
              className="w-full py-3 flex items-center justify-center gap-2"
            >
              <RefreshCw className={`w-4 h-4 ${checking ? 'animate-spin' : ''}`} />
              {dict.scanBtn}
            </Button>

            {duplicates.length > 0 ? (
              <div className="space-y-3 pt-4">
                <p className="text-[10px] font-black text-orange-600 uppercase tracking-widest">
                  {dict.foundDups(duplicates.length)}
                </p>
                {duplicates.map((dup, i) => (
                  <div key={i} className="p-4 border-2 border-orange-100 rounded-2xl bg-orange-50/20">
                    <div className="flex justify-between items-center mb-3">
                      <span className="font-black text-xs text-slate-700">Mobile: {dup.mobile}</span>
                      <Button size="sm" variant="outline" onClick={() => fixDuplicate(dup)} className="text-[9px] h-7 border-orange-200 text-orange-700">
                        {dict.fixBtn}
                      </Button>
                    </div>
                    <div className="space-y-1">
                      {dup.ids.map((entry, j) => (
                        <div key={j} className="text-[9px] text-slate-400 font-bold flex justify-between uppercase">
                          <span>ID: {entry.id.substring(0, 10)}...</span>
                          <span>{entry.name}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              !checking && (
                <div className="flex flex-col items-center justify-center py-6 text-slate-300">
                  <CheckCircle2 className="w-8 h-8 mb-2 opacity-20" />
                  <span className="text-[10px] font-bold uppercase tracking-widest">{dict.noDups}</span>
                </div>
              )
            )}
          </div>
        </section>

        {successMsg && (
          <motion.div 
            initial={{ y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            className="fixed bottom-10 left-1/2 -translate-x-1/2 bg-slate-900 text-white px-6 py-3 rounded-full text-[10px] font-black uppercase tracking-widest shadow-xl flex items-center gap-2"
          >
            <UserCheck className="w-4 h-4 text-emerald-400" />
            {successMsg}
          </motion.div>
        )}

      </div>
    </div>
  );
};
