import React, { createContext, useContext, useEffect, useState } from 'react';
import { TRANSLATIONS } from './translations.js';

const LanguageContext = createContext(null);

export function LanguageProvider({ children }) {
  const [lang, setLang] = useState(() => {
    const saved = localStorage.getItem('dukandesk_lang');
    return saved && TRANSLATIONS[saved] ? saved : 'ku';
  });

  const t = TRANSLATIONS[lang] || TRANSLATIONS.ku;
  const dir = t.dir;

  useEffect(() => {
    localStorage.setItem('dukandesk_lang', lang);
    document.documentElement.lang = lang;
    document.documentElement.dir = dir;
  }, [lang, dir]);

  function getStoreName(store) {
    if (!store) return t.appName;
    if (lang === 'ku') return store.name_ku || store.name_en || store.name_ar;
    if (lang === 'ar') return store.name_ar || store.name_ku || store.name_en;
    return store.name_en || store.name_ku || store.name_ar;
  }

  return (
    <LanguageContext.Provider value={{ lang, setLang, dir, t, getStoreName }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLang() {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error('useLang must be used within LanguageProvider');
  return ctx;
}
