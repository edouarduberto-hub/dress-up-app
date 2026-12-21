// App settings (language, shopping city, currency), stored on the phone and shared by every screen.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useSQLiteContext, type SQLiteDatabase } from 'expo-sqlite';
import { STRINGS, tagLabel, type Lang, type Strings, type TagKind } from './i18n';

export const CURRENCIES = [
  { key: 'USD', symbol: '$' },
  { key: 'EUR', symbol: '€' },
] as const;
export type Currency = (typeof CURRENCIES)[number]['key'];

export type Settings = {
  language: Lang;
  city: string;
  currency: Currency;
  /** Look for stores where the phone is, instead of the city above. */
  useLocation: boolean;
};

export const DEFAULT_SETTINGS: Settings = { language: 'en', city: 'Manhattan, New York', currency: 'USD', useLocation: true };

async function loadSettings(db: SQLiteDatabase): Promise<Settings> {
  const row = await db.getFirstAsync<{ data: string }>('SELECT data FROM settings WHERE id = 1');
  return row ? { ...DEFAULT_SETTINGS, ...JSON.parse(row.data) } : DEFAULT_SETTINGS;
}

async function storeSettings(db: SQLiteDatabase, s: Settings) {
  await db.runAsync('INSERT OR REPLACE INTO settings (id, data) VALUES (1, ?)', [JSON.stringify(s)]);
}

type Ctx = {
  settings: Settings;
  update: (patch: Partial<Settings>) => Promise<void>;
  t: Strings;
  label: (kind: TagKind, key: string) => string;
  money: (amount: number) => string;
  currencySymbol: string;
};

const SettingsContext = createContext<Ctx | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const db = useSQLiteContext();
  const [settings, setSettings] = useState<Settings | null>(null);

  useEffect(() => {
    loadSettings(db).then(setSettings);
  }, [db]);

  const update = useCallback(
    async (patch: Partial<Settings>) => {
      const next = { ...(settings ?? DEFAULT_SETTINGS), ...patch };
      setSettings(next);
      await storeSettings(db, next);
    },
    [db, settings],
  );

  const value = useMemo<Ctx | null>(() => {
    if (!settings) return null;
    const t = STRINGS[settings.language] ?? STRINGS.en;
    const currencySymbol = CURRENCIES.find((c) => c.key === settings.currency)?.symbol ?? '$';
    const formatter = new Intl.NumberFormat(t.locale, {
      style: 'currency',
      currency: settings.currency,
      maximumFractionDigits: 0,
    });
    return {
      settings,
      update,
      t,
      label: (kind, key) => tagLabel(t, kind, key),
      money: (amount) => formatter.format(amount),
      currencySymbol,
    };
  }, [settings, update]);

  // Wait for the saved language so the app never flashes in the wrong one.
  if (!value) return null;
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings(): Ctx {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings must be used inside SettingsProvider');
  return ctx;
}
