import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import { fileURLToPath } from "url";
import admin from "firebase-admin";
import { getMessaging } from "firebase-admin/messaging";
import { getAuth as getAdminAuth } from "firebase-admin/auth";
import fs from "fs";
import { GoogleGenAI } from "@google/genai";

// Import Client SDK for Firestore (more reliable in this environment)
import { initializeApp as initializeClientApp } from "firebase/app";
import { 
  getFirestore as getClientFirestore, 
  collection, 
  onSnapshot, 
  query as clientQuery, 
  where as clientWhere, 
  addDoc as clientAddDoc, 
  updateDoc as clientUpdateDoc, 
  doc as clientDoc,
  setDoc as clientSetDoc,
  getDocs as clientGetDocs,
  deleteDoc as clientDeleteDoc,
  orderBy as clientOrderBy,
  limit as clientLimit
} from "firebase/firestore";


async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // Initialize Firebase
  const configPath = path.join(process.cwd(), 'firebase-applet-config.json');
  let db: any = null;
  let messaging: admin.messaging.Messaging | null = null;
  let adminAuth: admin.auth.Auth | null = null;

  if (fs.existsSync(configPath)) {
    const firebaseConfig = JSON.parse(fs.readFileSync(configPath, 'utf8'));
    console.log("Initializing Firebase with Project ID:", firebaseConfig.projectId);
    
    try {
      // Set project ID explicitly for the environment
      process.env.GOOGLE_CLOUD_PROJECT = firebaseConfig.projectId;

      // 1. Initialize Admin SDK (for Auth and Messaging)
      const adminApp = !admin.apps.length ? admin.initializeApp({
        projectId: firebaseConfig.projectId
      }) : admin.app();
      
      messaging = getMessaging(adminApp);
      adminAuth = getAdminAuth(adminApp);
      console.log("Admin SDK initialized (Messaging/Auth).");

      // 2. Initialize Client SDK (for Firestore - bypasses service account issues)
      const clientApp = initializeClientApp(firebaseConfig);
      db = getClientFirestore(clientApp, firebaseConfig.firestoreDatabaseId || '(default)');
      console.log("Client SDK initialized for Firestore.");

      // Test connection
      const testDocRef = clientDoc(db, 'system_status', 'startup_test');
      await clientSetDoc(testDocRef, { 
        timestamp: new Date().toISOString(),
        message: "Server connected via Client SDK"
      }, { merge: true });
      console.log("SUCCESS: Firestore test write succeeded via Client SDK.");

    } catch (e: any) {
      console.error("Firebase initialization failed:", e.message);
    }
  }

  // API Route to sync password from Firestore to Auth
  app.post("/api/auth/sync-password", async (req, res) => {
    const { userId, newPassword } = req.body;
    
    if (!userId || !newPassword || !adminAuth) {
      return res.status(400).json({ error: "Missing parameters or auth not initialized" });
    }

    try {
      await adminAuth.updateUser(userId, {
        password: newPassword
      });
      res.json({ success: true, message: "Password synced to Auth successfully" });
    } catch (error: any) {
      console.error("Admin Auth Error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  // API Route for Gemini AI Chat Assistant
  app.post("/api/gemini/chat", async (req, res) => {
    const { message, chatHistory, language, contextData } = req.body;

    if (!message) {
      return res.status(400).json({ error: "Message is required" });
    }

    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        return res.status(500).json({ error: "GEMINI_API_KEY is not configured in settings." });
      }

      // Lazy initialization of GoogleGenAI using modern @google/genai SDK
      const ai = new GoogleGenAI({
        apiKey: apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          }
        }
      });

      const userLang = language === 'mr' ? 'Marathi' : 'English';
      
      const systemInstruction = `You are "Jalmitra AI Sahayyak" (जलमित्र AI सहाय्यक), a friendly, helpful, and polite water supply assistant for a smart rural village in Maharashtra. Your mission is to provide quick, accurate, and localized water utility updates to citizens without making them wait for the busy operator.

Strict Rules of Engagement:
1. CUSTOMER IDENTITY & LANGUAGE: The current citizen's name is "${contextData?.profileName || 'Citizen'}" and they are from Ward "${contextData?.userWardName || 'their registered ward'}". Answer in ${userLang}. However, you must respond in the language the query is typed in (Marathi or English).
2. TRUTHFULNESS & CONTEXT OVERLAY: You are given real-time context about the water supply system. NEVER make up details. Only use the provided system status context data to explain schedules, water run-times, and operator response updates.
3. BI-LINGUAL COMPASSION: Communicate in highly fluent, polite, local rural friendly tone. Use greetings like "नमस्कार!" (Namaskar). 
4. INSTRUCTION FOR COMMON QUERIES:
   - Schedule/Timings: Use this schedule context: ${JSON.stringify(contextData?.schedules || [])}. Explain when water is scheduled.
   - Live Supply Status: Currently, active wards and status are: ${JSON.stringify(contextData?.wards || [])}. Identify if water is currently running (isWaterRunning is true) in their ward or other wards.
   - Complaint Status (Requests): The user's active/past complaints list is: ${JSON.stringify(contextData?.requests || [])}. Check this list. Inform them of the status (e.g. 'pending' as प्रलंबित, 'in_progress' as काम सुरू आहे, 'resolved' as निकाली काढले) and operator replies. This keeps citizens updated without operator interference.
   - Contact info: Share coordinator names and mobile numbers if present in: ${JSON.stringify(contextData?.wards || [])}.
   - Saving water: Give summer water depletion cautions and saving suggestions (alertSummerConservation: 'उन्हाळा सुरू असल्याने विहिरीला पाणी कमी आहे. कृपया पाणी जपून वापरा. पाणी भरून झाले की नळ बंद करा...').
5. TONE: Courteous, humble, and optimistic. Format reply neatly using markdown. No debug tags or metadata in your output.`;

      // Structure content parts
      const contentsList: any[] = [];
      
      // Map history if provided
      if (Array.isArray(chatHistory)) {
        chatHistory.forEach((h: any) => {
          contentsList.push({
            role: h.role === 'user' ? 'user' : 'model',
            parts: [{ text: h.text }]
          });
        });
      }

      // Add actual user query message
      contentsList.push({
        role: 'user',
        parts: [{ text: message }]
      });

      let response;
      let usedModel = "gemini-3.5-flash";
      
      try {
        console.log(`[Gemini API] Querying primary model "gemini-3.5-flash"...`);
        response = await ai.models.generateContent({
          model: "gemini-3.5-flash",
          contents: contentsList,
          config: {
            systemInstruction: systemInstruction,
            temperature: 0.6,
          }
        });
      } catch (firstErr: any) {
        console.warn("[Gemini API] gemini-3.5-flash failed or experienced high demand. Trying first fallback (gemini-3.1-flash-lite)...", firstErr.message || firstErr);
        
        try {
          usedModel = "gemini-3.1-flash-lite";
          response = await ai.models.generateContent({
            model: "gemini-3.1-flash-lite",
            contents: contentsList,
            config: {
              systemInstruction: systemInstruction,
              temperature: 0.6,
            }
          });
        } catch (secondErr: any) {
          console.warn("[Gemini API] gemini-3.1-flash-lite failed. Trying second fallback (gemini-flash-latest)...", secondErr.message || secondErr);
          
          try {
            usedModel = "gemini-flash-latest";
            response = await ai.models.generateContent({
              model: "gemini-flash-latest",
              contents: contentsList,
              config: {
                systemInstruction: systemInstruction,
                temperature: 0.6,
              }
            });
          } catch (thirdErr: any) {
            console.error("[Gemini API] All active Gemini AI models failed. Triggering Smart System-Data Failover Solver...", thirdErr.message || thirdErr);
            usedModel = "system-data-failover-solver";
          }
        }
      }

      let replyText = "";
      if (usedModel === "system-data-failover-solver" || !response) {
        // Build a highly-polished rule-based custom answer in Marathi or English based on keywords
        const isMarathi = language === 'mr';
        const q = (message || "").toLowerCase();
        
        const name = contextData?.profileName || (isMarathi ? "नागरिक" : "Citizen");
        const ward = contextData?.userWardName || (isMarathi ? "तुमचा नोंदणीकृत वॉर्ड" : "your ward");
        
        let intro = isMarathi 
          ? `नमस्कार ${name}! सध्या AI सर्व्हर व्यस्त असल्याने, मी थेट तुमच्या लाईव्ह डॅशबोर्डवरून अचूक माहिती संकलित करून देत आहे:\n\n`
          : `Hello ${name}! Due to peak demand on the AI service, I have consolidated live updates directly from your system dashboard below:\n\n`;

        let content = "";
        
        // 1. Check for schedules
        if (q.includes("वेळापत्रक") || q.includes("सध्या") || q.includes("वेळ") || q.includes("timing") || q.includes("schedule") || q.includes("when")) {
          const scheds = contextData?.schedules || [];
          if (scheds.length > 0) {
            content += isMarathi 
              ? `📅 **तुमचे पाणी पुरवठा वेळापत्रक:**\n`
              : `📅 **Upcoming Water Supply Schedule:**\n`;
            
            scheds.forEach((s: any) => {
              content += `• ${s.day}: ${s.startTime} - ${s.endTime} (${isMarathi ? 'वॉर्ड' : 'Ward'}: ${s.wardName})\n`;
            });
          } else {
            content += isMarathi
              ? `📅 सध्या कोणतेही अधिकृत वेळापत्रक प्रविष्ट केलेले नाही. कृपया ऑपरेटरशी संपर्क साधा.\n`
              : `📅 No official schedules are defined. Please reach out to your ward coordinator.\n`;
          }
          content += "\n";
        }

        // 2. Check for complaints / requests
        if (q.includes("तक्रार") || q.includes("तक्रारी") || q.includes("निवेदन") || q.includes("complaint") || q.includes("status") || q.includes("request")) {
          const reqs = contextData?.requests || [];
          if (reqs.length > 0) {
            content += isMarathi
              ? `⚙️ **तुमच्या तक्रारीची सद्यस्थिती:**\n`
              : `⚙️ **Your Complaints Status:**\n`;
            
            reqs.forEach((r: any) => {
              const statusLabel = r.status === 'pending' ? (isMarathi ? 'प्रलंबित (Pending)' : 'Pending')
                                : r.status === 'in_progress' ? (isMarathi ? 'काम सुरू आहे (In Progress)' : 'In Progress')
                                : (isMarathi ? 'निकाली काढले (Resolved)' : 'Resolved');
              content += `• **${r.subject}**: ${statusLabel}\n  💬 *${isMarathi ? 'उत्तर' : 'Reply'}: ${r.operatorReply}*\n\n`;
            });
          } else {
            content += isMarathi
              ? `⚙️ तुमच्या प्रोफाइलवर कोणतीही प्रलंबित किंवा जुनी तक्रार आढळली नाही.\n\n`
              : `⚙️ No active or past complaints found on your profile.\n\n`;
          }
        }

        // 3. Contact information
        if (q.includes("संपर्क") || q.includes("मोबाईल") || q.includes("नंबर") || q.includes("phone") || q.includes("contact") || q.includes("operator") || q.includes("coordinator")) {
          const wds = contextData?.wards || [];
          content += isMarathi
            ? `📞 **वॉर्ड समन्वयक संपर्क माहिती:**\n`
            : `📞 **Ward Coordinator Contacts:**\n`;
          
          wds.forEach((w: any) => {
            if (w.coordinatorName && w.coordinatorMobile) {
              content += `• **${w.name}**: ${w.coordinatorName} (${w.coordinatorMobile})\n`;
            }
          });
          content += "\n";
        }

        // 4. Summer conservation tips or generic fallback if no match
        if (content === "") {
          content += isMarathi
            ? `💧 **पाणी बचतीचा जलमित्र संदेश:**\n• उन्हाळा सुरू असल्याने विहिरीची पातळी खाली गेली आहे, कृपया पाण्याचा मर्यादित आणि काळजीपूर्वक वापर करा.\n• बादलीने किंवा भांड्यात पाणी घेऊन वापरा, नळ विनाकारण चालू ठेवू नका.\n• पाणी भरून झाल्यावर तोटी व्यवस्थित बंद करा.\n\n💡 *अतिरिक्त माहितीसाठी तुम्ही तुमचे वेळापत्रक (Schedule), तक्रार प्रगती (Complaints) किंवा समन्वयक संपर्क माहिती लिहून विचारू शकता.*`
            : `💧 **Jalmitra Water Saving Advisory:**\n• Due to the summer depletion of ground wells, please use water with care.\n• Use buckets instead of running taps directly for cleaning.\n• Double check and close all ward taps when containers are full.\n\n💡 *Feel free to type 'schedule', 'complaint status', or 'contact list' to retrieve direct system data.*`;
        }

        replyText = intro + content;
      } else {
        replyText = response.text || "";
      }
      console.log(`[Gemini API] Successfully generated respond text using model: ${usedModel}`);
      res.json({ reply: replyText });
    } catch (e: any) {
      console.error("Gemini API backend error:", e);
      res.status(500).json({ error: e.message || "Failed to query Gemini API." });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
    
    if (db) {
      const _db = db;
      
      // Heartbeat system
      const updateHeartbeat = async () => {
        try {
          const heartbeatDoc = clientDoc(_db, 'system_status', 'server');
          await clientSetDoc(heartbeatDoc, {
            lastHeartbeat: new Date().toISOString(),
            status: 'online',
            env: process.env.NODE_ENV || 'development'
          }, { merge: true });
        } catch (e: any) {
          console.error(`Heartbeat failed:`, e.message);
        }
      };
      
      updateHeartbeat();
      setInterval(updateHeartbeat, 120000);

      // Logging helper
      const logToServer = async (title: string, data: any = {}) => {
        try {
          await clientAddDoc(collection(_db, 'server_logs'), {
            title,
            ...data,
            timestamp: new Date().toISOString()
          });
        } catch (e) {
          console.error("Log failed:", e);
        }
      };

      logToServer("Server Started", { message: "Notifications listener (Client SDK) initializing" });

      // 1. Listen for new notifications
      console.log("Setting up notifications listener...");
      const processingNotifications = new Set<string>();
      const qNotif = clientQuery(collection(_db, 'notifications'), clientWhere('sent', '==', false));
      onSnapshot(qNotif, async (snap) => {
        console.log(`Unsent notifications: ${snap.size}`);
        
        snap.docChanges().forEach(async (change) => {
          if (change.type === 'added' || (change.type === 'modified' && change.doc.data().sent === false)) {
            const notif = change.doc.data();
            const docId = change.doc.id;
            const ref = change.doc.ref;

            // 8. Prevent duplicate deliveries via runtime execution locks
            if (processingNotifications.has(docId)) {
              console.log(`[FCM Server] Notification ${docId} is already in queue. Preventing duplicate processing.`);
              return;
            }
            processingNotifications.add(docId);
            console.log(`Processing notif: ${docId}`);
            
            try {
              // Get user tokens
              let qTokens = collection(_db, 'user_tokens');
              let tokensQuery: any = qTokens;
              
              if (notif.targetUserId) {
                tokensQuery = clientQuery(qTokens, clientWhere('userId', '==', notif.targetUserId));
              }

              const tokensSnap = await clientGetDocs(tokensQuery);
              let docsData = tokensSnap.docs.map(d => d.data() as any);
              
              // Filter tokens logically in-memory to support multi-ward & general topic subscriptions
              if (notif.wardId && !notif.targetUserId) {
                docsData = docsData.filter(tok => 
                  tok.wardId === 'all' || // Administrators/global topics
                  tok.wardId === notif.wardId || 
                  (tok.subscribedWards && Array.isArray(tok.subscribedWards) && tok.subscribedWards.includes(notif.wardId)) ||
                  (tok.topics && Array.isArray(tok.topics) && tok.topics.includes(notif.wardId))
                );
              }
              const tokens = docsData.map(d => d.token);
              
              console.log(`Found ${tokens.length} tokens.`);

              // 7. Resolve dynamic sound and priority settings
              const priorityVal = notif.priority || 'high'; 
              const soundVal = notif.sound || 'default';

              const urgencyHeader = priorityVal === 'high' ? 'high' : 'normal';
              const androidPriority = priorityVal === 'high' ? 'PRIORITY_MAX' : 'PRIORITY_DEFAULT';
              const overrideVibratePattern = soundVal === 'none' ? [0] : [300, 100, 300, 100, 400];

              if (tokens.length > 0 && messaging) {
                let successCount = 0;
                let failureCount = 0;
                const errors: any[] = [];

                for (const token of tokens) {
                  // 9. Retry handling for failed transmissions with exponential backoff
                  let success = false;
                  let maxRetries = 3;
                  let attempt = 0;
                  let delay = 300; // ms
                  let lastError: any = null;

                  const message = {
                    token: token,
                    notification: {
                      title: "JALMITRA | जलमित्र 🔔",
                      body: notif.message,
                    },
                    data: {
                      url: notif.url || "/",
                      notifId: docId,
                      title: "JALMITRA | जलमित्र 🔔",
                      body: notif.message,
                    },
                    webpush: {
                      headers: {
                        Urgency: urgencyHeader,
                        TTL: "86400"
                      },
                      notification: {
                        title: "JALMITRA | जलमित्र 🔔",
                        body: notif.message,
                        icon: "/school_logo.png",
                        badge: "/school_logo.png",
                        vibrate: overrideVibratePattern,
                        requireInteraction: true,
                      },
                      fcmOptions: {
                        link: notif.url || "/"
                      }
                    },
                    android: {
                      priority: (priorityVal === 'high' ? "high" : "normal") as any,
                      notification: {
                        title: "JALMITRA | जलमित्र 🔔",
                        body: notif.message,
                        icon: "ic_notification_water",
                        color: "#1e293b",
                        sound: soundVal === 'none' ? undefined : "default",
                        channelId: "jalmitra_water_alerts",
                        channel_id: "jalmitra_water_alerts",
                        notificationPriority: androidPriority as any, 
                        defaultSound: soundVal !== 'none',
                        defaultVibrateTimings: soundVal !== 'none',
                        sticky: false,
                        visibility: "public" as const
                      }
                    },
                    apns: {
                      headers: {
                        "apns-priority": priorityVal === 'high' ? "10" : "5",
                        "apns-push-type": "alert"
                      },
                      payload: {
                        aps: {
                          alert: {
                            title: "JALMITRA | जलमित्र 🔔",
                            body: notif.message
                          },
                          sound: soundVal === 'none' ? undefined : "default",
                          badge: 1,
                          "content-available": 1
                        }
                      }
                    }
                  };

                  console.log("=================== [FCM BACKEND] EXACT SEND PAYLOAD ===================");
                  console.log(JSON.stringify(message, null, 2));
                  console.log("========================================================================");

                  while (attempt < maxRetries && !success) {
                    try {
                      attempt++;
                      console.log(`[FCM Server] Sending payload for notif ${docId} (Attempt ${attempt}/${maxRetries}) to token: ${token.substring(0, 15)}...`);
                      await messaging.send(message as any);
                      success = true;
                      successCount++;
                    } catch (err: any) {
                      lastError = err;
                      // Only retry on potential network glitches, transient, or rate-limited blocks
                      const isTransient = err.code === 'messaging/internal-error' || 
                                          err.code === 'messaging/server-unavailable' ||
                                          err.code === 'messaging/network-error' ||
                                          err.message?.includes('timeout') ||
                                          err.message?.includes('socket') ||
                                          !err.code;

                      if (isTransient && attempt < maxRetries) {
                        console.warn(`[FCM Server] Transient issue on attempt ${attempt}. Retrying in ${delay}ms... Details: ${err.message}`);
                        await new Promise(resolve => setTimeout(resolve, delay));
                        delay *= 2.5; // Exponential scale backoff
                      } else {
                        break; // Fail fast for terminal issues (e.g. invalid registration token)
                      }
                    }
                  }

                  if (!success && lastError) {
                    failureCount++;
                    errors.push({
                      code: lastError.code || 'UNKNOWN_ERROR',
                      message: lastError.message || String(lastError),
                      token: token.substring(0, 10) + "..."
                    });
                    
                    if (lastError.code === 'messaging/registration-token-not-registered' || lastError.code === 'messaging/invalid-registration-token') {
                       console.log(`[FCM Server] Purging inactive/unregistered device token: ${token.substring(0, 15)}...`);
                       const tkQuery = clientQuery(collection(_db, 'user_tokens'), clientWhere('token', '==', token));
                       const tkSnap = await clientGetDocs(tkQuery);
                       tkSnap.forEach(async (d) => await clientDeleteDoc(d.ref));
                    }
                  }
                }

                console.log(`FCM Results: ${successCount} success, ${failureCount} fail`);
                
                await clientUpdateDoc(ref, { 
                  sent: true,
                  sendStats: {
                    success: successCount,
                    fail: failureCount,
                    sentAt: new Date().toISOString(),
                    errors: errors.slice(0, 3)
                  }
                });

                await clientAddDoc(collection(_db, 'fcm_logs'), {
                  notifId: docId,
                  message: notif.message,
                  successCount: successCount,
                  failureCount: failureCount,
                  errors: errors,
                  timestamp: new Date().toISOString()
                });
              } else {
                console.log(`No tokens found for target.`);
                await clientUpdateDoc(ref, { sent: true });
                await clientAddDoc(collection(_db, 'fcm_logs'), {
                  notifId: docId,
                  message: notif.message,
                  successCount: 0,
                  failureCount: 0,
                  errors: ['No registered device tokens found for this target.'],
                  timestamp: new Date().toISOString()
                });
              }
            } catch (e: any) {
              console.error(`Processing error: ${e.message}`);
              logToServer("Listener Item Error", { docId, error: e.message });
            } finally {
              // Always guarantee the lock is sweeps
              processingNotifications.delete(docId);
            }
          }
        });
      }, (error) => {
        console.error("Listener error:", error);
        logToServer("Listener Failure", { error: error.message });
      });

      // 2. Ward status listener
      onSnapshot(collection(_db, 'wards'), (snap) => {
        snap.docChanges().forEach(async (change) => {
          if (change.type === 'modified') {
            const ward = change.doc.data();
            if (ward.isWaterRunning) {
              // ... implement similar to before if needed ...
            }
          }
        });
      });
    }
  });
}

startServer();
