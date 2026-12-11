import React from 'react';
import { cn, MARATHI_DICTIONARY, ENGLISH_DICTIONARY } from '../lib/utils';
import { useApp } from '../context/AppContext';

import { Droplet, Waves, Eye, EyeOff } from 'lucide-react';

const logoMain = '/logo.jpg';
const schoolLogo = '/school_logo.png';

export const LOGO_MAIN = logoMain;
export const LOGO_SCHOOL = schoolLogo;

export const Logo = ({ className = "w-12 h-12", src }: { className?: string, src?: any }) => {
  const displaySrc = src || logoMain;
  
  return (
    <div className={cn("relative flex items-center justify-center overflow-hidden rounded-full border-2 border-white bg-white shadow-sm ring-1 ring-slate-100 transition-transform hover:scale-105", className)}>
      <img 
        src={displaySrc} 
        alt="Logo" 
        className="w-full h-full object-contain"
        referrerPolicy="no-referrer"
      />
    </div>
  );
};

export const Button = ({ 
  className, 
  variant = 'primary', 
  ...props 
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'outline' | 'danger' }) => {
  const baseStyles = "px-6 py-3.5 rounded-2xl font-bold transition-all active:scale-95 disabled:opacity-50 disabled:active:scale-100 flex items-center justify-center gap-3 text-sm tracking-tight font-display";
  const variants = {
    primary: "bg-blue-600 text-white shadow-xl shadow-blue-200 hover:bg-blue-700",
    secondary: "bg-orange-600 text-white shadow-xl shadow-orange-200 hover:bg-orange-700",
    outline: "bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 shadow-soft font-semibold",
    danger: "bg-red-500 text-white shadow-xl shadow-red-200 hover:bg-red-600",
  };

  return (
    <button 
      className={cn(baseStyles, variants[variant], className)} 
      {...props} 
    />
  );
};

export const Card = ({ children, className, ...props }: { children: React.ReactNode, className?: string, [key: string]: any }) => (
  <div className={cn("bg-white p-6 rounded-3xl shadow-soft border border-slate-100/80", className)} {...props}>
    {children}
  </div>
);

export const Input = ({ label, type, ...props }: React.InputHTMLAttributes<HTMLInputElement> & { label?: string }) => {
  const [showPassword, setShowPassword] = React.useState(false);
  const isPassword = type === 'password';

  return (
    <div className="flex flex-col gap-2 w-full">
      {label && <label className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] px-2">{label}</label>}
      <div className="relative">
        <input 
          type={isPassword ? (showPassword ? 'text' : 'password') : type}
          className="w-full px-5 py-4 rounded-2xl bg-white border border-slate-100 text-sm focus:outline-none focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 transition-all placeholder:text-slate-300 font-medium"
          {...props} 
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setShowPassword(!showPassword)}
            className="absolute right-5 top-1/2 -translate-y-1/2 text-slate-300 hover:text-blue-500 transition-colors"
          >
            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        )}
      </div>
    </div>
  );
};

export const Select = ({ label, options, children, ...props }: React.SelectHTMLAttributes<HTMLSelectElement> & { label?: string, options?: { value: string, label: string }[] }) => (
  <div className="flex flex-col gap-2 w-full">
    {label && <label className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] px-2">{label}</label>}
    <div className="relative">
      <select 
        className="w-full px-5 py-4 rounded-2xl bg-white border border-slate-100 text-sm focus:outline-none focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 appearance-none cursor-pointer font-medium"
        {...props}
      >
        {options ? options.map(opt => (
          <option key={opt.value} value={opt.value}>{opt.label}</option>
        )) : children}
      </select>
      <div className="absolute right-5 top-1/2 -translate-y-1/2 pointer-events-none opacity-40">
        <Waves className="w-4 h-4" />
      </div>
    </div>
  </div>
);

export const LanguageToggle = () => {
  const { language, setLanguage } = useApp();
  return (
    <div className="flex bg-gray-100 p-1 rounded-lg">
      <button 
        onClick={() => setLanguage('mr')}
        className={cn("px-4 py-1.5 rounded-md text-sm font-medium transition-all", language === 'mr' ? "bg-white shadow-sm text-blue-600" : "text-gray-500")}
      >
        मराठी
      </button>
      <button 
        onClick={() => setLanguage('en')}
        className={cn("px-4 py-1.5 rounded-md text-sm font-medium transition-all", language === 'en' ? "bg-white shadow-sm text-blue-600" : "text-gray-500")}
      >
        EN
      </button>
    </div>
  );
};
