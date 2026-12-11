import React, { useState, useEffect } from 'react';
import { 
  collection, 
  query, 
  where, 
  onSnapshot, 
  orderBy,
  limit,
  doc,
  deleteDoc,
  updateDoc,
  setDoc,
  getDocs,
  increment
} from 'firebase/firestore';
import { db, auth, getFirebaseMessaging } from '../lib/firebase';
import { getToken, onMessage } from 'firebase/messaging';
import { useApp } from '../context/AppContext';
import { cn, MARATHI_DICTIONARY, ENGLISH_DICTIONARY, DAYS_MR, DAYS_EN, formatTime12h, NOTIFICATION_SOUNDS } from '../lib/utils';
import { VAPID_PUBLIC_KEY } from '../constants';
import { Card, Button, LanguageToggle, Logo, Input, Select, LOGO_SCHOOL } from './UI';
import { Schedule, Notification as NotifData, Ward } from '../types';
import { Clock, Bell, User, Calendar, LogOut, Droplets, MessageSquare, Send, Trash2, CheckCircle2, RotateCw, Volume2, Music, Zap, Wrench, ShieldCheck, LayoutDashboard, MapPin, Inbox, Network, Copy, Sparkles, Bot } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { SupportRequest } from '../types';
import { addDoc } from 'firebase/firestore';
import { TestDashboard } from './TestDashboard';

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  }
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData?.map(provider => ({
        providerId: provider.providerId,
        email: provider.email,
      })) || []
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export const UserHome = () => {
  const { profile, language } = useApp();
  const dict = language === 'mr' ? MARATHI_DICTIONARY : ENGLISH_DICTIONARY;
  const days = language === 'mr' ? DAYS_MR : DAYS_EN;
  
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [notifications, setNotifications] = useState<NotifData[]>([]);
  const [myReportsCount, setMyReportsCount] = useState<number>(0);
  const [ward, setWard] = useState<Ward | null>(null);
  const [wards, setWards] = useState<Ward[]>([]);
  const [allSchedules, setAllSchedules] = useState<Schedule[]>([]);
  const [activeTab, setActiveTab] = useState<'home' | 'history' | 'requests' | 'profile' | 'community_schedule' | 'ai_helper'>('home');
  const [historyLogs, setHistoryLogs] = useState<any[]>([]);
  
  const [chatMessages, setChatMessages] = useState<{ id: string; role: 'user' | 'model'; text: string; timestamp: Date }[]>(() => {
    try {
      const saved = localStorage.getItem('jalmitra_ai_chat');
      if (saved) {
        const parsed = JSON.parse(saved);
        return parsed.map((m: any) => ({ ...m, timestamp: new Date(m.timestamp) }));
      }
    } catch (e) {}
    return [
      {
        id: 'welcome',
        role: 'model',
        text: language === 'mr' 
          ? "नमस्कार! मी तुमचा 'जलमित्र AI सहाय्यक' आहे. मी तुम्हाला पाणी पुरवठ्याचे वेळापत्रक, तुमच्या तक्रारींची प्रगती, पाणी बचतीच्या सोप्या पद्धती आणि ऑपरेटरच्या संपर्काची माहिती थेट देऊ शकतो. कोणताही प्रश्न खाली लिहा किंवा वरील सुचवलेल्या प्रश्नांवर क्लिक करा!" 
          : "Hello! I am your 'Jalmitra AI Assistant'. I can provide you with your ward's schedules, the current status of your submitted complaints, summer water-saving guidance, and operator contact details. Type your question below or click any of the suggestion buttons above!",
        timestamp: new Date()
      }
    ];
  });
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);

  useEffect(() => {
    localStorage.setItem('jalmitra_ai_chat', JSON.stringify(chatMessages));
  }, [chatMessages, language]);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [requestForm, setRequestForm] = useState({ subject: '', message: '' });
  const [userRequests, setUserRequests] = useState<SupportRequest[]>([]);
  const [activeSession, setActiveSession] = useState<any | null>(null);
  const [hasReported, setHasReported] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [editFormData, setEditFormData] = useState({ name: '', wardId: '', mobile: '' });
  const [showDebugger, setShowDebugger] = useState(false);
  const [hideNotificationStatus, setHideNotificationStatus] = useState(() => {
    return localStorage.getItem('hideNotificationStatus') === 'true';
  });
  const [hideTestSystemButton, setHideTestSystemButton] = useState(() => {
    return localStorage.getItem('hideTestSystemButton') === 'true';
  });
  const [soundEnabled, setSoundEnabled] = useState(() => {
    const saved = localStorage.getItem('soundEnabled');
    return saved === null ? true : saved === 'true';
  });
  const [customSound, setCustomSound] = useState<{name: string, data: string} | null>(() => {
    const saved = localStorage.getItem('customSound');
    return saved ? JSON.parse(saved) : null;
  });
  const [selectedSoundId, setSelectedSoundId] = useState(() => {
    return localStorage.getItem('selectedSoundId') || NOTIFICATION_SOUNDS[0].id;
  });

  useEffect(() => {
    localStorage.setItem('soundEnabled', soundEnabled.toString());
  }, [soundEnabled]);

  useEffect(() => {
    localStorage.setItem('selectedSoundId', selectedSoundId);
  }, [selectedSoundId]);

  useEffect(() => {
    if (customSound) {
      localStorage.setItem('customSound', JSON.stringify(customSound));
    }
  }, [customSound]);

  const lastSeenNotifIdRef = React.useRef<string | null>(null);

  // 3. Notification click navigation and parameter routing
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const notifIdParam = params.get('notifId');
    if (notifIdParam) {
      setSelectedNotifId(notifIdParam);
      setShowNotifInbox(true);
      // Clean the URL quietly 
      const cleanUrl = window.location.pathname;
      window.history.replaceState({}, document.title, cleanUrl);
    }
  }, []);

  const playNotificationSound = (soundUrl?: string) => {
    if (!soundEnabled) return;
    let url = soundUrl;
    
    if (!url) {
      if (selectedSoundId === 'custom' && customSound) {
        url = customSound.data;
      } else {
        url = NOTIFICATION_SOUNDS.find(s => s.id === selectedSoundId)?.url || NOTIFICATION_SOUNDS[0].url;
      }
    }

    const audio = new Audio(url);
    audio.play().catch(e => console.log('Audio play failed:', e));
  };

  const handleCustomSoundUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 2 * 1024 * 1024) {
      alert(language === 'mr' ? 'फाईल खूप मोठी आहे (कमाल २ MB)' : 'File too large (max 2MB)');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const data = event.target?.result as string;
      const newCustom = { name: file.name, data };
      setCustomSound(newCustom);
      setSelectedSoundId('custom');
      playNotificationSound(data);
    };
    reader.readAsDataURL(file);
  };

  const [fcmToken, setFcmToken] = useState<string | null>(null);
  const [notifState, setNotifState] = useState<{
    supported: boolean;
    permission: NotificationPermission;
    swRegistered: boolean;
    tokenGenerated: boolean;
    error: string | null;
  }>({
    supported: "Notification" in window,
    permission: "Notification" in window ? Notification.permission : "default",
    swRegistered: false,
    tokenGenerated: false,
    error: null
  });

  // Production-grade Notification Center tracking states
  const [allNotifsList, setAllNotifsList] = useState<NotifData[]>([]);
  const [readNotifIds, setReadNotifIds] = useState<string[]>(() => {
    const saved = localStorage.getItem('jalmitra_read_notif_ids');
    return saved ? JSON.parse(saved) : [];
  });
  const [selectedNotifId, setSelectedNotifId] = useState<string | null>(null);
  const [showNotifInbox, setShowNotifInbox] = useState(false);
  const [inboxFilter, setInboxFilter] = useState<'all' | 'unread'>('all');
  const [activePopupNotif, setActivePopupNotif] = useState<NotifData | null>(null);
  const [subscribedWards, setSubscribedWards] = useState<string[]>(() => {
    const saved = localStorage.getItem('jalmitra_subscribed_wards');
    return saved ? JSON.parse(saved) : [];
  });

  const unreadNotifsCount = allNotifsList.filter(n => {
    const applies = n.targetUserId === profile?.id || (!n.targetUserId && (!n.wardId || n.wardId === profile?.wardId || subscribedWards.includes(n.wardId)));
    const isRead = readNotifIds.includes(n.id);
    return applies && !isRead;
  }).length;

  const syncFcmTokenWard = async (newWardId: string, updatedSubscWards?: string[]) => {
    const activeToken = fcmToken || localStorage.getItem('jalmitra_fcm_token');
    const subs = updatedSubscWards !== undefined ? updatedSubscWards : subscribedWards;
    if (activeToken && profile?.id) {
      try {
        await setDoc(doc(db, 'user_tokens', activeToken), {
          token: activeToken,
          userId: profile.id,
          wardId: newWardId,
          subscribedWards: subs,
          updatedAt: new Date().toISOString(),
          role: 'user'
        }, { merge: true });
        console.log("FCM Token synchronized with Ward:", newWardId, "Subscribed Wards:", subs);
      } catch (e) {
        console.warn("FCM Token synchronization failed:", e);
      }
    }
  };

  const handleToggleWardSubscription = async (tgtWardId: string) => {
    let newSubs: string[];
    if (subscribedWards.includes(tgtWardId)) {
      newSubs = subscribedWards.filter(id => id !== tgtWardId);
    } else {
      newSubs = [...subscribedWards, tgtWardId];
    }
    setSubscribedWards(newSubs);
    localStorage.setItem('jalmitra_subscribed_wards', JSON.stringify(newSubs));
    if (profile?.wardId) {
      await syncFcmTokenWard(profile.wardId, newSubs);
    }
    setSuccessMsg(language === 'mr' ? 'विषय सदस्यता अद्यतनित केली!' : 'Topic Subscription Updated!');
    setTimeout(() => setSuccessMsg(null), 3000);
  };

  const handleMarkAllNotificationsAsRead = () => {
    const applicableIds = allNotifsList
      .filter(n => !n.wardId || n.wardId === profile?.wardId || subscribedWards.includes(n.wardId))
      .map(n => n.id);
    const uniqueIds = Array.from(new Set([...readNotifIds, ...applicableIds]));
    setReadNotifIds(uniqueIds);
    localStorage.setItem('jalmitra_read_notif_ids', JSON.stringify(uniqueIds));
    setSuccessMsg(language === 'mr' ? 'सर्व वाचलेले म्हणून चिन्हांकित केले.' : 'All marked as read.');
    setTimeout(() => setSuccessMsg(null), 3000);
  };

  const handleToggleReadNotif = (id: string) => {
    let updated: string[];
    if (readNotifIds.includes(id)) {
      updated = readNotifIds.filter(x => x !== id);
    } else {
      updated = [...readNotifIds, id];
    }
    setReadNotifIds(updated);
    localStorage.setItem('jalmitra_read_notif_ids', JSON.stringify(updated));
  };

  const initNotifications = async () => {
    if (!("Notification" in window)) {
      setNotifState(prev => ({ ...prev, supported: false, error: 'Not supported' }));
      return;
    }

    try {
      if (Notification.permission !== "granted") {
        const permission = await Notification.requestPermission();
        setNotifState(prev => ({ ...prev, permission }));
      }

      if ("serviceWorker" in navigator) {
        const reg = await navigator.serviceWorker.register("/firebase-messaging-sw.js", {
            scope: '/'
        });
        try {
          reg.update();
        } catch (swErr) {
          console.warn("Service worker soft-update failed:", swErr);
        }
        setNotifState(prev => ({ ...prev, swRegistered: true }));
        console.log("SW registered/found", reg);

        // Get FCM token
        const messaging = await getFirebaseMessaging();
        if (messaging && Notification.permission === "granted" && profile?.id) {
          const token = await getToken(messaging, { 
            serviceWorkerRegistration: reg,
            vapidKey: VAPID_PUBLIC_KEY
          }).catch(e => {
            console.warn("FCM getToken failed:", e);
            setNotifState(prev => ({ ...prev, error: String(e) }));
            return null;
          });

          if (token) {
            setNotifState(prev => ({ ...prev, tokenGenerated: true }));
            setFcmToken(token);
            try {
              localStorage.setItem('jalmitra_fcm_token', token);
              await setDoc(doc(db, 'user_tokens', token), {
                token,
                userId: profile.id,
                wardId: profile.wardId,
                subscribedWards: subscribedWards,
                updatedAt: new Date().toISOString(),
                role: 'user'
              }, { merge: true });
              console.log("FCM Token successfully stored/updated in Firestore:", token.substring(0, 10) + "...");
            } catch (err) {
              console.error("Failed to store FCM token: ", err);
            }
          }
        }

        // Handle foreground messages
        onMessage(messaging!, (payload) => {
          console.log('Foreground message received in UserHome:', payload);
          if (payload.notification) {
            triggerSystemNotification(payload.notification.title || 'ZP Update', payload.notification.body || '');
            playNotificationSound();
          }
        });
      }
    } catch (err) {
      console.log("Notification init failed", err);
      setNotifState(prev => ({ ...prev, error: String(err) }));
    }
  };

  // Request Notification Permission on load and register SW
  useEffect(() => {
    if (profile?.id) {
      initNotifications();
    }
  }, [profile?.id]);

  const triggerSystemNotification = (title: string, body: string) => {
    if ("Notification" in window && Notification.permission === "granted") {
      try {
        // Try SW notification first as it works better on mobile
        if ("serviceWorker" in navigator) {
          navigator.serviceWorker.ready.then(registration => {
            registration.showNotification(title, {
              body,
              icon: "/school_logo.png",
              badge: "/school_logo.png",
              vibrate: [200, 100, 200],
              tag: "water-app-alert",
              renotify: true
            } as any);
          });
        } else {
          // Fallback to standard Notification
          new Notification(title, {
            body,
            icon: "/school_logo.png",
            tag: "water-app-alert"
          });
        }
      } catch (e) {
        console.error("System notification failed", e);
      }
    }
  };

  useEffect(() => {
    if (profile) {
      setEditFormData({ name: profile.name, wardId: profile.wardId, mobile: profile.mobile });
    }
  }, [profile, isEditing]);

  const todayDate = new Date();
  const todayStr = todayDate.toISOString().split('T')[0];
  const today = todayDate.getDay();
  
  const tomorrowDate = new Date();
  tomorrowDate.setDate(tomorrowDate.getDate() + 1);
  const tomorrowStr = tomorrowDate.toISOString().split('T')[0];
  
  useEffect(() => {
    if (!profile?.wardId) return;

    // Fetch Ward Name
    const unsubWard = onSnapshot(doc(db, 'wards', profile.wardId), (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data() as Ward & { lastStatusUpdate?: string };
        const newWard = { id: docSnap.id, ...data } as Ward;
        
        // Play sound if status changed to running
        if (newWard.isWaterRunning && ward && !ward.isWaterRunning) {
          playNotificationSound();
        }
        
        setWard(newWard);
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `wards/${profile.wardId}`);
    });

    const unsubAllWards = onSnapshot(collection(db, 'wards'), (snap) => {
      setWards(snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Ward)));
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'wards');
    });

    // Fetch All Community Requests
    const qCommunityReqs = query(
      collection(db, 'requests'),
      orderBy('timestamp', 'desc'),
      limit(50)
    );
    const unsubReqs = onSnapshot(qCommunityReqs, (snap) => {
      setUserRequests(snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as SupportRequest)));
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'requests');
    });

    // Fetch All Schedules
    const unsubAllSchedules = onSnapshot(collection(db, 'schedules'), (snap) => {
      setAllSchedules(snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Schedule)));
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'schedules');
    });

    // Fetch Schedules for the ward
    const qSchedules = query(
      collection(db, 'schedules'), 
      where('wardId', '==', profile.wardId)
    );
    const unsubSchedules = onSnapshot(qSchedules, (snap) => {
      const list = snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Schedule));
      setSchedules(list);
      setLoading(false);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'schedules');
    });

    // Fetch Notifications
    const qNotifs = query(
      collection(db, 'notifications'),
      orderBy('timestamp', 'desc')
    );
    const unsubNotifs = onSnapshot(qNotifs, (snap) => {
      const allNotifs = snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as NotifData));
      setAllNotifsList(allNotifs);
      
      // If we have a new notification that's more recent than we've seen
      if (!snap.empty) {
        const newest = allNotifs[0];
        if (lastSeenNotifIdRef.current === null) {
          // Initialize lastSeen without notifying for first load of historical data
          lastSeenNotifIdRef.current = newest.id;
        } else if (newest.id !== lastSeenNotifIdRef.current) {
          // New actual notification arrived
          lastSeenNotifIdRef.current = newest.id;
          const isTargetedUser = newest.targetUserId === profile.id;
          const isTargetedWard = !newest.wardId || newest.wardId === 'all' || newest.wardId === profile.wardId || subscribedWards.includes(newest.wardId);
          
          if (isTargetedUser || (!newest.targetUserId && isTargetedWard)) {
            triggerSystemNotification(dict.notifications, newest.message);
            playNotificationSound();
            setActivePopupNotif(newest);
          }
        }
      }

      const startOfToday = new Date();
      startOfToday.setHours(0, 0, 0, 0);
      const startTimestamp = startOfToday.getTime();
      
      const filtered = allNotifs.filter(n => {
        const matchesDate = new Date(n.timestamp).getTime() >= startTimestamp;
        const matchesUser = n.targetUserId === profile.id;
        const matchesWard = !n.wardId || n.wardId === profile.wardId || subscribedWards.includes(n.wardId);
        return matchesDate && (matchesUser || (!n.targetUserId && matchesWard));
      }).slice(0, 5);
      setNotifications(filtered);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'notifications');
    });

    // Fetch active session
    const qSessions = query(
      collection(db, 'supplySessions'),
      where('wardId', '==', profile.wardId),
      where('status', '==', 'active'),
      limit(1)
    );
    const unsubSessions = onSnapshot(qSessions, (snap) => {
      if (!snap.empty) {
        const session = { id: snap.docs[0].id, ...snap.docs[0].data() } as { id: string, startTime: string };
        
        setActiveSession(session);
        const qReport = query(
           collection(db, 'waterReports'),
           where('sessionId', '==', session.id),
           where('userId', '==', profile.id),
           limit(1)
        );
        getDocs(qReport).then(reportSnap => {
           setHasReported(!reportSnap.empty);
         });
      } else {
        setActiveSession(null);
        setHasReported(false);
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'supplySessions');
    });

    // Fetch History Logs
    const qHistory = query(
      collection(db, 'waterSupplyLog'),
      where('wardId', '==', profile.wardId),
      orderBy('startTime', 'desc'),
      limit(20)
    );
    const unsubHistory = onSnapshot(qHistory, (snap) => {
      setHistoryLogs(snap.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'waterSupplyLog');
    });

    // Fetch total water reports of this user
    const qMyReports = query(
      collection(db, 'waterReports'),
      where('userId', '==', profile.id)
    );
    const unsubMyReports = onSnapshot(qMyReports, (snap) => {
      setMyReportsCount(snap.size);
    }, (error) => {
      console.warn('Failed to listen to my reports:', error);
    });

    return () => {
      unsubWard();
      unsubAllWards();
      unsubReqs();
      unsubAllSchedules();
      unsubSchedules();
      unsubNotifs();
      unsubSessions();
      unsubHistory();
      unsubMyReports();
    };
  }, [profile, subscribedWards]);

  useEffect(() => {
    if (profile?.id) {
      let isFirstUpdate = true;
      const updateActivity = async () => {
        try {
          const updates: any = {
            lastActive: new Date().toISOString()
          };
          if (isFirstUpdate) {
            updates.totalVisits = increment(1);
            isFirstUpdate = false;
          } else {
            updates.activeMinutes = increment(5);
          }
          await updateDoc(doc(db, 'users', profile.id), updates);
        } catch (e) {
          console.error("Activity update failed", e);
        }
      };
      
      updateActivity();
      const interval = setInterval(updateActivity, 1000 * 60 * 5); // Every 5 mins
      return () => clearInterval(interval);
    }
  }, [profile?.id]);

  const todaySchedule = schedules.find(s => s.date === todayStr);
  const tomorrowSchedule = schedules.find(s => s.date === tomorrowStr);

  const handleLogout = async () => {
    try {
      const activeToken = fcmToken || localStorage.getItem('jalmitra_fcm_token');
      if (activeToken) {
        console.log("Deleting token from DB during logout:", activeToken.substring(0, 10));
        await deleteDoc(doc(db, 'user_tokens', activeToken));
        localStorage.removeItem('jalmitra_fcm_token');
      }
    } catch (e) {
      console.warn("Could not sweep token on logout: ", e);
    }
    auth.signOut();
  };

  const handleUpdateProfile = async () => {
    if (!profile) return;
    
    // Basic validation for mobile
    const mobileClean = editFormData.mobile.trim();
    if (mobileClean.length !== 10 || !/^\d+$/.test(mobileClean)) {
      setErrorMsg(dict.invalidMobile);
      setTimeout(() => setErrorMsg(null), 3000);
      return;
    }

    try {
      await updateDoc(doc(db, 'users', profile.id), {
        name: editFormData.name.trim(),
        wardId: editFormData.wardId,
        mobile: mobileClean
      });
      setSuccessMsg(dict.profileUpdated);
      setIsEditing(false);
      setTimeout(() => setSuccessMsg(null), 3000);
    } catch (err: any) {
      setErrorMsg(err.message || "Profile update error");
      setTimeout(() => setErrorMsg(null), 3000);
    }
  };

  const handleSendAiMessage = async (textToSend?: string) => {
    const inputMsg = textToSend || chatInput;
    if (!inputMsg.trim() || chatLoading) return;

    const userMsg = {
      id: Math.random().toString(),
      role: 'user' as const,
      text: inputMsg,
      timestamp: new Date()
    };
    
    setChatMessages(prev => [...prev, userMsg]);
    if (!textToSend) {
      setChatInput('');
    }
    setChatLoading(true);

    try {
      // Package clean context overview payload for backend proxy so Gemini knows current stats
      const contextData = {
        profileName: profile?.name,
        userWardName: ward?.name || 'User Ward',
        schedules: allSchedules.map(s => ({
          day: s.day,
          startTime: s.startTime,
          endTime: s.endTime,
          wardName: s.wardId === 'all' ? 'All Wards' : (wards.find(w => w.id === s.wardId)?.name || s.wardId)
        })),
        wards: wards.map(w => ({
          name: w.name,
          isWaterRunning: w.isWaterRunning,
          coordinatorName: w.coordinatorName,
          coordinatorMobile: w.coordinatorMobile
        })),
        requests: userRequests.map(r => ({
          subject: r.subject,
          message: r.message,
          status: r.status,
          operatorReply: r.operatorReply || 'Prashasak has not replied yet'
        }))
      };

      const res = await fetch('/api/gemini/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          message: inputMsg,
          chatHistory: chatMessages.map(m => ({ role: m.role, text: m.text })),
          language: language,
          contextData: contextData
        })
      });

      const data = await res.json();
      if (data.reply) {
        setChatMessages(prev => [...prev, {
          id: Math.random().toString(),
          role: 'model' as const,
          text: data.reply,
          timestamp: new Date()
        }]);
      } else if (data.error) {
        throw new Error(data.error);
      }
    } catch (err: any) {
      console.error(err);
      setChatMessages(prev => [...prev, {
        id: Math.random().toString(),
        role: 'model' as const,
        text: language === 'mr' 
          ? "क्षमस्व, सर्व्हरशी संपर्क साधताना काही तांत्रिक अडचण आली. कृपया पुन्हा प्रयत्न करा." 
          : "Sorry, I had trouble reaching the AI server. Please try again.",
        timestamp: new Date()
      }]);
    } finally {
      setChatLoading(false);
    }
  };


  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !requestForm.subject || !requestForm.message) return;
    setSubmitting(true);
    try {
      await addDoc(collection(db, 'requests'), {
        userId: profile.id,
        userName: profile.name,
        wardId: profile.wardId,
        subject: requestForm.subject,
        message: requestForm.message,
        status: 'pending',
        timestamp: new Date().toISOString()
      });
      setRequestForm({ subject: '', message: '' });
      setSuccessMsg(dict.successRequest);
      setTimeout(() => setSuccessMsg(null), 5000);
    } catch (e) {
      console.error(e);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteRequest = async (id: string) => {
    try {
      setDeletingId(id);
      await deleteDoc(doc(db, 'requests', id));
      setConfirmDeleteId(null);
    } catch (err: any) {
      console.error('Delete error:', err);
    } finally {
      setDeletingId(null);
    }
  };

  const handleReportFilled = async () => {
    if (!profile || !activeSession) return;
    try {
      await addDoc(collection(db, 'waterReports'), {
        sessionId: activeSession.id,
        userId: profile.id,
        userName: profile.name,
        wardId: profile.wardId,
        status: 'filled',
        timestamp: new Date().toISOString()
      });
      setHasReported(true);
    } catch (e) {
      console.error(e);
    }
  };

  if (showDebugger) {
    return <TestDashboard onBack={() => setShowDebugger(false)} language={language} />;
  }

  return (
    <div className="h-[100dvh] bg-slate-50 flex overflow-hidden font-sans selection:bg-blue-100">
      {/* Navigation Sidebar (Desktop) */}
      <aside className="hidden lg:flex w-72 bg-slate-900 text-white flex-col border-r border-slate-800">
        <div className="p-8 border-b border-slate-800 flex items-center gap-4">
          <div className="relative group">
            <div className="absolute -inset-1 bg-gradient-to-tr from-blue-600 to-sky-400 rounded-full blur opacity-40 group-hover:opacity-75 transition duration-500"></div>
            <Logo className="w-10 h-10" />
          </div>
          <div>
            <h1 className="text-xl font-black tracking-tight font-display text-white italic uppercase">{dict.appName}</h1>
            <p className="text-blue-400 text-[8px] uppercase font-black tracking-[0.2em] opacity-80">{dict.citizenPortal}</p>
          </div>
        </div>

        <nav className="flex-1 p-6 space-y-1.5 overflow-y-auto">
          <p className="text-[10px] font-black text-slate-500 uppercase tracking-[0.2em] px-4 mb-4">{dict.navigation}</p>
          <NavBtn active={activeTab === 'home'} onClick={() => setActiveTab('home')} icon={<Calendar className="w-4 h-4" />} label={dict.home} />
          <NavBtn active={activeTab === 'community_schedule'} onClick={() => setActiveTab('community_schedule')} icon={<LayoutDashboard className="w-4 h-4" />} label={dict.wardView} />
          <NavBtn active={activeTab === 'history'} onClick={() => setActiveTab('history')} icon={<Clock className="w-4 h-4" />} label={dict.waterUsageHistory} />
          <NavBtn active={activeTab === 'requests'} onClick={() => setActiveTab('requests')} icon={<MessageSquare className="w-4 h-4" />} label={dict.requests} />
          <NavBtn active={activeTab === 'ai_helper'} onClick={() => setActiveTab('ai_helper')} icon={<Sparkles className="w-4 h-4 text-amber-500 animate-pulse" />} label={dict.aiHelper} />
          <NavBtn active={activeTab === 'profile'} onClick={() => setActiveTab('profile')} icon={<User className="w-4 h-4" />} label={dict.profile} />
        </nav>

        <div className="p-6 bg-slate-950 border-t border-slate-800">
          <div className="flex items-center gap-3 p-3 rounded-xl bg-slate-900 border border-slate-800">
            <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center font-black text-[10px] shadow-lg shadow-blue-900/40">USER</div>
            <div className="flex-1 overflow-hidden">
              <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest leading-none mb-1">{ward?.name}</p>
              <p className="text-[11px] font-bold text-white truncate">{profile?.name}</p>
            </div>
            <button onClick={handleLogout} className="p-2 text-slate-500 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-all">
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Sidebar (Slide-out) */}
      <AnimatePresence>
        {isMobileMenuOpen && (
          <div className="lg:hidden fixed inset-0 z-[100] flex">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsMobileMenuOpen(false)}
              className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
            />
            <motion.aside 
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="relative w-80 bg-slate-900 h-full flex flex-col shadow-2xl"
            >
              <div className="p-8 border-b border-white/5 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <Logo className="w-8 h-8" />
                  <span className="font-black text-white font-display text-lg tracking-tight uppercase">{dict.appName}</span>
                </div>
                <button onClick={() => setIsMobileMenuOpen(false)} className="text-slate-400">
                  <LogOut className="w-6 h-6 rotate-180" /> 
                </button>
              </div>
              
              <nav className="flex-1 p-6 space-y-2 overflow-y-auto">
                <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest px-4 mb-4">{dict.commandMenu}</p>
                {[
                  { id: 'home', icon: <Calendar />, label: dict.home },
                  { id: 'community_schedule', icon: <LayoutDashboard />, label: dict.wardView },
                  { id: 'history', icon: <Clock />, label: dict.waterUsageHistory },
                  { id: 'requests', icon: <MessageSquare />, label: dict.requests },
                  { id: 'ai_helper', icon: <Sparkles className="text-amber-500" />, label: dict.aiHelper },
                  { id: 'profile', icon: <User />, label: dict.profile },
                ].map((item) => (
                  <button
                    key={item.id}
                    onClick={() => { setActiveTab(item.id as any); setIsMobileMenuOpen(false); }}
                    className={cn(
                      "w-full flex items-center gap-4 px-5 py-4 rounded-2xl transition-all font-bold text-sm uppercase tracking-wide",
                      activeTab === item.id ? "bg-blue-600 text-white shadow-lg shadow-blue-600/20" : "text-slate-400 hover:bg-white/5"
                    )}
                  >
                    {React.cloneElement(item.icon as React.ReactElement, { className: "w-5 h-5" })}
                    <span>{item.label}</span>
                  </button>
                ))}
              </nav>

              <div className="p-6 bg-slate-950/50">
                <button onClick={handleLogout} className="w-full flex items-center justify-center gap-2 py-4 rounded-2xl bg-red-500/10 text-red-500 font-black text-xs uppercase tracking-widest transition-all hover:bg-red-500 hover:text-white">
                  <LogOut className="w-4 h-4" />
                  {dict.logout}
                </button>
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col min-w-0 bg-slate-50 relative overflow-hidden">
        {/* Top bar */}
        <header className="h-20 bg-white border-b border-slate-200 flex items-center justify-between px-8 shrink-0 z-20">
          <div className="flex items-center gap-4">
            <button onClick={() => setIsMobileMenuOpen(true)} className="lg:hidden p-2 -ml-2 text-slate-400 hover:text-slate-900 transition-colors">
              <div className="w-6 h-0.5 bg-current mb-1.5 rounded-full" />
              <div className="w-4 h-0.5 bg-current mb-1.5 rounded-full" />
              <div className="w-6 h-0.5 bg-current rounded-full" />
            </button>
            <div className="hidden sm:block">
              <h2 className="text-xl font-black text-slate-900 font-display uppercase tracking-tight">
                {activeTab === 'home' ? dict.citizenPortal : 
                 activeTab === 'community_schedule' ? dict.wardView :
                 activeTab === 'history' ? dict.waterUsageHistory :
                 activeTab === 'requests' ? dict.requests : 
                 activeTab === 'ai_helper' ? dict.aiHelper : dict.profile}
              </h2>
              <div className="flex items-center gap-2">
                <div className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse" />
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                  {ward?.name} • {dict.live}
                </p>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-4 lg:gap-6">
            <button 
              onClick={() => window.location.reload()}
              className="p-2.5 text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-xl transition-all shadow-sm active:scale-95"
              title={language === 'mr' ? 'रीफ्रेश' : 'Refresh'}
            >
              <RotateCw className="w-5 h-5" />
            </button>
            <LanguageToggle />
            <div className="hidden lg:block">
              <button onClick={handleLogout} className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-xl transition-all ml-2" title={dict.logout}>
                <LogOut className="w-5 h-5" />
              </button>
            </div>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto p-4 lg:p-8 space-y-8 scroll-smooth pb-4 lg:pb-4 flex flex-col overscroll-none">
          <AnimatePresence>
            {successMsg && (
              <motion.div 
                initial={{ opacity: 0, y: -50 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -50 }}
                className="fixed top-24 left-1/2 -translate-x-1/2 z-[100] bg-green-900 border border-green-800 text-white px-8 py-4 rounded-3xl shadow-2xl flex items-center gap-4 font-black text-xs uppercase tracking-widest backdrop-blur-xl"
              >
                <div className="w-8 h-8 rounded-full bg-green-500/20 flex items-center justify-center">
                  <Droplets className="w-4 h-4 text-green-400" />
                </div>
                {successMsg}
              </motion.div>
            )}
            {errorMsg && (
              <motion.div 
                initial={{ opacity: 0, y: -50 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -50 }}
                className="fixed top-24 left-1/2 -translate-x-1/2 z-[100] bg-red-900 border border-red-800 text-white px-8 py-4 rounded-3xl shadow-2xl flex items-center gap-4 font-black text-xs uppercase tracking-widest backdrop-blur-xl"
              >
                <div className="w-8 h-8 rounded-full bg-red-500/20 flex items-center justify-center">
                  <Bell className="w-4 h-4 text-red-400" />
                </div>
                {errorMsg}
              </motion.div>
            )}
          </AnimatePresence>

          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ y: 20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: -20, opacity: 0 }}
              transition={{ duration: 0.3 }}
              className="flex-1"
            >
              {activeTab === 'home' && (
                <div className="space-y-8">
                  {/* Summer Special Broadcast */}
                  {notifications.find(n => n.type === 'broadcast_summer') && (
                    <motion.div
                      initial={{ opacity: 0, scale: 0.95 }}
                      animate={{ opacity: 1, scale: 1 }}
                      className="max-w-5xl mx-auto"
                    >
                      <Card className="bg-blue-600 border-none p-8 text-white relative overflow-hidden shadow-xl shadow-blue-200">
                        <div className="absolute top-0 right-0 p-4 opacity-10">
                          <Zap className="w-32 h-32 rotate-12" />
                        </div>
                        <div className="relative z-10 flex flex-col md:flex-row items-center gap-8">
                          <div className="w-16 h-16 rounded-3xl bg-white/20 flex items-center justify-center shrink-0 border border-white/20 backdrop-blur-sm animate-pulse">
                            <Zap className="w-8 h-8 text-white" />
                          </div>
                          <div className="text-center md:text-left space-y-2">
                             <div className="flex items-center justify-center md:justify-start gap-2">
                                <span className="text-[10px] font-black uppercase tracking-[0.3em] text-blue-200">{(dict as any).summerConservationTitle}</span>
                                <span className="w-2 h-2 rounded-full bg-blue-300 animate-ping" />
                             </div>
                             <h3 className="text-xl md:text-2xl font-black font-display tracking-tight leading-tight italic uppercase">
                                {(dict as any).alertSummerConservation}
                             </h3>
                             <p className="text-[10px] font-black text-blue-200/60 uppercase tracking-widest pt-2">
                                {new Date(notifications.find(n => n.type === 'broadcast_summer')?.timestamp || '').toLocaleDateString()}
                             </p>
                          </div>
                        </div>
                        {/* Decorative circle */}
                        <div className="absolute -bottom-20 -left-20 w-48 h-48 bg-blue-500/20 rounded-full blur-3xl" />
                      </Card>
                    </motion.div>
                  )}

                  {/* Live Status Indicator */}
                {ward?.isWaterRunning && (
                  <motion.div 
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    className="flex flex-col gap-4 mb-6"
                  >
                    <div className="bg-green-600 px-6 py-3 flex items-center justify-between shadow-lg shadow-green-200 rounded-2xl">
                      <div className="flex items-center gap-3">
                        <div className="bg-white/20 p-1.5 rounded-lg">
                          <Droplets className="w-4 h-4 text-white animate-bounce" />
                        </div>
                        <div>
                          <p className="text-[10px] font-black text-green-100 uppercase tracking-widest leading-none mb-0.5">{dict.liveStatus}</p>
                          <p className="text-sm font-bold text-white leading-none">
                            {ward.name}: {dict.waterSupplyOn}
                          </p>
                        </div>
                      </div>
                      <span className="flex h-3 w-3 relative">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-3 w-3 bg-white"></span>
                      </span>
                    </div>

                    {activeSession && !hasReported && (
                      <Card className="p-6 border-blue-200 bg-blue-50 shadow-xl shadow-blue-100/50 flex flex-col sm:flex-row items-center justify-between gap-6 border-2 animate-pulse">
                        <div className="text-center sm:text-left">
                          <h4 className="text-sm font-black text-blue-900 uppercase tracking-widest mb-1">{dict.reportFilled}</h4>
                          <p className="text-xs text-blue-700">{dict.pleaseLetUsKnow}</p>
                        </div>
                        <div className="flex gap-3 w-full sm:w-auto">
                           <Button onClick={handleReportFilled} className="flex-1 sm:flex-none uppercase tracking-widest text-[10px] font-black px-8">
                             {dict.yesFilled}
                           </Button>
                           <Button variant="outline" className="flex-1 sm:flex-none border-blue-200 text-blue-600 uppercase tracking-widest text-[10px] bg-white">
                             {dict.no}
                           </Button>
                        </div>
                      </Card>
                    )}

                    {hasReported && (
                      <Card className="p-4 border-green-200 bg-green-50 flex items-center justify-center gap-3">
                        <div className="w-6 h-6 rounded-full bg-green-500 flex items-center justify-center">
                          <Send className="w-3 h-3 text-white" />
                        </div>
                        <p className="text-[10px] font-black text-green-700 uppercase tracking-widest">
                          {dict.thanksReporting}
                        </p>
                      </Card>
                    )}
                  </motion.div>
                )}

                {/* Highlights */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-5xl mx-auto">
                  <Card className="bg-blue-900 bg-gradient-to-br from-blue-900 to-blue-800 text-white border-none relative overflow-hidden p-8 shadow-xl-soft">
                    <div className="relative z-10">
                      <div className="flex items-center gap-2 mb-6">
                        <span className="w-2 h-2 bg-green-400 rounded-full animate-pulse shadow-[0_0_12px_rgba(74,222,128,0.5)]"></span>
                        <span className="text-[10px] font-black uppercase tracking-[0.25em] text-blue-300 font-display">{dict.nextSupply}</span>
                      </div>
                      {todaySchedule ? (
                        <div className="flex items-end justify-between">
                          <div>
                            <p className="text-4xl lg:text-5xl font-black mb-2 font-display tracking-tighter">{formatTime12h(todaySchedule.startTime)}</p>
                            <p className="text-blue-200/80 text-xs font-bold tracking-wide uppercase">{days[today]} - {formatTime12h(todaySchedule.endTime)} पर्यंत</p>
                          </div>
                          <div className="text-right">
                            <p className="text-[10px] font-black uppercase tracking-widest text-blue-400 mb-1">वॉर्ड</p>
                            <p className="text-xl font-black font-display tracking-tight">{ward?.name}</p>
                          </div>
                        </div>
                      ) : tomorrowSchedule ? (
                        <div className="flex items-end justify-between">
                          <div>
                            <p className="text-4xl font-black mb-1">{formatTime12h(tomorrowSchedule.startTime)}</p>
                            <p className="text-blue-200 text-xs font-semibold">{days[(today + 1) % 7]} - {formatTime12h(tomorrowSchedule.endTime)} पर्यंत</p>
                          </div>
                          <div className="text-right">
                            <p className="text-[10px] font-bold uppercase tracking-wider text-blue-400">वॉर्ड</p>
                            <p className="text-xl font-bold">{ward?.name}</p>
                          </div>
                        </div>
                      ) : (
                        <p className="text-lg font-bold opacity-80 py-2">{dict.noSchedule}</p>
                      )}
                    </div>
                    <Droplets className="absolute -bottom-6 -right-6 w-32 h-32 opacity-10 text-white rotate-12" />
                  </Card>

                  <Card className="bg-white border-slate-100 p-8 flex flex-col justify-center relative overflow-hidden group">
                    <div className="flex items-center gap-4 mb-4">
                      <div className="w-12 h-12 bg-blue-100 rounded-2xl flex items-center justify-center text-blue-600 transition-transform group-hover:scale-110">
                        <User className="w-6 h-6" />
                      </div>
                      <div>
                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest leading-none mb-1">{dict.welcomeBack}</p>
                        <h3 className="text-xl font-black text-slate-800 leading-none">{profile?.name}</h3>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 mt-2">
                       <span className="px-3 py-1 bg-slate-100 rounded-full text-[10px] font-black text-slate-500 uppercase tracking-widest">{ward?.name}</span>
                       <span className="px-3 py-1 bg-blue-50 rounded-full text-[10px] font-black text-blue-600 uppercase tracking-widest">{profile?.mobile}</span>
                    </div>
                  </Card>
                </div>

                <div className="space-y-10 max-w-5xl mx-auto">
                  {/* Notifications */}
                  <section>
                    <div className="flex items-center justify-between mb-4 px-1">
                      <div className="flex items-center gap-2.5">
                        <h3 className="text-xs font-black text-slate-400 uppercase tracking-[0.15em] flex items-center gap-2">
                          <Bell className="w-4 h-4" />
                          {dict.notifications}
                        </h3>
                        {unreadNotifsCount > 0 && (
                          <span className="bg-red-500 text-white rounded-full px-2 py-0.5 text-[8px] font-black uppercase animate-pulse shadow-md">
                            {unreadNotifsCount}
                          </span>
                        )}
                      </div>
                      <button 
                        onClick={() => setShowNotifInbox(true)}
                        className="p-1.5 px-3 bg-blue-50 hover:bg-blue-100 text-blue-600 rounded-lg text-[9px] font-bold uppercase tracking-wider border border-blue-100 transition-all flex items-center gap-1.5 shadow-sm active:scale-95 cursor-pointer"
                      >
                        <Inbox className="w-3.5 h-3.5" />
                        <span>{language === 'mr' ? 'सर्व संदेश / इतिहास' : 'Inbox & History'}</span>
                      </button>
                    </div>
                    <div className="space-y-4">
                      {notifications.map((notif, i) => (
                        <motion.div
                          key={notif.id}
                          initial={{ opacity: 0, scale: 0.95 }}
                          animate={{ opacity: 1, scale: 1 }}
                          transition={{ delay: i * 0.1 }}
                        >
                          <Card className="bg-orange-50 border-orange-100 p-5 flex gap-4">
                            <div className="bg-orange-500 p-2.5 rounded-xl text-white h-fit shadow-md shadow-orange-200">
                              <Bell className="w-4 h-4" />
                            </div>
                            <div className="flex-1">
                              <p className="text-sm font-bold text-orange-900 leading-tight mb-1">{dict.notifications}</p>
                              <p className="text-sm text-orange-800/80 leading-relaxed">{notif.message}</p>
                              <p className="text-[10px] font-bold text-orange-400 mt-3 uppercase tracking-wider">
                                {new Date(notif.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                              </p>
                            </div>
                          </Card>
                        </motion.div>
                      ))}
                      {notifications.length === 0 && (
                        <div className="flex flex-col items-center justify-center py-10 opacity-30 grayscale">
                          <Bell className="w-12 h-12 mb-2" />
                          <p className="text-xs font-bold uppercase tracking-widest">No alerts</p>
                        </div>
                      )}
                    </div>
                  </section>

                  {/* Upcoming Schedules */}
                  <section>
                    <div className="px-1 mb-4">
                      <h3 className="text-xs font-black text-slate-400 uppercase tracking-[0.15em] flex items-center gap-2">
                        <Calendar className="w-4 h-4" />
                        {dict.upcomingSchedules}
                      </h3>
                    </div>
                    <div className="bg-white rounded-3xl border border-slate-100 overflow-hidden shadow-2xl shadow-slate-200/40">
                      {schedules
                        .filter(s => s.date && s.date >= todayStr)
                        .sort((a,b) => (a.date || '').localeCompare(b.date || ''))
                        .map((sched, i, filteredList) => {
                        const isToday = sched.date === todayStr;
                        return (
                          <motion.div 
                            key={sched.id}
                            className={cn(
                              "flex items-center justify-between px-8 py-5 transition-all group",
                              i !== filteredList.length - 1 && "border-b border-slate-50",
                              isToday ? "bg-blue-50/20" : "hover:bg-slate-50/50"
                            )}
                          >
                            <div className="flex items-center gap-5">
                              <div className={cn(
                                "w-12 h-12 rounded-2xl flex flex-col items-center justify-center border transition-all duration-300",
                                isToday ? "bg-blue-600 border-blue-500 shadow-lg shadow-blue-200" : "bg-white border-slate-100 group-hover:border-blue-200"
                              )}>
                                 <span className={cn("text-[9px] font-black uppercase leading-none mb-0.5", isToday ? "text-blue-100" : "text-slate-400")}>
                                   {days[sched.dayOfWeek].substring(0, 3)}
                                 </span>
                                 <span className={cn("text-sm font-black leading-none", isToday ? "text-white" : "text-slate-800")}>
                                   {sched.date.split('-')[2]}
                                 </span>
                              </div>
                              <div className="flex flex-col">
                                <span className={cn("text-xs font-black uppercase tracking-widest", isToday ? "text-blue-600" : "text-slate-400")}>
                                  {isToday ? dict.today : sched.date}
                                </span>
                                <span className="text-sm font-black text-slate-800 lowercase">
                                  {formatTime12h(sched.startTime)} - {formatTime12h(sched.endTime)}
                                </span>
                              </div>
                            </div>
                            <div className={cn(
                              "w-10 h-10 rounded-full flex items-center justify-center transition-all",
                              isToday ? "bg-blue-100 text-blue-600" : "bg-slate-50 text-slate-200 group-hover:text-blue-400 group-hover:bg-blue-50"
                            )}>
                               <Droplets className={cn("w-5 h-5", isToday && "animate-bounce")} />
                            </div>
                          </motion.div>
                        );
                      })}
                      {schedules.filter(s => s.date && s.date >= todayStr).length === 0 && (
                         <div className="p-8 text-center text-slate-400 text-xs font-bold uppercase tracking-widest">
                           {dict.noSchedule}
                         </div>
                      )}
                    </div>
                  </section>
                </div>
              </div>
            )}

                {activeTab === 'community_schedule' && (
                  <div className="p-6 pt-12 space-y-10 max-w-5xl mx-auto">
                    <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6 mb-8">
                      <div>
                        <h2 className="text-2xl font-black text-slate-800 tracking-tight font-display uppercase">{dict.allWardsTitle}</h2>
                        <p className="text-slate-400 text-xs font-bold uppercase tracking-widest">{language === 'mr' ? 'गावातील सर्व वॉर्डची स्थिती' : 'Status of all village wards'}</p>
                      </div>
                      <div className="flex items-center gap-4 bg-white px-6 py-3 rounded-2xl border border-slate-100 shadow-soft">
                        <div className="flex items-center gap-2">
                          <div className="w-3 h-3 rounded-full bg-green-500 animate-pulse" />
                          <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">{dict.on}</span>
                        </div>
                        <div className="h-4 w-px bg-slate-100" />
                        <div className="flex items-center gap-2">
                          <div className="w-3 h-3 rounded-full bg-slate-200" />
                          <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">OFF</span>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                      {wards.map(w => {
                        const wardSched = allSchedules.find(s => s.wardId === w.id && s.date === todayStr);
                        return (
                          <motion.div
                            key={w.id}
                            initial={{ opacity: 0, scale: 0.95 }}
                            animate={{ opacity: 1, scale: 1 }}
                          >
                            <Card className={cn(
                              "p-6 transition-all border-2",
                              w.isWaterRunning ? "border-green-200 bg-green-50/30" : "border-slate-50"
                            )}>
                              <div className="flex justify-between items-start mb-6">
                                <div className="flex items-center gap-3">
                                  <div className={cn(
                                    "w-10 h-10 rounded-xl flex items-center justify-center shadow-lg",
                                    w.isWaterRunning ? "bg-green-600 text-white shadow-green-200" : "bg-slate-100 text-slate-400 shadow-slate-100"
                                  )}>
                                    <MapPin className="w-5 h-5" />
                                  </div>
                                  <div>
                                    <h4 className="font-black text-slate-800 text-sm uppercase tracking-tight">{w.name}</h4>
                                    <div className="flex items-center gap-1.5">
                                      <span className={cn(
                                        "w-1.5 h-1.5 rounded-full",
                                        w.isWaterRunning ? "bg-green-500 animate-pulse" : "bg-slate-300"
                                      )} />
                                      <p className={cn(
                                        "text-[9px] font-black uppercase tracking-widest",
                                        w.isWaterRunning ? "text-green-600" : "text-slate-400"
                                      )}>
                                        {w.isWaterRunning ? dict.waterSupplyOn : "OFF"}
                                      </p>
                                    </div>
                                  </div>
                                </div>
                              </div>

                              <div className="space-y-4">
                                <div className="p-4 bg-white rounded-2xl border border-slate-100">
                                  <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-2">{dict.todaySchedule}</p>
                                  {wardSched ? (
                                    <div className="flex items-center justify-between">
                                      <div className="flex items-center gap-2">
                                        <Clock className="w-3.5 h-3.5 text-blue-500" />
                                        <span className="text-xs font-black text-slate-700">
                                          {formatTime12h(wardSched.startTime)} - {formatTime12h(wardSched.endTime)}
                                        </span>
                                      </div>
                                    </div>
                                  ) : (
                                    <p className="text-[10px] font-bold text-slate-300 italic">{dict.noSchedule}</p>
                                  )}
                                </div>

                                {w.isWaterRunning && (
                                  <div className="flex items-center gap-2 px-2">
                                    <Droplets className="w-3 h-3 text-green-500 animate-bounce" />
                                    <span className="text-[9px] font-black text-green-600 uppercase tracking-widest">
                                      {language === 'mr' ? 'पाणी सुरू आहे!' : 'Actively Supplying!'}
                                    </span>
                                  </div>
                                )}
                              </div>
                            </Card>
                          </motion.div>
                        );
                      })}
                    </div>
                  </div>
                )}

              {activeTab === 'history' && (
                <div className="p-6 pt-12 space-y-10 max-w-4xl mx-auto">
                  <div className="flex justify-between items-center bg-white p-8 rounded-3xl border border-slate-100 shadow-soft">
                    <div>
                      <h3 className="text-sm font-black text-slate-400 uppercase tracking-[0.2em] mb-1">{dict.waterUsageHistory}</h3>
                      <p className="text-2xl font-black text-slate-800 font-display uppercase tracking-tight">
                        {historyLogs.length} {dict.sessions}
                      </p>
                    </div>
                    <div className="bg-blue-50 p-4 rounded-2xl">
                      <Clock className="w-8 h-8 text-blue-500" />
                    </div>
                  </div>

                  <div className="space-y-4">
                    {historyLogs.map((log, i) => (
                      <motion.div
                        key={log.id}
                        initial={{ opacity: 0, x: -20 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: i * 0.05 }}
                      >
                        <Card className="p-6 group hover:border-blue-200 transition-colors">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-5">
                              <div className="w-14 h-14 bg-slate-50 group-hover:bg-blue-50 rounded-2xl flex flex-col items-center justify-center transition-colors">
                                <span className="text-[10px] font-black text-slate-400 group-hover:text-blue-400 uppercase">
                                  {new Date(log.date).toLocaleDateString(language === 'mr' ? 'hi-IN' : 'en-US', { month: 'short' })}
                                </span>
                                <span className="text-lg font-black text-slate-800 group-hover:text-blue-600 leading-none">
                                  {new Date(log.date).getDate()}
                                </span>
                              </div>
                              <div>
                                <h4 className="text-base font-black text-slate-800 uppercase tracking-tight mb-1">{log.wardName}</h4>
                                <p className="text-[11px] font-bold text-slate-400 uppercase tracking-widest">
                                  {formatTime12h(new Date(log.startTime).toLocaleTimeString('en-US', {hour12: false, hour: '2-digit', minute: '2-digit'}))} - {formatTime12h(new Date(log.endTime).toLocaleTimeString('en-US', {hour12: false, hour: '2-digit', minute: '2-digit'}))}
                                </p>
                              </div>
                            </div>
                            <div className="hidden sm:flex flex-col items-end">
                              <span className="px-3 py-1 bg-green-50 text-green-600 rounded-full text-[10px] font-black uppercase tracking-widest mb-1">
                                {dict.resolved}
                              </span>
                              <p className="text-[10px] font-bold text-slate-300 uppercase tracking-widest">
                                {new Date(log.date).toLocaleDateString(undefined, { weekday: 'long' })}
                              </p>
                            </div>
                          </div>
                        </Card>
                      </motion.div>
                    ))}
                    {historyLogs.length === 0 && (
                      <div className="text-center py-20 bg-white rounded-3xl border-2 border-dashed border-slate-100 flex flex-col items-center">
                        <div className="w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center mb-4">
                          <Clock className="w-8 h-8 text-slate-200" />
                        </div>
                        <p className="text-slate-400 font-black uppercase tracking-widest text-[10px]">{dict.noHistory}</p>
                      </div>
                    )}
                  </div>
                </div>
            )}

            {activeTab === 'requests' && (
              <div className="p-6 pt-12 space-y-10 max-w-4xl mx-auto">
                <div className="space-y-2">
                  <h2 className="text-2xl font-black text-slate-800 tracking-tight font-display uppercase">{dict.requests}</h2>
                  <p className="text-slate-400 text-xs font-bold uppercase tracking-widest">{dict.submitConcerns}</p>
                </div>

                <Card className="p-8 border-blue-50 shadow-xl-soft">
                  <form onSubmit={handleSubmitRequest} className="space-y-6">
                    <Input 
                      label={dict.subject}
                      value={requestForm.subject}
                      onChange={e => setRequestForm({ ...requestForm, subject: e.target.value })}
                      placeholder={dict.enterSubject}
                      required
                    />
                    <div className="flex flex-col gap-2">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] px-2">
                        {dict.requestDetails}
                      </label>
                      <textarea 
                        className="w-full px-5 py-4 rounded-2xl bg-white border border-slate-100 text-sm focus:outline-none focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 transition-all placeholder:text-slate-300 font-medium h-32"
                        value={requestForm.message}
                        onChange={e => setRequestForm({ ...requestForm, message: e.target.value })}
                        placeholder={dict.enterDetails}
                        required
                      />
                    </div>
                    <Button type="submit" disabled={submitting} className="w-full py-4 uppercase tracking-widest text-xs">
                      <Send className="w-4 h-4" /> {dict.submitRequest}
                    </Button>
                  </form>
                </Card>

                <div className="space-y-6">
                  <h3 className="text-xs font-black text-slate-400 uppercase tracking-widest px-2">{dict.previousRequests} / {language === 'mr' ? 'गावच्या तक्रारी' : 'Community Concerns'}</h3>
                  <div className="space-y-4">
                    {userRequests.map(req => (
                      <Card key={req.id} className={cn(
                        "p-6 border-slate-50 space-y-4 shadow-soft hover:border-blue-100 transition-colors",
                        req.userId === profile?.id && "border-blue-100 bg-blue-50/10"
                      )}>
                        <div className="flex justify-between items-start">
                          <div className="flex-1">
                            <div className="flex items-center gap-2 mb-1">
                              <h4 className="font-black text-slate-800 text-sm uppercase tracking-tight">{req.subject}</h4>
                              {req.userId === profile?.id && (
                                <span className="bg-blue-100 text-blue-600 text-[8px] font-black px-1.5 py-0.5 rounded uppercase tracking-tighter">My</span>
                              )}
                            </div>
                            <div className="flex items-center gap-3">
                              <p className="text-[9px] text-slate-400 font-black uppercase tracking-widest">
                                {req.userName} • {wards.find(w => w.id === req.wardId)?.name}
                              </p>
                              <div className="w-1 h-1 bg-slate-200 rounded-full" />
                              <p className="text-[9px] text-slate-400 font-bold uppercase tracking-wider">
                                {new Date(req.timestamp).toLocaleDateString()}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-3">
                            <span className={cn(
                              "text-[9px] font-black px-2 py-1 rounded uppercase tracking-widest",
                              req.status === 'pending' ? "bg-orange-100 text-orange-600" : "bg-green-100 text-green-600"
                            )}>
                              {req.status === 'pending' ? dict.pending : dict.resolved}
                            </span>
                            {req.userId === profile?.id && (
                              <button 
                                type="button"
                                onClick={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  if (confirmDeleteId === req.id) {
                                    handleDeleteRequest(req.id);
                                  } else {
                                    setConfirmDeleteId(req.id);
                                    // Reset after 3 seconds if not clicked
                                    setTimeout(() => setConfirmDeleteId(prev => prev === req.id ? null : prev), 3000);
                                  }
                                }}
                                disabled={deletingId === req.id}
                                className={cn(
                                  "flex items-center gap-2 px-3 py-2 rounded-xl transition-all font-black text-[10px] uppercase tracking-widest",
                                  confirmDeleteId === req.id 
                                    ? "bg-red-500 text-white animate-pulse" 
                                    : "text-slate-400 hover:text-red-500 hover:bg-red-50"
                                )}
                                title={dict.delete}
                              >
                                {deletingId === req.id ? (
                                  <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
                                ) : confirmDeleteId === req.id ? (
                                  <>{dict.confirmDelete}</>
                                ) : (
                                  <Trash2 className="w-4 h-4" />
                                )}
                              </button>
                            )}
                          </div>
                        </div>
                        <p className="text-sm text-slate-600 leading-relaxed font-medium">{req.message}</p>
                        
                        {req.operatorReply && (
                          <div className="bg-blue-50/50 p-6 rounded-2xl border border-blue-100/50 space-y-3 animate-in fade-in slide-in-from-top-2 duration-500">
                            <div className="flex items-center gap-2">
                              <div className="w-1 h-3 bg-blue-600 rounded-full" />
                              <p className="text-[10px] font-black uppercase tracking-[0.2em] text-blue-400">{dict.operatorReply}</p>
                            </div>
                            <p className="text-sm font-bold text-blue-800 leading-relaxed">{req.operatorReply}</p>
                          </div>
                        )}
                      </Card>
                    ))}
                    {userRequests.length === 0 && (
                      <div className="text-center py-10 opacity-30 italic text-xs font-bold uppercase tracking-widest">
                        {dict.noRequestsFound}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'profile' && (
              <div className="p-6 pt-12 space-y-8 max-w-4xl mx-auto">
                <div className="text-center space-y-4">
                  <div className="w-24 h-24 bg-blue-100 rounded-full flex items-center justify-center mx-auto text-blue-600 shadow-inner">
                    <User className="w-12 h-12" />
                  </div>
                  <h2 className="text-2xl font-black text-slate-800 tracking-tight">{profile?.name}</h2>
                  <p className="text-slate-400 font-bold uppercase tracking-widest text-[10px]">{dict.villager}</p>
                </div>

                <div className="space-y-4">
                  <div className="flex justify-between items-end px-2">
                    <h3 className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em]">{dict.information}</h3>
                    {!isEditing && (
                      <button 
                        onClick={() => setIsEditing(true)}
                        className="text-[10px] font-black text-blue-600 uppercase tracking-widest hover:underline"
                      >
                        {dict.editProfile}
                      </button>
                    )}
                  </div>
                  <Card className="space-y-6">
                    <div className="flex justify-between items-center py-1">
                      <span className="text-sm font-bold text-slate-500">{dict.name}</span>
                      {isEditing ? (
                        <Input 
                          value={editFormData.name}
                          onChange={e => setEditFormData({ ...editFormData, name: e.target.value })}
                          placeholder={dict.enterName}
                          required
                          className="text-right font-black max-w-[200px]"
                        />
                      ) : (
                        <span className="text-sm font-black text-slate-800">{profile?.name}</span>
                      )}
                    </div>
                    <div className="border-t border-slate-50 pt-6 flex justify-between items-center">
                      <span className="text-sm font-bold text-slate-500">{dict.mobileNumber}</span>
                      {isEditing ? (
                        <Input 
                          value={editFormData.mobile}
                          onChange={e => setEditFormData({ ...editFormData, mobile: e.target.value.replace(/\D/g, '').slice(0, 10) })}
                          placeholder="9876543210"
                          required
                          className="text-right font-black max-w-[200px]"
                        />
                      ) : (
                        <span className="text-sm font-black text-slate-800 tracking-wider">{profile?.mobile}</span>
                      )}
                    </div>
                    <div className="border-t border-slate-50 pt-6 flex justify-between items-center">
                      <span className="text-sm font-bold text-slate-500">{dict.ward}</span>
                      {isEditing ? (
                        <Select
                          value={editFormData.wardId}
                          onChange={e => setEditFormData({ ...editFormData, wardId: e.target.value })}
                          className="min-w-[150px]"
                        >
                          {wards.map(w => (
                            <option key={w.id} value={w.id}>{w.name}</option>
                          ))}
                        </Select>
                      ) : (
                        <span className="text-sm font-black text-blue-600">{ward?.name}</span>
                      )}
                    </div>
                    <div className="border-t border-slate-50 pt-6 space-y-4">
                      <div className="flex justify-between items-center">
                        <div className="flex flex-col">
                          <span className="text-sm font-bold text-slate-500">{dict.notificationSound}</span>
                          <span className="text-[10px] text-slate-400 font-bold uppercase">{soundEnabled ? (language === 'mr' ? 'सुरू' : 'ON') : (language === 'mr' ? 'बंद' : 'OFF')}</span>
                        </div>
                        <button 
                          onClick={(e) => {
                            e.stopPropagation();
                            const newState = !soundEnabled;
                            setSoundEnabled(newState);
                            if (newState) {
                              playNotificationSound();
                            }
                          }}
                          className={cn(
                            "w-12 h-6 rounded-full p-1 transition-all duration-300",
                            soundEnabled ? "bg-blue-600" : "bg-slate-200"
                          )}
                        >
                          <div className={cn(
                            "w-4 h-4 bg-white rounded-full transition-all duration-300 transform",
                            soundEnabled ? "translate-x-6" : "translate-x-0"
                          )} />
                        </button>
                      </div>

                      {soundEnabled && (
                        <div className="space-y-3 pt-2">
                          <div className="grid grid-cols-2 gap-2">
                            {NOTIFICATION_SOUNDS.map((sound) => (
                              <button
                                key={sound.id}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedSoundId(sound.id);
                                  playNotificationSound(sound.url);
                                }}
                                className={cn(
                                  "py-2 px-3 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all flex items-center justify-between group",
                                  selectedSoundId === sound.id 
                                    ? "bg-blue-600 text-white shadow-lg shadow-blue-200" 
                                    : "bg-slate-50 text-slate-500 hover:bg-slate-100"
                                )}
                              >
                                {sound.name}
                                <Volume2 className={cn(
                                  "w-3 h-3 transition-transform group-hover:scale-110",
                                  selectedSoundId === sound.id ? "text-blue-200" : "text-slate-300"
                                )} />
                              </button>
                            ))}
                            {customSound && (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedSoundId('custom');
                                  playNotificationSound(customSound.data);
                                }}
                                className={cn(
                                  "py-2 px-3 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all flex items-center justify-between group overflow-hidden",
                                  selectedSoundId === 'custom' 
                                    ? "bg-blue-600 text-white shadow-lg shadow-blue-200" 
                                    : "bg-slate-50 text-slate-500 hover:bg-slate-100"
                                )}
                              >
                                <span className="truncate mr-1">{customSound.name}</span>
                                <Volume2 className={cn(
                                  "w-3 h-3 shrink-0 transition-transform group-hover:scale-110",
                                  selectedSoundId === 'custom' ? "text-blue-200" : "text-slate-300"
                                )} />
                              </button>
                            )}
                          </div>
                          <label className="flex items-center justify-center gap-2 py-3 px-4 bg-white border-2 border-dashed border-slate-200 rounded-2xl hover:border-blue-400 hover:bg-blue-50/30 transition-all cursor-pointer group">
                             <input type="file" accept="audio/*" className="hidden" onChange={handleCustomSoundUpload} />
                             <Music className="w-4 h-4 text-slate-400 group-hover:text-blue-500 transition-colors" />
                             <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest group-hover:text-blue-600 transition-colors">
                               {language === 'mr' ? 'स्वतःचा आवाज अपलोड करा' : 'Upload Custom Sound'}
                             </span>
                          </label>
                        </div>
                      )}

                      <div className="pt-4 border-t border-slate-50 space-y-4">
                        {!hideNotificationStatus && (
                          <div className="bg-slate-50 p-6 rounded-3xl border border-slate-100 space-y-4">
                            <div className="flex items-center justify-between">
                               <div>
                                 <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest leading-none mb-1">{language === 'mr' ? 'नोटिफिकेशन स्टेटस' : 'Notification Status'}</h4>
                                 <p className="text-[9px] text-slate-500 font-medium">{language === 'mr' ? 'सूचना मिळवण्यासाठी हे सर्व हिरवे असावेत' : 'All should be green for alerts'}</p>
                               </div>
                               <div className="flex gap-2">
                                 <button 
                                   onClick={async () => {
                                     if (confirm(language === 'mr' ? 'पहा: टोकन रिसेट केल्याने जुन्या सूचना बंद होऊ शकतात. रिसेट करायचे?' : 'Resetting token might fix issues but clears old sessions. Proceed?')) {
                                       // Clear local storage and tokens
                                       localStorage.removeItem('fcm_token');
                                       setNotifState(prev => ({ ...prev, tokenGenerated: false, error: 'Resetting...' }));
                                       await initNotifications();
                                     }
                                   }}
                                   className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors border border-transparent hover:border-red-100"
                                   title={language === 'mr' ? 'टोकन रिसेट करा' : 'Reset Token'}
                                 >
                                   <Trash2 className="w-3.5 h-3.5" />
                                 </button>
                                 <button onClick={initNotifications} className="p-2 text-blue-600 hover:bg-blue-100 rounded-lg transition-colors shadow-sm bg-white border border-blue-100" title={language === 'mr' ? 'रीफ्रेश करा' : 'Refresh'}>
                                   <RotateCw className="w-3.5 h-3.5" />
                                 </button>
                                 <button 
                                   onClick={() => {
                                     if (confirm(language === 'mr' ? 'चाचणीनंतर हा नोटिफिकेशन स्टेटस विभाग काढून टाकायचा का?' : 'Remove/delete this notification status section after testing?')) {
                                       setHideNotificationStatus(true);
                                       localStorage.setItem('hideNotificationStatus', 'true');
                                     }
                                   }}
                                   className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors border border-transparent hover:border-red-100"
                                   title={language === 'mr' ? 'काढून टाका' : 'Delete'}
                                 >
                                   <Trash2 className="w-3.5 h-3.5" />
                                 </button>
                               </div>
                            </div>
                          
                          <div className="grid grid-cols-2 gap-3">
                            <StatusBadge label={language === 'mr' ? 'सपोर्टेड' : 'Supported'} active={notifState.supported} />
                            <StatusBadge label={language === 'mr' ? 'परवानगी' : 'Permission'} active={notifState.permission === 'granted'} />
                            <StatusBadge label={language === 'mr' ? 'सर्व्हिस वर्कर' : 'Service Worker'} active={notifState.swRegistered} />
                            <StatusBadge label={language === 'mr' ? 'FCM टोकन' : 'FCM Token'} active={notifState.tokenGenerated} />
                          </div>

                          {!notifState.tokenGenerated && notifState.permission === 'granted' && (
                            <div className="p-3 bg-blue-50 border border-blue-100 rounded-xl">
                              <p className="text-[9px] text-blue-700 font-bold leading-relaxed">
                                {language === 'mr' 
                                  ? "टोकन तयार होत नसेल तर ब्राउझर सेटिंग्समध्ये जाऊन 'Notification Permission' पुन्हा चालू करा." 
                                  : "If token is missing, try disabling and re-enabling notifications in browser settings."}
                              </p>
                            </div>
                          )}
                          
                          {notifState.error && (
                            <div className="p-3 bg-red-50 border border-red-100 rounded-xl overflow-hidden">
                              <p className="text-[9px] text-red-500 font-black uppercase mb-1">Diagnostic Error:</p>
                              <p className="text-[8px] text-red-600 font-mono break-all line-clamp-3">{notifState.error}</p>
                            </div>
                          )}
                        </div>
                        )}

                        {!hideTestSystemButton && (
                          <div className="space-y-2">
                            <div className="flex items-center gap-2">
                              <Button
                                variant="outline"
                                onClick={() => setShowDebugger(true)}
                                className="flex-grow py-4 text-[10px] font-black uppercase tracking-widest flex items-center justify-center gap-2 border-2 border-slate-100 hover:border-blue-500 hover:bg-blue-50 transition-all"
                              >
                                <ShieldCheck className="w-5 h-5 text-blue-600" />
                                {language === 'mr' ? 'सिस्टम आणि नोटिफिकेशन चाचणी' : 'System & Notification Test'}
                              </Button>
                              <button 
                                onClick={() => {
                                  if (confirm(language === 'mr' ? 'चाचणीनंतर हे टेस्ट बटन काढून टाकायचे का?' : 'Remove/delete this test button after testing?')) {
                                    setHideTestSystemButton(true);
                                    localStorage.setItem('hideTestSystemButton', 'true');
                                  }
                                }}
                                className="p-3.5 border-2 border-slate-100 hover:border-red-500 hover:bg-red-50 text-slate-400 hover:text-red-500 rounded-2xl transition-all shrink-0"
                                title={language === 'mr' ? 'काढून टाका' : 'Delete'}
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                            <p className="text-[9px] text-slate-400 font-bold mt-2 text-center uppercase tracking-tighter italic">
                              {language === 'mr' 
                                ? '* अधिकृत लाँचपूर्वी सर्व सेटिंग्ज तपासा.' 
                                : '* Test all settings before official launch.'}
                            </p>
                          </div>
                        )}

                        {(hideNotificationStatus || hideTestSystemButton) && (
                          <div className="pt-2 flex justify-center">
                            <button
                              onClick={() => {
                                setHideNotificationStatus(false);
                                setHideTestSystemButton(false);
                                localStorage.removeItem('hideNotificationStatus');
                                localStorage.removeItem('hideTestSystemButton');
                              }}
                              className="text-[9px] text-slate-400 hover:text-blue-500 font-extrabold uppercase tracking-widest underline transition-colors"
                            >
                              {language === 'mr' ? '[ चाचणी टूल्स परत दाखवा ]' : '[ Restore Testing Tools ]'}
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </Card>
                </div>

                {isEditing && (
                  <div className="flex gap-4">
                     <Button 
                      variant="outline" 
                      onClick={() => setIsEditing(false)}
                      className="flex-1 py-4 uppercase tracking-widest text-xs"
                    >
                      {dict.cancel}
                    </Button>
                    <Button 
                      onClick={handleUpdateProfile}
                      className="flex-1 py-4 uppercase tracking-widest text-xs bg-green-600 hover:bg-green-700"
                    >
                      <CheckCircle2 className="w-4 h-4" /> {dict.saveProfile}
                    </Button>
                  </div>
                )}


              </div>
            )}

            {activeTab === 'ai_helper' && (
              <div className="p-4 md:p-8 space-y-6 max-w-4xl mx-auto w-full flex flex-col h-[calc(100vh-140px)] min-h-[500px]">
                {/* Assistant Welcome Header */}
                <div className="bg-gradient-to-r from-blue-950 via-slate-900 to-slate-950 rounded-3xl p-6 text-white shadow-xl flex flex-col md:flex-row justify-between items-start md:items-center gap-4 relative overflow-hidden shrink-0">
                  <div className="absolute top-0 right-0 w-32 h-32 bg-amber-400/10 rounded-full blur-2xl pointer-events-none"></div>
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-400/20 flex items-center justify-center text-amber-400 shrink-0 shadow-lg animate-pulse">
                      <Sparkles className="w-6 h-6 fill-amber-400/20" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-lg font-black tracking-tight font-display">{language === 'mr' ? 'जलमित्र AI मार्गदर्शक' : 'Jalmitra AI Companion'}</h3>
                        <span className="flex h-2 w-2 relative">
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                          <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                        </span>
                      </div>
                      <p className="text-xs text-slate-300">
                        {language === 'mr' 
                          ? 'तुमच्या वॉर्डचे पाणी वेळापत्रक, तक्रार प्रगती व पाणी बचतीचे मार्ग' 
                          : 'Your ward water schedule, complaint progress and conservation advice'}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      if (confirm(language === 'mr' ? 'संभाषण इतिहास पुसून टाकायचा?' : 'Clear all chat history?')) {
                        setChatMessages([
                          {
                            id: 'welcome',
                            role: 'model',
                            text: language === 'mr' 
                              ? "संभाषण पुसले गेले आहे. मी तुम्हाला कशी मदत करू शकतो?" 
                              : "Chat history cleared. How else can I assist you today?",
                            timestamp: new Date()
                          }
                        ]);
                      }
                    }}
                    className="px-3 py-1.5 rounded-xl bg-white/5 border border-white/10 hover:bg-white/15 text-xs font-bold text-slate-300 transition-colors uppercase tracking-widest shrink-0 self-end md:self-auto cursor-pointer"
                  >
                    {language === 'mr' ? 'चॅट साफ करा' : 'Clear Chat'}
                  </button>
                </div>

                {/* Predefined suggestion prompts chips */}
                <div className="space-y-2 mt-4 shrink-0">
                  <p className="text-[9px] font-black uppercase text-slate-400 tracking-wider px-1">
                    {language === 'mr' ? 'त्वरित विचारण्यासाठी खालील प्रश्नांवर टॅप करा:' : 'Tap a quick topic to ask immediately:'}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {[
                      {
                        label_mr: 'माझ्या वॉर्डचे वेळापत्रक दाखवा 📅',
                        label_en: "Show my ward's schedule 📅",
                        query_mr: 'माझ्या वॉर्डचे पाणी कधी सुटेल आणि पुढील वेळापत्रक दाखवा.',
                        query_en: 'When will water be supplied in my ward? Show the upcoming schedule.'
                      },
                      {
                        label_mr: 'तक्रारींचे स्टेटस काय आहे? ⚙️',
                        label_en: "What is my complaint status? ⚙️",
                        query_mr: 'माझ्या तक्रारी/निवेदनांची सध्याची स्थिती काय आहे सांगू शकाल का?',
                        query_en: 'Can you look up the status and reply of all my submitted complaints?'
                      },
                      {
                        label_mr: 'पाणी बचतीचे सोपे मार्ग 💧',
                        label_en: 'Water saving tips 💧',
                        query_mr: 'उन्हाळ्यात पाणी टंचाई टाळण्यासाठी आणि बँक रिकामी होऊ नये म्हणून पाणी बचतीचे सोपे मार्ग सांगा.',
                        query_en: 'Suggest simple local ways to conserve water during summers to avoid shortage.'
                      },
                      {
                        label_mr: 'ऑपरेटर संपर्क माहिती 📞',
                        label_en: 'Operator contact info 📞',
                        query_mr: 'सर्व वॉर्ड आणि त्यांच्या समन्वयक अधिकार्‍यांचे किंवा जलमित्रांचे मोबाईल नंबर्स द्या.',
                        query_en: 'Please share contact names and mobile numbers of ward coordinators/operators.'
                      }
                    ].map((chip, idx) => (
                      <button
                        key={idx}
                        disabled={chatLoading}
                        onClick={() => handleSendAiMessage(language === 'mr' ? chip.query_mr : chip.query_en)}
                        className="px-3 py-2 text-xs font-bold rounded-2xl bg-white border border-slate-200 text-slate-700 hover:border-blue-500 hover:text-blue-600 shadow-sm transition-all text-left disabled:opacity-50 cursor-pointer"
                      >
                        {language === 'mr' ? chip.label_mr : chip.label_en}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Chat Feed messages block */}
                <div className="flex-1 bg-white border border-slate-200 rounded-3xl p-4 overflow-y-auto space-y-4 flex flex-col justify-start shadow-inner min-h-[250px]">
                  {chatMessages.map((msg) => (
                    <div
                      key={msg.id}
                      className={cn(
                        "flex gap-3 max-w-[85%] rounded-2xl p-4 text-sm leading-relaxed",
                        msg.role === 'user'
                          ? "bg-blue-600 text-white self-end rounded-tr-none shadow-md shadow-blue-600/10"
                          : "bg-slate-50 border border-slate-100 text-slate-800 self-start rounded-tl-none shadow-sm"
                      )}
                    >
                      {msg.role === 'model' && (
                        <div className="w-6 h-6 rounded-lg bg-blue-100 text-blue-600 flex items-center justify-center shrink-0 mt-0.5">
                          <Bot className="w-3.5 h-3.5" />
                        </div>
                      )}
                      <div className="space-y-1 w-full">
                        <div className="whitespace-pre-wrap font-medium">{msg.text}</div>
                        <div className={cn(
                          "text-[9px] mt-1.5 font-bold uppercase tracking-wider block text-right",
                          msg.role === 'user' ? "text-blue-200" : "text-slate-400"
                        )}>
                          {msg.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </div>
                      </div>
                    </div>
                  ))}

                  {chatLoading && (
                    <div className="flex gap-3 bg-slate-50 border border-slate-100 text-slate-800 self-start rounded-2xl rounded-tl-none p-4 max-w-[80%] shadow-sm animate-pulse items-center">
                      <div className="w-6 h-6 rounded-lg bg-blue-100 text-blue-600 flex items-center justify-center shrink-0">
                        <Sparkles className="w-3.5 h-3.5 animate-spin" />
                      </div>
                      <span className="text-xs font-bold text-slate-500 uppercase tracking-widest animate-pulse">
                        {language === 'mr' ? 'जलमित्र विचार करत आहे...' : 'Jalmitra is processing...'}
                      </span>
                    </div>
                  )}
                </div>

                {/* Message Input box */}
                <div className="shrink-0">
                  <div className="flex gap-2 bg-white p-2 border border-slate-200 rounded-3xl items-center shadow-lg focus-within:ring-2 focus-within:ring-blue-500/20 focus-within:border-blue-500 transition-all">
                    <input
                      type="text"
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          handleSendAiMessage();
                        }
                      }}
                      placeholder={
                        language === 'mr'
                          ? 'जल मित्राला कोणताही प्रश्न विचारा (उदा. पाणी सुटण्याची वेळ)...'
                          : 'Ask Jalmitra any question (e.g., scheduled time)...'
                      }
                      className="flex-1 px-4 py-3 bg-transparent outline-none text-sm text-slate-800 placeholder-slate-400 font-medium"
                    />
                    <Button
                      onClick={() => handleSendAiMessage()}
                      disabled={chatLoading || !chatInput.trim()}
                      className="rounded-2xl p-3 bg-blue-600 hover:bg-blue-700 text-white shadow-md shadow-blue-600/10 shrink-0"
                    >
                      <Send className="w-4 h-4" />
                    </Button>
                  </div>
                  <p className="text-[10px] text-slate-400 mt-2 text-center font-bold uppercase tracking-tight">
                    ⚡ {language === 'mr' 
                        ? 'माहिती स्वयंचलित सुरक्षित डेटावर आधारित आहे • थेट ऑपरेटर सहाय्य'
                        : 'Answers based on secured system context • Operator assistance backup'}
                  </p>
                </div>
              </div>
            )}
          </motion.div>
        </AnimatePresence>

        <footer className="py-12 mt-auto border-t border-slate-100 px-8 grid grid-cols-3 items-center opacity-70">
          <div className="flex justify-start">
            <Logo className="w-16 h-16 ring-4 ring-slate-50/50" src={LOGO_SCHOOL} />
          </div>
          <div className="text-center col-span-1 min-w-max">
            <p className="text-[9px] font-black uppercase tracking-[0.2em] text-slate-400 leading-none mb-1">Developed and Managed by</p>
            <p className="text-[11px] font-black uppercase tracking-tight text-slate-800">Z P School Donduda</p>
          </div>
          <div className="hidden md:block"></div>
        </footer>
        {/* Unread & History Notification Inbox Center Modal */}
        <AnimatePresence>
          {showNotifInbox && (
            <div className="fixed inset-0 z-50 overflow-y-auto" id="notification-inbox-overlay">
              {/* Backdrop */}
              <motion.div 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setShowNotifInbox(false)}
                className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm"
              />
              
              {/* Modal Container */}
              <div className="flex min-h-full items-center justify-center p-4">
                <motion.div 
                  initial={{ opacity: 0, scale: 0.95, y: 10 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95, y: 10 }}
                  className="relative w-full max-w-2xl overflow-hidden rounded-3xl bg-white p-6 shadow-2xl border border-slate-100 flex flex-col gap-6"
                >
                  {/* Title and stats bar */}
                  <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                    <div className="flex items-center gap-3">
                      <div className="bg-orange-500 text-white p-2.5 rounded-2xl shadow-md shadow-orange-150">
                        <Bell className="w-5 h-5" />
                      </div>
                      <div>
                        <h3 className="text-sm font-black text-slate-800 uppercase tracking-widest">
                          {language === 'mr' ? 'सूचना केंद्र' : 'Notification Center'}
                        </h3>
                        {unreadNotifsCount > 0 && (
                          <span className="text-[10px] font-bold text-orange-600 bg-orange-50 px-2.5 py-0.5 rounded-full uppercase tracking-tighter">
                            {language === 'mr' ? `${unreadNotifsCount} नवीन संदेश` : `${unreadNotifsCount} Unread Alerts`}
                          </span>
                        )}
                      </div>
                    </div>
                    <button 
                      onClick={() => setShowNotifInbox(false)}
                      className="p-1 px-3 border border-slate-100 rounded-xl font-bold uppercase tracking-widest text-[10px] text-slate-400 hover:text-slate-800 transition-all hover:bg-slate-50 cursor-pointer"
                    >
                      {language === 'mr' ? 'बंद करा' : 'Close'}
                    </button>
                  </div>

                  {/* Topic Subscription Settings (Ward Selectors) */}
                  <div className="p-4 bg-orange-50/20 border border-orange-100/40 rounded-2xl">
                    <div className="flex items-center gap-1.5 text-[10px] font-black text-orange-500 uppercase tracking-[0.15em] mb-2.5">
                      <Network className="w-4 h-4" />
                      <span>{language === 'mr' ? 'वॉर्ड सूचना विषय सदस्यता (Topic Subscriptions):' : 'Topic / Secondary Ward Subscriptions:'}</span>
                    </div>
                    <p className="text-[9px] text-slate-500 font-semibold mb-3 leading-tight uppercase">
                      {language === 'mr' 
                        ? 'इतर वॉर्ड निवडल्यास तुम्हाला त्या वॉर्डच्या पाण्याच्या सूचना पण मिळतील.' 
                        : 'Toggle topics below to receive automated alerts for neighboring wards too.'}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {wards.map(w => {
                        const isPrimary = w.id === profile?.wardId;
                        const isSubscribed = subscribedWards.includes(w.id);
                        return (
                          <button
                            key={w.id}
                            disabled={isPrimary}
                            onClick={() => handleToggleWardSubscription(w.id)}
                            className={cn(
                              "px-3 py-2 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all border flex items-center gap-1.5 cursor-pointer",
                              isPrimary
                                ? "bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed"
                                : isSubscribed
                                ? "bg-orange-500 border-orange-600 text-white shadow-md shadow-orange-150 font-black"
                                : "bg-white border-slate-200 text-slate-600 hover:border-orange-200 hover:text-orange-500 font-semibold"
                            )}
                          >
                            <span>{w.name}</span>
                            {isPrimary ? (
                              <span className="text-[8px] bg-slate-200/50 text-slate-500 px-1.5 py-0.5 rounded uppercase font-black text-[7px]">
                                {language === 'mr' ? 'मुख्य' : 'Primary'}
                              </span>
                            ) : isSubscribed ? (
                              <span className="w-1.5 h-1.5 bg-white rounded-full animate-pulse" />
                            ) : null}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Filter / Search options */}
                  <div className="flex items-center justify-between col-span-1 py-1 px-1 gap-2">
                    <div className="flex bg-slate-100 p-1 rounded-xl border border-slate-200">
                      {(['all', 'unread'] as const).map((mode) => (
                        <button
                          key={mode}
                          onClick={() => setInboxFilter(mode)}
                          className={cn(
                            "px-3 py-1.5 rounded-lg text-[9px] font-black uppercase tracking-widest transition-all cursor-pointer",
                            inboxFilter === mode
                              ? "bg-slate-900 text-white shadow-sm"
                              : "text-slate-400 hover:text-slate-600"
                          )}
                        >
                          {mode === 'all' 
                            ? (language === 'mr' ? 'सर्व संदेश' : 'All Alerts') 
                            : (language === 'mr' ? `वाचायचे बाकी (${unreadNotifsCount})` : `Unread (${unreadNotifsCount})`)}
                        </button>
                      ))}
                    </div>

                    <button 
                      onClick={handleMarkAllNotificationsAsRead}
                      className="p-1 px-2.5 text-[8px] font-black uppercase tracking-widest text-slate-500 hover:text-slate-800 bg-slate-50 hover:bg-slate-100 rounded-lg border border-slate-200 cursor-pointer transition-colors"
                    >
                      {language === 'mr' ? 'सर्व वाचलेले करा' : 'Mark All Read'}
                    </button>
                  </div>

                  {/* List of custom alerts */}
                  <div className="max-h-[350px] overflow-y-auto space-y-3 pr-1 md:max-h-[400px]">
                    {allNotifsList
                      .filter(n => {
                        const applies = n.targetUserId === profile?.id || (!n.targetUserId && (!n.wardId || n.wardId === profile?.wardId || subscribedWards.includes(n.wardId)));
                        const isRead = readNotifIds.includes(n.id);
                        if (!applies) return false;
                        if (inboxFilter === 'unread' && isRead) return false;
                        return true;
                      })
                      .map((notif, idx) => {
                        const isRead = readNotifIds.includes(notif.id);
                        const isTargetedUser = notif.targetUserId === profile?.id;
                        return (
                          <motion.div
                            key={notif.id}
                            initial={{ opacity: 0, y: 5 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: idx * 0.04 }}
                            className={cn(
                              "p-4 rounded-2xl border transition-all flex justify-between gap-4 cursor-pointer relative overflow-hidden group shadow-sm hover:shadow",
                              isRead 
                                ? "bg-white border-slate-100 hover:bg-slate-50/55" 
                                : "bg-orange-50/40 border-orange-100 hover:bg-orange-50/60 ring-1 ring-orange-100/30"
                            )}
                            onClick={() => {
                              if (!isRead) handleToggleReadNotif(notif.id);
                              setSelectedNotifId(notif.id);
                            }}
                          >
                            {/* Read dot flag */}
                            {!isRead && (
                              <div className="absolute top-0 bottom-0 left-0 w-1.5 bg-orange-500 animate-pulse" />
                            )}
                            
                            <div className="flex gap-3">
                              <div className={cn(
                                "p-2.5 rounded-xl h-fit shadow-inner",
                                isRead ? "bg-slate-100 text-slate-400" : "bg-orange-100 text-orange-600 animate-swing"
                              )}>
                                <Bell className="w-4 h-4" />
                              </div>
                              <div className="flex-1">
                                <div className="flex items-center gap-2 mb-1">
                                  <p className={cn(
                                    "text-[9px] font-black uppercase tracking-wider",
                                    isRead ? "text-slate-400" : "text-orange-900"
                                  )}>
                                    {isTargetedUser 
                                      ? (language === 'mr' ? 'वैयक्तिक संदेश' : 'Direct Alert')
                                      : (language === 'mr' ? 'जलमित्र अपडेट' : 'Water Alert Update')}
                                  </p>
                                  {notif.priority === 'high' && (
                                    <span className="text-[7px] font-black bg-red-100 text-red-600 px-1 rounded-md uppercase">
                                      High
                                    </span>
                                  )}
                                </div>
                                <p className={cn(
                                  "text-sm mb-1 leading-relaxed",
                                  isRead ? "text-slate-500 font-medium" : "text-slate-900 font-bold"
                                )}>
                                  {notif.message}
                                </p>
                                <p className="text-[9px] font-bold text-slate-400 mt-2 flex items-center gap-2">
                                  <span>{new Date(notif.timestamp).toLocaleString(language === 'mr' ? 'mr-IN' : 'en-US', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
                                  {notif.wardId && (
                                    <span className="bg-slate-150 px-1.5 py-0.5 rounded text-[8px] font-black uppercase tracking-wider">
                                      {wards.find(w => w.id === notif.wardId)?.name || 'Ward'}
                                    </span>
                                  )}
                                </p>
                              </div>
                            </div>
                            
                            <div className="flex flex-col justify-between items-end gap-1.5 shrink-0">
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleToggleReadNotif(notif.id);
                                }}
                                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-600 transition-all font-black text-[9px] uppercase tracking-tighter"
                                title={isRead ? "Mark as unread" : "Mark as read"}
                              >
                                {isRead ? (
                                  <span className="text-slate-400 font-black">{language === 'mr' ? 'न वाचलेले' : 'Mark Unread'}</span>
                                ) : (
                                  <span className="text-blue-600 font-black">{language === 'mr' ? 'वाचले' : 'Mark Read'}</span>
                                )}
                              </button>
                            </div>
                          </motion.div>
                        );
                      })}
                    
                    {allNotifsList.filter(n => {
                      const applies = n.targetUserId === profile?.id || (!n.targetUserId && (!n.wardId || n.wardId === profile?.wardId || subscribedWards.includes(n.wardId)));
                      const isRead = readNotifIds.includes(n.id);
                      if (!applies) return false;
                      if (inboxFilter === 'unread' && isRead) return false;
                      return true;
                    }).length === 0 && (
                      <div className="flex flex-col items-center justify-center py-16 opacity-30">
                        <Bell className="w-12 h-12 mb-3 text-slate-300 animate-bounce" />
                        <p className="text-xs font-black uppercase tracking-widest text-slate-500">
                          {language === 'mr' ? 'कोणतीही सूचना नाही' : 'No alerts in inbox'}
                        </p>
                      </div>
                    )}
                  </div>
                </motion.div>
              </div>
            </div>
          )}
        </AnimatePresence>
        
        {/* Detail View modal */}
        <AnimatePresence>
          {selectedNotifId && (
            <div className="fixed inset-0 z-[100] overflow-y-auto" id="notification-detail-overlay">
              <motion.div 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setSelectedNotifId(null)}
                className="fixed inset-0 bg-slate-950/50 backdrop-blur-sm"
              />
              <div className="flex min-h-full items-center justify-center p-4">
                {(() => {
                  const item = allNotifsList.find(n => n.id === selectedNotifId);
                  if (!item) return null;
                  return (
                    <motion.div 
                      initial={{ opacity: 0, scale: 0.95 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.95 }}
                      className="relative w-full max-w-md overflow-hidden rounded-3xl bg-white p-6 shadow-2xl border border-slate-100 flex flex-col gap-4"
                    >
                      <div className="flex items-center gap-3 border-b border-slate-150 pb-3">
                        <div className="bg-orange-500 text-white p-2.5 rounded-xl">
                          <Bell className="w-5 h-5" />
                        </div>
                        <div>
                          <h4 className="text-xs font-black text-slate-400 uppercase tracking-widest mb-0.5">
                            {language === 'mr' ? 'जलमित्र सूचना तपशील' : 'Notification Detail'}
                          </h4>
                          <span className="text-[9px] font-black text-slate-400 capitalize tracking-wider flex items-center gap-1">
                            <Clock className="w-3 h-3 text-slate-400" />
                            {new Date(item.timestamp).toLocaleString(language === 'mr' ? 'mr-IN' : 'en-US')}
                          </span>
                        </div>
                      </div>
                      <p className="text-sm text-slate-800 leading-relaxed font-semibold bg-slate-50 p-4 rounded-2xl border border-slate-100">
                        {item.message}
                      </p>
                      
                      <div className="flex gap-2.5 mt-2">
                        <button
                          onClick={() => {
                            navigator.clipboard.writeText(item.message);
                            setSuccessMsg(language === 'mr' ? 'कॉपी केले!' : 'Copied message!');
                            setTimeout(() => setSuccessMsg(null), 3000);
                          }}
                          className="flex-1 py-3 px-4 rounded-xl border border-slate-150 text-slate-600 font-bold uppercase tracking-widest text-[9.58px] hover:bg-slate-50 transition-colors flex items-center justify-center gap-2 cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          <span>{language === 'mr' ? 'कॉपी करा' : 'Copy Alert'}</span>
                        </button>
                        <button
                          onClick={() => setSelectedNotifId(null)}
                          className="flex-1 py-3 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold uppercase tracking-widest text-[9.58px] flex items-center justify-center transition-colors cursor-pointer"
                        >
                          {language === 'mr' ? 'ठीक आहे' : 'Okay'}
                        </button>
                      </div>
                    </motion.div>
                  );
                })()}
              </div>
            </div>
          )}
        </AnimatePresence>

        {/* Real-time Pop-up Device-level Notification Alert */}
        <AnimatePresence>
          {activePopupNotif && (
            <div className="fixed inset-0 z-[110] overflow-y-auto" id="realtime-notification-popup">
              <motion.div 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 bg-slate-950/60 backdrop-blur-md"
                onClick={() => setActivePopupNotif(null)}
              />
              <div className="flex min-h-full items-center justify-center p-4">
                <motion.div 
                  initial={{ opacity: 0, scale: 0.9, y: 50 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.9, y: 50 }}
                  transition={{ type: "spring", duration: 0.5 }}
                  className="relative w-full max-w-md overflow-hidden rounded-3xl bg-white p-6 shadow-2xl border-2 border-blue-500 flex flex-col gap-4"
                >
                  <div className="absolute -top-10 -right-10 w-24 h-24 bg-blue-500/10 rounded-full blur-xl pointer-events-none" />
                  
                  <div className="flex items-center gap-3 border-b border-blue-100 pb-4">
                    <div className="bg-gradient-to-tr from-blue-600 to-sky-500 text-white p-3 rounded-2xl shadow-md animate-bounce">
                      <Droplets className="w-6 h-6 animate-pulse" />
                    </div>
                    <div>
                      <span className="bg-blue-100 text-blue-700 text-[10px] font-black uppercase tracking-widest px-2.5 py-1 rounded-full">
                        {language === 'mr' ? 'नवीन पाणी संदेश' : 'NEW WATER ALERT'}
                      </span>
                      <h4 className="text-xs font-black text-slate-400 uppercase tracking-widest mt-1">
                        {language === 'mr' ? 'जलमित्र तात्काळ सूचना' : 'Jalmitra Live Update'}
                      </h4>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <div className="bg-blue-50/50 border border-blue-100/50 p-4 rounded-2xl text-slate-800 leading-relaxed font-bold text-base shadow-sm">
                      {activePopupNotif.message}
                    </div>
                    <span className="text-[10px] font-semibold text-slate-400 block text-right">
                      {new Date(activePopupNotif.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} • {new Date(activePopupNotif.timestamp).toLocaleDateString()}
                    </span>
                  </div>

                  <div className="flex gap-2.5 mt-2">
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(activePopupNotif.message);
                        setSuccessMsg(language === 'mr' ? 'कॉपी केले!' : 'Copied message!');
                        setTimeout(() => setSuccessMsg(null), 3000);
                      }}
                      className="flex-1 py-3.5 px-4 rounded-xl border border-slate-200 text-slate-600 font-bold uppercase tracking-widest text-[10px] hover:bg-slate-50 transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-95"
                    >
                      <Copy className="w-4 h-4" />
                      <span>{language === 'mr' ? 'कॉपी करा' : 'Copy'}</span>
                    </button>
                    <button
                      onClick={() => setActivePopupNotif(null)}
                      className="flex-1 py-3.5 px-4 rounded-xl bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 text-white font-black uppercase tracking-widest text-[11px] flex items-center justify-center shadow-lg shadow-blue-500/20 transition-all cursor-pointer active:scale-95"
                    >
                      {language === 'mr' ? 'समजले / ठीक आहे' : 'Got it / Okay'}
                    </button>
                  </div>
                </motion.div>
              </div>
            </div>
          )}
        </AnimatePresence>

      </div>
    </main>
  </div>
);
};

const NavBtn = ({ active, onClick, icon, label }: { active: boolean, onClick: () => void, icon: React.ReactNode, label: string }) => (
  <button 
    onClick={onClick}
    className={cn(
      "w-full flex items-center gap-4 px-4 py-3.5 rounded-xl transition-all duration-300 font-bold text-xs uppercase tracking-wider",
      active 
        ? "bg-blue-600 text-white shadow-xl shadow-blue-600/20" 
        : "text-slate-400 hover:text-white hover:bg-white/5 active:scale-98"
    )}
  >
    <span className={cn("transition-transform duration-300", active ? "scale-110" : "opacity-80 group-hover:scale-110")}>{icon}</span>
    <span className="tracking-tight">{label}</span>
  </button>
);

const StatusBadge = ({ label, active }: { label: string, active: boolean }) => (
  <div className={cn(
    "flex items-center justify-between px-3 py-2 rounded-xl border text-[9px] font-black uppercase tracking-tighter",
    active ? "bg-green-50 border-green-200 text-green-700" : "bg-red-50 border-red-200 text-red-700"
  )}>
    <span>{label}</span>
    <div className={cn("w-1.5 h-1.5 rounded-full", active ? "bg-green-500 animate-pulse" : "bg-red-500")} />
  </div>
);
