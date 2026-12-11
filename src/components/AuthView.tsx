import React, { useState, useEffect } from 'react';
import { 
  createUserWithEmailAndPassword, 
  signInWithEmailAndPassword 
} from 'firebase/auth';
import { 
  doc, 
  setDoc, 
  getDoc,
  deleteDoc,
  collection, 
  getDocs,
  query,
  where,
  limit
} from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { useApp } from '../context/AppContext';
import { cn, MARATHI_DICTIONARY, ENGLISH_DICTIONARY } from '../lib/utils';
import { Button, Card, Input, Select, LanguageToggle, Logo, LOGO_SCHOOL } from './UI';
import { Ward } from '../types';
import { Phone, User as UserIcon, Shield } from 'lucide-react';

export const AuthView = () => {
  const { language, refreshProfile } = useApp();
  const dict = language === 'mr' ? MARATHI_DICTIONARY : ENGLISH_DICTIONARY;
  
  const [mode, setMode] = useState<'login' | 'register' | 'forgot'>('register');
  const [forgotStep, setForgotStep] = useState<'mobile' | 'otp' | 'reset'>('mobile');
  const [isAdminMode, setIsAdminMode] = useState(false);
  const [wards, setWards] = useState<Ward[]>([]);
  
  const [formData, setFormData] = useState({
    name: '',
    mobile: '',
    wardId: '',
    password: ''
  });
  const [otpData, setOtpData] = useState({
    sent: false,
    input: '',
    generated: ''
  });
  const [resetData, setResetData] = useState({
    newPassword: '',
    confirmPassword: ''
  });
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const fetchWards = async () => {
      const snap = await getDocs(collection(db, 'wards'));
      const list = snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Ward));
      setWards(list);
      if (list.length > 0) setFormData(prev => ({ ...prev, wardId: list[0].id }));
    };
    fetchWards();
  }, []);

  const handleSendOtp = async () => {
    setError('');
    const mobileClean = formData.mobile.trim();
    if (mobileClean.length !== 10 || !/^\d+$/.test(mobileClean)) {
      setError(dict.invalidMobile);
      return;
    }

    setLoading(true);
    try {
      // Check if user exists - query filters by mobile
      const usersRef = collection(db, 'users');
      const q = query(usersRef, where('mobile', '==', mobileClean), limit(1));
      const snap = await getDocs(q);
      
      if (snap.empty) {
        throw new Error(dict.mobileNotFound);
      }

      // Generate simulated OTP
      const code = Math.floor(100000 + Math.random() * 900000).toString();
      setOtpData(prev => ({ ...prev, generated: code, sent: true }));
      setForgotStep('otp');
      // In a real app, you'd send SMS here
      alert(`तुमचा OTP (Reset Code) हा आहे: ${code}\n\nYour OTP is: ${code}`);
    } catch (err: any) {
      console.error("OTP Error:", err);
      if (err.message.includes('permission-denied')) {
        setError(language === 'mr' ? 'सर्व्हर कनेक्टिव्हिटी समस्या. कृपया थोड्या वेळाने प्रयत्न करा.' : 'Server connectivity issue. Please try again later.');
      } else {
        setError(err.message);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = () => {
    if (otpData.input === otpData.generated) {
      setForgotStep('reset');
      setError('');
    } else {
      setError(dict.invalidOtp);
    }
  };

  const handleResetPassword = async () => {
    if (resetData.newPassword !== resetData.confirmPassword) {
      setError(dict.passwordMismatch);
      return;
    }

    setLoading(true);
    try {
      const mobileClean = formData.mobile.trim();
      const q = query(collection(db, 'users'), where('mobile', '==', mobileClean));
      const snap = await getDocs(q);
      
      if (snap.empty) {
        throw new Error(dict.mobileNotFound);
      }
      
      const userDoc = snap.docs[0];
      const userData = userDoc.data();

      // 1. Update Firestore
      await setDoc(doc(db, 'users', userDoc.id), {
        password: resetData.newPassword,
        lastPasswordReset: new Date().toISOString()
      }, { merge: true });

      // 2. Sync to Firebase Auth via Backend API
      try {
        const response = await fetch('/api/auth/sync-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ 
            userId: userDoc.id, 
            newPassword: resetData.newPassword 
          })
        });
        if (!response.ok) {
          const errData = await response.json();
          throw new Error(errData.error || 'Auth sync failed');
        }
      } catch (syncErr) {
        console.warn("Auth sync warning:", syncErr);
        // We still show success as DB is updated, but Auth might require admin later
      }

      // 3. Log the reset
      await setDoc(doc(db, 'passwordResets', userDoc.id), {
        userId: userDoc.id,
        userName: userData.name,
        mobile: mobileClean,
        status: 'completed',
        type: 'direct_reset',
        timestamp: new Date().toISOString()
      }, { merge: true });

      setSuccess(dict.passwordResetSuccess);
      setTimeout(() => {
        setMode('login');
        setForgotStep('mobile');
        setSuccess('');
        setFormData(prev => ({ ...prev, password: resetData.newPassword }));
      }, 3000);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'forgot') {
      if (forgotStep === 'mobile') handleSendOtp();
      else if (forgotStep === 'otp') handleVerifyOtp();
      else if (forgotStep === 'reset') handleResetPassword();
      return;
    }

    setError('');
    const mobileClean = formData.mobile.trim();
    const passwordClean = formData.password.trim();

    // Validation: 10 digit mobile
    const isNumeric = /^\d+$/.test(mobileClean);
    const isAdminOverride = mode === 'login' && mobileClean.toLowerCase() === 'admin';
    
    if (!isAdminOverride && (mobileClean.length !== 10 || !isNumeric)) {
      setError(dict.invalidMobile);
      return;
    }

    setLoading(true);

    try {
      const email = isAdminOverride
        ? 'admin_v3@water.app'
        : `${mobileClean}@water.app`;

      if (mode === 'register') {
        try {
          const userCred = await createUserWithEmailAndPassword(auth, email, passwordClean);
          await setDoc(doc(db, 'users', userCred.user.uid), {
            name: formData.name.trim(),
            mobile: mobileClean,
            wardId: formData.wardId,
            role: 'user',
            password: passwordClean, // Keep for fallback search if needed, though not ideal
            createdAt: new Date().toISOString()
          });
        } catch (regErr: any) {
          if (regErr.code === 'auth/email-already-in-use') {
            // Check if profile exists in Firestore
            const userQuery = query(collection(db, 'users'), where('mobile', '==', mobileClean));
            const userSnap = await getDocs(userQuery);
            
            if (userSnap.empty) {
               throw new Error(language === 'mr' 
                 ? 'तुमचे खाते प्रमाणीकरण (Authentication) मध्ये उपलब्ध आहे परंतु डेटाबेसमध्ये माहिती सापडली नाही. कृपया लॉगिन करा आणि प्रोफाइल पुन्हा तयार करा.' 
                 : 'Your account exists in Auth but profile is missing in DB. Please Login to restore your profile.');
            }
            throw new Error(dict.mobileExists);
          }
          throw regErr;
        }
      } else {
        try {
          const userCred = await signInWithEmailAndPassword(auth, email, passwordClean);
          
          // After successful login, double check if firestore doc exists
          const userDoc = await getDoc(doc(db, 'users', userCred.user.uid));
          if (!userDoc.exists()) {
             // Search for any document with this mobile (in case ID is different)
             const mobileQuery = query(collection(db, 'users'), where('mobile', '==', mobileClean));
             const mobileSnap = await getDocs(mobileQuery);
             
             if (!mobileSnap.empty) {
                // MIGRATE: Found a doc with same mobile but different ID
                const oldDoc = mobileSnap.docs[0];
                const oldData = oldDoc.data();
                
                // Create new doc with UID
                await setDoc(doc(db, 'users', userCred.user.uid), {
                   ...oldData,
                   restoredAt: new Date().toISOString(),
                   migrationSource: oldDoc.id
                });
                
                // Delete the old doc with different ID
                await deleteDoc(doc(db, oldDoc.ref.path));
                setSuccess(language === 'mr' ? 'तुमचा प्रोफाइल डेटा अपडेट करण्यात आला आहे.' : 'Profile data migrated to new secure ID.');
             } else {
                // AUTO-RESTORE: Create a basic profile if it's completely missing
                await setDoc(doc(db, 'users', userCred.user.uid), {
                   name: language === 'mr' ? 'पुनर्संचयित वापरकर्ता' : 'Restored User',
                   mobile: mobileClean,
                   role: 'user',
                   wardId: 'default', // They can update this in profile
                   password: passwordClean,
                   createdAt: new Date().toISOString(),
                   restoredAt: new Date().toISOString()
                });
                setSuccess(language === 'mr' ? 'तुमचा प्रोफाइल डेटाबेसमध्ये सापडला नाही, आम्ही तो पुर्नस्थापित (Restore) केला आहे.' : 'Profile not found, we have restored a basic one for you.');
             }
          }
        } catch (loginErr: any) {
          console.error("Login detail err:", loginErr);
          
          if (loginErr.code === 'auth/invalid-credential' || loginErr.code === 'auth/wrong-password') {
             // Fallback: search if password matches DB but Auth sync failed
             const userQuery = query(collection(db, 'users'), where('mobile', '==', mobileClean));
             const userSnap = await getDocs(userQuery);
             if (!userSnap.empty && userSnap.docs[0].data().password === passwordClean) {
                throw new Error(language === 'mr' 
                  ? 'तुमचा पासवर्ड डेटाबेसमध्ये बरोबर आहे पण अजून सिंक झालेला नाही. पुन्हा रिसेट करा किंवा प्रशासकाशी संपर्क साधा.' 
                  : 'Password matches in DB but not synced to Auth. Reset again or contact admin.');
             }
             
             // Check if user exists at all
             if (!userSnap || userSnap.empty) {
                // If it's not in Firestore, the mobile is not registered.
                throw new Error(dict.mobileNotFound);
             }
             throw new Error(dict.wrongPassword);
          }
          
          if (loginErr.code === 'auth/user-not-found' || loginErr.code === 'auth/invalid-email') {
            throw new Error(dict.mobileNotFound);
          } else if (loginErr.code === 'auth/network-request-failed') {
            throw new Error(language === 'mr' ? 'नेटवर्क समस्या. कृपया तुमचे इंटरनेट तपासा.' : 'Network error. Please check your internet connection.');
          }
          throw loginErr;
        }
      }

      // Instead of calling refreshProfile immediately, check admin status first if needed
      if (email === 'admin_v3@water.app' && auth.currentUser) {
        const adminDoc = await getDoc(doc(db, 'users', auth.currentUser.uid));
        if (!adminDoc.exists() || (adminDoc.data() as any).role !== 'admin') {
          await setDoc(doc(db, 'users', auth.currentUser.uid), {
            name: 'प्रशासक (Admin)',
            mobile: 'Admin',
            role: 'admin',
            wardId: 'admin',
            createdAt: new Date().toISOString()
          }, { merge: true });
        }
      }

      await refreshProfile();
    } catch (err: any) {
      console.error("Auth Error:", err);
      let msg = err.message || 'An error occurred';
      if (err.code === 'auth/network-request-failed') {
        msg = language === 'mr' ? 'इंटरनेट कनेक्शन तपासा.' : 'Check internet connection.';
      } else if (err.code === 'auth/internal-error') {
        msg = language === 'mr' ? 'सर्व्हर एरर. कृपया पुन्हा प्रयत्न करा.' : 'Server error. Please try again.';
      }
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center px-4 pt-4 pb-2 relative overflow-y-auto overscroll-none bg-[radial-gradient(circle_at_top_right,_var(--tw-gradient-stops))] from-blue-50 via-slate-50 to-white">
      {/* Decorative backdrop elements */}
      <div className="absolute top-[-10%] right-[-10%] w-96 h-96 bg-blue-100/50 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-[-10%] left-[-10%] w-96 h-96 bg-green-100/30 rounded-full blur-3xl pointer-events-none" />
      
      <div className="absolute top-4 right-4 z-50 animate-in fade-in slide-in-from-top-4 duration-700 h-fit">
        <LanguageToggle />
      </div>

      <div className="w-full max-w-md space-y-3 py-2 relative z-10 flex flex-col items-center">
        <div className="text-center space-y-3 pt-6 animate-in fade-in slide-in-from-top-8 duration-1000">
          <div className="flex flex-col items-center justify-center gap-3">
            <div className="relative group">
              <div className="absolute -inset-1 bg-gradient-to-tr from-blue-600 to-sky-400 rounded-full blur opacity-25 group-hover:opacity-50 transition duration-500"></div>
              <Logo className="w-16 h-16 relative bg-white rounded-full shadow-2xl transition-transform hover:scale-105 duration-500" />
            </div>
            <div className="space-y-0.5">
              <h1 className="text-2xl font-black text-slate-900 tracking-tighter font-display uppercase italic">{dict.appName}</h1>
              <div className="h-0.5 w-10 bg-blue-600 mx-auto rounded-full shadow-sm" />
            </div>
          </div>
          <p className="text-slate-400 font-black uppercase tracking-[0.2em] text-[7px] max-w-[180px] mx-auto leading-relaxed opacity-80">{dict.modernVillageManagement}</p>
        </div>

        <Card className="p-6 shadow-2xl shadow-blue-900/5 border-white/50 glass relative overflow-hidden animate-in fade-in zoom-in-95 duration-700 w-full">
          <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-blue-700 via-blue-500 to-sky-400 opacity-90"></div>
          
          <div className="flex flex-col items-center gap-4 mb-6">
            <div className="flex gap-2 p-1 bg-slate-100/80 backdrop-blur rounded-2xl border border-slate-200/50 w-full">
              <button 
                onClick={() => { setMode('register'); setError(''); }}
                className={cn("flex-1 py-3.5 rounded-xl text-[11px] font-black uppercase tracking-widest transition-all", mode === 'register' ? "bg-white shadow-lg text-blue-600 scale-[1.02]" : "text-slate-500 hover:text-slate-700")}
              >
                {dict.register}
              </button>
              <button 
                onClick={() => { setMode('login'); setError(''); }}
                className={cn("flex-1 py-3.5 rounded-xl text-[11px] font-black uppercase tracking-widest transition-all", mode === 'login' ? "bg-white shadow-lg text-blue-600 scale-[1.02]" : "text-slate-500 hover:text-slate-700")}
              >
                {dict.login}
              </button>
            </div>
          </div>

          <form onSubmit={handleAuth} className="space-y-6">
            {mode === 'forgot' ? (
              <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
                <h3 className="text-sm font-black text-slate-800 uppercase tracking-widest text-center">{dict.forgotPassword}</h3>
                
                {forgotStep === 'mobile' && (
                  <div className="space-y-4">
                    <Input 
                      label={dict.mobileNumber}
                      type="text"
                      inputMode="numeric"
                      value={formData.mobile}
                      onChange={e => setFormData(prev => ({ ...prev, mobile: e.target.value.replace(/\D/g, '').slice(0, 10) }))}
                      required
                      placeholder="9876543210"
                    />
                    <Button type="button" onClick={handleSendOtp} className="w-full h-12" disabled={loading}>
                      {loading ? dict.comingSoon : dict.sendOtp}
                    </Button>
                  </div>
                )}

                {forgotStep === 'otp' && (
                  <div className="space-y-4">
                    <div className="bg-blue-50 border border-blue-100 p-4 rounded-2xl mb-4">
                      <p className="text-[10px] font-black text-blue-600 uppercase tracking-widest text-center mb-1">
                        {language === 'mr' ? 'चाचणी OTP (Simulated)' : 'Simulated OTP (Test)'}
                      </p>
                      <p className="text-xl font-black text-blue-800 text-center tracking-[0.5em]">
                        {otpData.generated}
                      </p>
                    </div>
                    <p className="text-[10px] font-bold text-slate-500 text-center uppercase tracking-widest">{dict.otpSent}</p>
                    <Input 
                      label={dict.enterOtp}
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={otpData.input}
                      onChange={e => setOtpData(prev => ({ ...prev, input: e.target.value.replace(/\D/g, '').slice(0, 6) }))}
                      required
                      placeholder="123456"
                    />
                    <Button type="button" onClick={handleVerifyOtp} className="w-full h-12">
                      {dict.verifyOtp}
                    </Button>
                  </div>
                )}

                {forgotStep === 'reset' && (
                  <div className="space-y-4">
                    <Input 
                      label={dict.newPassword}
                      type="password"
                      value={resetData.newPassword}
                      onChange={e => setResetData(prev => ({ ...prev, newPassword: e.target.value }))}
                      required
                      placeholder="********"
                    />
                    <Input 
                      label={dict.confirmPassword}
                      type="password"
                      value={resetData.confirmPassword}
                      onChange={e => setResetData(prev => ({ ...prev, confirmPassword: e.target.value }))}
                      required
                      placeholder="********"
                    />
                    <Button type="button" onClick={handleResetPassword} className="w-full h-12" disabled={loading}>
                      {loading ? dict.comingSoon : dict.resetPassword}
                    </Button>
                  </div>
                )}

                <button 
                  type="button" 
                  onClick={() => { setMode('login'); setForgotStep('mobile'); setError(''); }}
                  className="w-full text-[10px] font-black text-slate-400 uppercase tracking-widest hover:text-blue-600 transition-colors"
                >
                  {dict.previous}
                </button>
              </div>
            ) : (
              <>
                {mode === 'register' && (
                  <div className="space-y-2 animate-in fade-in slide-in-from-bottom-4 duration-500">
                    <Input 
                      label={dict.name}
                      value={formData.name}
                      onChange={e => setFormData(prev => ({ ...prev, name: e.target.value }))}
                      required
                      placeholder={dict.nameExample}
                    />
                  </div>
                )}
                
                <div className="space-y-2">
                  <Input 
                    label={dict.mobileNumber}
                    type="text"
                    inputMode={mode === 'register' ? "numeric" : "text"}
                    value={formData.mobile}
                    onChange={e => {
                      let val = e.target.value;
                      if (mode === 'register') {
                        val = val.replace(/\D/g, '').slice(0, 10);
                      }
                      setFormData(prev => ({ ...prev, mobile: val }));
                    }}
                    required
                    placeholder={language === 'mr' ? "९८७६५४३२१० किंवा admin" : "9876543210 or admin"}
                  />
                </div>

                {mode === 'register' && wards.length > 0 && (
                  <div className="space-y-2 animate-in fade-in slide-in-from-bottom-4 duration-500 delay-75">
                    <Select 
                      label={dict.ward}
                      options={wards.map(w => ({ value: w.id, label: w.name }))}
                      value={formData.wardId}
                      onChange={e => setFormData(prev => ({ ...prev, wardId: e.target.value }))}
                    />
                  </div>
                )}

                <div className="space-y-2">
                  <div className="flex justify-between items-center px-1">
                    <span className="text-[11px] font-black uppercase tracking-widest text-slate-500">{dict.password}</span>
                    {mode === 'login' && (
                      <button 
                        type="button" 
                        onClick={() => { setMode('forgot'); setError(''); }}
                        className="text-[10px] font-black text-blue-600 uppercase tracking-widest hover:underline"
                      >
                        {dict.forgotPassword}
                      </button>
                    )}
                  </div>
                  <Input 
                    type="password"
                    value={formData.password}
                    onChange={e => setFormData(prev => ({ ...prev, password: e.target.value }))}
                    required
                    placeholder={language === 'mr' ? "••••••••" : "********"}
                  />
                </div>

                <Button type="submit" className="w-full h-14 group overflow-hidden relative" disabled={loading}>
                  <span className="relative z-10 transition-transform group-hover:scale-110">
                    {loading 
                      ? (auth.currentUser ? (language === 'mr' ? 'प्रोफाईल तपासत आहे...' : 'Syncing Profile...') : dict.comingSoon) 
                      : (mode === 'register' ? dict.register : dict.login)}
                  </span>
                  <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-700"></div>
                </Button>
              </>
            )}

            {error && (
              <div className="bg-red-50 border border-red-100 p-4 rounded-2xl animate-in shake duration-300">
                <p className="text-red-600 text-[11px] font-bold text-center leading-relaxed italic">{error}</p>
              </div>
            )}

            {success && (
              <div className="bg-green-50 border border-green-100 p-4 rounded-2xl animate-in fade-in duration-300">
                <p className="text-green-600 text-[11px] font-bold text-center leading-relaxed italic">{success}</p>
              </div>
            )}
          </form>

        </Card>
        
        <footer className="w-full pt-4 pb-1 grid grid-cols-3 items-center transition-opacity hover:opacity-100">
          <div className="flex justify-start">
            <Logo className="w-14 h-14 ring-2 ring-white shadow-sm" src={LOGO_SCHOOL} />
          </div>
          <div className="text-center col-span-1 min-w-max">
            <p className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 leading-none mb-1">Developed and Managed by</p>
            <p className="text-[12px] font-black uppercase tracking-tight text-slate-800">Z P School Donduda</p>
          </div>
          <div className="hidden md:block"></div>
        </footer>
      </div>
    </div>
  );
};


