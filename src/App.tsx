/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { AuthView } from './components/AuthView';
import { UserHome } from './components/UserHome';
import { OperatorDashboard } from './components/OperatorDashboard';
import { Loader2 } from 'lucide-react';
import { motion } from 'motion/react';
import { db, auth } from './lib/firebase';
import { collection, getDocs, setDoc, doc, addDoc } from 'firebase/firestore';
import { createUserWithEmailAndPassword } from 'firebase/auth';

function Seeder({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    const seed = async () => {
      // Only seed wards if they don't exist
      try {
        const wardsSnap = await getDocs(collection(db, 'wards'));
        if (wardsSnap.empty) {
          await addDoc(collection(db, 'wards'), { name: 'वॉर्ड १ (उत्तर विभाग)' });
          await addDoc(collection(db, 'wards'), { name: 'वॉर्ड २ (दक्षिण विभाग)' });
          console.log('Seeded initial wards');
        }
      } catch (e) {
        console.warn('Seeding skipped or failed (likely permissions):', e);
      }
    };
    seed();
  }, []);

  return <>{children}</>;
}

function AppContent() {
  const { user, profile, loading } = useApp();

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-between bg-gradient-to-br from-slate-50 via-sky-50/40 to-slate-50 p-6">
        {/* Top Spacer for layout balance */}
        <div className="h-12" />

        {/* Center Content with Animation */}
        <motion.div 
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
          className="flex flex-col items-center text-center max-w-sm w-full"
        >
          {/* Circular Logo Container with soft ambient glow */}
          <div className="relative mb-6">
            <div className="absolute inset-x-0 -bottom-2 mx-auto w-24 h-6 bg-blue-500/10 rounded-full blur-xl animate-pulse" />
            <div className="relative w-32 h-32 md:w-36 md:h-36 rounded-full bg-white p-1 shadow-xl shadow-blue-500/5 border border-slate-100/80 flex items-center justify-center overflow-hidden">
              <img 
                src="/launcher_icon.png?v=2" 
                alt="JalMitra Logo" 
                className="w-full h-full object-contain rounded-full"
                referrerPolicy="no-referrer"
              />
            </div>
          </div>

          {/* Label and Subtitle exactly as required by user */}
          <div className="space-y-3 mb-8">
            <h1 className="font-extrabold text-3.5xl md:text-4xl text-slate-850 tracking-tight font-display">
              जलमित्र
            </h1>
            <div className="h-0.5 w-10 bg-blue-500/40 mx-auto rounded-full" />
            <p className="text-sm md:text-base font-bold text-slate-500 tracking-wide px-4">
              पाण्याची अपडेट एका क्लिकवर
            </p>
          </div>

          {/* Properly Spaced Loading Progress Indicator */}
          <div className="flex flex-col items-center gap-3">
            <div className="relative flex items-center justify-center w-10 h-10">
              <Loader2 className="w-7 h-7 text-blue-600 animate-spin relative z-10" />
              <div className="absolute w-7 h-7 rounded-full border-2 border-blue-500/10 animate-ping" />
            </div>
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
              माहिती लोड होत आहे...
            </span>
          </div>
        </motion.div>

        {/* Bottom minimal brand anchor */}
        <div className="text-[9px] font-black text-slate-300/80 uppercase tracking-widest text-center">
          JalMitra Enterprise Platform
        </div>
      </div>
    );
  }

  if (!user || !profile) {
    return <AuthView />;
  }

  if (profile.role === 'admin') {
    return <OperatorDashboard />;
  }

  return <UserHome />;
}

export default function App() {
  return (
    <AppProvider>
      <Seeder>
        <AppContent />
      </Seeder>
    </AppProvider>
  );
}
