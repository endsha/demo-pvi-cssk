import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import commonVi from './locales/vi/common.json';
import commonEn from './locales/en/common.json';
import csskHlbVi from './locales/vi/csskHlb.json';
import csskHlbEn from './locales/en/csskHlb.json';

export const resources = {
  vi: { common: commonVi, csskHlb: csskHlbVi },
  en: { common: commonEn, csskHlb: csskHlbEn },
} as const;

export const defaultNS = 'common';

const savedLang = typeof window !== 'undefined' ? localStorage.getItem('app.lang') : null;

void i18n.use(initReactI18next).init({
  resources,
  lng: savedLang === 'en' || savedLang === 'vi' ? savedLang : 'vi',
  fallbackLng: 'en',
  defaultNS,
  interpolation: { escapeValue: false },
  returnNull: false,
});

export default i18n;
