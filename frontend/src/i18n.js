import i18n from 'i18next';
import LanguageDetector from 'i18next-browser-languagedetector';
import { initReactI18next } from 'react-i18next';

import enNew from './locales/en.json';
import hiNew from './locales/hi.json';
import taNew from './locales/ta.json';

import enLegacy from './i18n/translations/en.json';
import hiLegacy from './i18n/translations/hi.json';
import teLegacy from './i18n/translations/te.json';
import taLegacy from './i18n/translations/ta.json';
import knLegacy from './i18n/translations/kn.json';
import mlLegacy from './i18n/translations/ml.json';
import mrLegacy from './i18n/translations/mr.json';
import bnLegacy from './i18n/translations/bn.json';
import guLegacy from './i18n/translations/gu.json';
import paLegacy from './i18n/translations/pa.json';
import orLegacy from './i18n/translations/or.json';
import urLegacy from './i18n/translations/ur.json';
import asLegacy from './i18n/translations/as.json';

const isObject = (value) => value && typeof value === 'object' && !Array.isArray(value);

const deepMerge = (base, override) => {
  if (!isObject(base)) return override;
  if (!isObject(override)) return override ?? base;

  const merged = { ...base };
  for (const [key, value] of Object.entries(override)) {
    if (isObject(value) && isObject(base[key])) {
      merged[key] = deepMerge(base[key], value);
    } else {
      merged[key] = value;
    }
  }
  return merged;
};

const withNewKeys = (legacy, latest = {}) => deepMerge(legacy || {}, latest || {});

const resources = {
  te: { translation: withNewKeys(teLegacy, {}) },
  hi: { translation: withNewKeys(hiLegacy, hiNew) },
  en: { translation: withNewKeys(enLegacy, enNew) },
  ta: { translation: withNewKeys(taLegacy, taNew) },
  kn: { translation: withNewKeys(knLegacy, {}) },
  ml: { translation: withNewKeys(mlLegacy, {}) },
  mr: { translation: withNewKeys(mrLegacy, {}) },
  bn: { translation: withNewKeys(bnLegacy, {}) },
  gu: { translation: withNewKeys(guLegacy, {}) },
  pa: { translation: withNewKeys(paLegacy, {}) },
  or: { translation: withNewKeys(orLegacy, {}) },
  ur: { translation: withNewKeys(urLegacy, {}) },
  as: { translation: withNewKeys(asLegacy, {}) }
};

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources,
    fallbackLng: 'en',
    lng: localStorage.getItem('userLanguage') || undefined,
    interpolation: {
      escapeValue: false
    },
    detection: {
      order: ['localStorage', 'navigator'],
      lookupLocalStorage: 'userLanguage',
      caches: ['localStorage']
    },
    returnNull: false
  });

export default i18n;
