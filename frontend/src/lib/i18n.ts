import { register, init, locale, locales, t, isLoading } from 'svelte-i18n';
import { browser } from '$app/environment';
import { get } from 'svelte/store';

export { t, locale, locales, isLoading as loading } from 'svelte-i18n';

// Register the translation files
register('en', () => import('./locales/en/common.json'));
register('en', () => import('./locales/en/setup.json'));
register('en', () => import('./locales/en/dashboard.json'));
register('en', () => import('./locales/en/settings.json'));
register('en', () => import('./locales/en/metrics.json'));

register('es', () => import('./locales/es/common.json'));
register('es', () => import('./locales/es/setup.json'));
register('es', () => import('./locales/es/dashboard.json'));
register('es', () => import('./locales/es/settings.json'));
register('es', () => import('./locales/es/metrics.json'));

register('fr', () => import('./locales/fr/common.json'));
register('fr', () => import('./locales/fr/setup.json'));
register('fr', () => import('./locales/fr/dashboard.json'));
register('fr', () => import('./locales/fr/settings.json'));
register('fr', () => import('./locales/fr/metrics.json'));

register('pt-BR', () => import('./locales/pt-BR/common.json'));
register('pt-BR', () => import('./locales/pt-BR/setup.json'));
register('pt-BR', () => import('./locales/pt-BR/dashboard.json'));
register('pt-BR', () => import('./locales/pt-BR/settings.json'));
register('pt-BR', () => import('./locales/pt-BR/metrics.json'));

register('tr', () => import('./locales/tr/common.json'));
register('tr', () => import('./locales/tr/setup.json'));
register('tr', () => import('./locales/tr/dashboard.json'));
register('tr', () => import('./locales/tr/settings.json'));
register('tr', () => import('./locales/tr/metrics.json'));

// Available locales for language switcher
export const availableLocales = [
  { code: "en", name: "English", flag: "🇺🇸" },
  { code: "es", name: "Español", flag: "🇪🇸" },
  { code: "fr", name: "Français", flag: "🇫🇷" },
  { code: "pt-BR", name: "Português (Brasil)", flag: "🇧🇷" },
  { code: "tr", name: "Türkçe", flag: "🇹🇷" },
];

// Initialize the i18n library
init({
  fallbackLocale: 'en',
  initialLocale: getInitialLocale(),
});

// Helper function to get the initial locale
function getInitialLocale(): string {
  if (browser) {
    // Check localStorage first
    const stored = localStorage.getItem('locale');
    if (stored && availableLocales.some(({ code }) => code === stored)) {
      return stored;
    }

    // Fall back to browser language
    return getBrowserLocale();
  }

  return 'en';
}

// Helper function to get the browser's preferred language
export function getBrowserLocale(): string {
  if (typeof navigator !== "undefined") {
    const language = navigator.language.toLowerCase();
    if (language === "pt" || language.startsWith("pt-")) return "pt-BR";
    if (language.startsWith("es")) return "es";
    if (language.startsWith("fr")) return "fr";
    if (language.startsWith("tr")) return "tr";
  }
  return "en"; // Default to English
}

// Helper function to get locale from localStorage
export function getStoredLocale(): string | null {
  if (typeof localStorage !== "undefined") {
    return localStorage.getItem("locale");
  }
  return null;
}

// Helper function to store locale in localStorage
export function setStoredLocale(newLocale: string): void {
  if (typeof localStorage !== "undefined") {
    localStorage.setItem("locale", newLocale);
  }
}

// Custom getLocale function
export function getLocale(): string {
  return get(locale) || 'en';
}

// Custom function to change locale and persist it
export function setLocale(newLocale: string): void {
  if (availableLocales.some(({ code }) => code === newLocale)) {
    locale.set(newLocale);
    setStoredLocale(newLocale);
  }
}
