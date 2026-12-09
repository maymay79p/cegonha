import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AccessibilityInfo, Vibration } from 'react-native';

import { DEFAULTS, normalizarPreferencias, reduzirMovimento } from '../utils/acessibilidade';
import type { AccessibilitySettings, FontScaleOption } from '../utils/acessibilidade';
export type { AccessibilitySettings, FontScaleOption } from '../utils/acessibilidade';

type AccessibilityContextValue = AccessibilitySettings & {
  loaded: boolean;
  movimentoSistema: boolean;
  movimentoReduzido: boolean;
  setFontScale: (value: FontScaleOption) => Promise<void>;
  setHighContrast: (value: boolean) => Promise<void>;
  setBoldText: (value: boolean) => Promise<void>;
  setReduceMotion: (value: boolean) => Promise<void>;
  setSpokenFeedback: (value: boolean) => Promise<void>;
  setVibrationFeedback: (value: boolean) => Promise<void>;
  setEnhancedVisualFeedback: (value: boolean) => Promise<void>;
  announce: (message: string) => void;
  vibrate: (kind?: 'success' | 'warning' | 'error') => void;
};

const STORAGE_KEY = '@cegonha/accessibility:v1';

const AccessibilityContext = createContext<AccessibilityContextValue>({
  ...DEFAULTS,
  loaded: false,
  movimentoSistema: false,
  movimentoReduzido: false,
  setFontScale: async () => {},
  setHighContrast: async () => {},
  setBoldText: async () => {},
  setReduceMotion: async () => {},
  setSpokenFeedback: async () => {},
  setVibrationFeedback: async () => {},
  setEnhancedVisualFeedback: async () => {},
  announce: () => {},
  vibrate: () => {},
});

export function AccessibilityProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<AccessibilitySettings>(DEFAULTS);
  const [loaded, setLoaded] = useState(false);
  const [movimentoSistema,setMovimentoSistema]=useState(false);
  const atual=useRef<AccessibilitySettings>(DEFAULTS);
  const fila=useRef<Promise<void>>(Promise.resolve());
  useEffect(()=>{
    let ativo=true;
    AccessibilityInfo.isReduceMotionEnabled().then(v=>{if(ativo)setMovimentoSistema(v);}).catch(()=>{});
    const sub=AccessibilityInfo.addEventListener('reduceMotionChanged',setMovimentoSistema);
    return()=>{ativo=false;sub.remove();};
  },[]);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then(raw => {
        if (!raw) return;
        const parsed=normalizarPreferencias(JSON.parse(raw));
        atual.current=parsed;
        setSettings(parsed);
      })
      .catch(() => {})
      .finally(() => setLoaded(true));
  }, []);

  async function save(next: AccessibilitySettings) {
    atual.current=next;
    setSettings(next);
    fila.current=fila.current.catch(()=>{}).then(()=>AsyncStorage.setItem(STORAGE_KEY,JSON.stringify(next)));
    await fila.current.catch(()=>{});
  }

  function setter<K extends keyof AccessibilitySettings>(key: K) {
    return async (value: AccessibilitySettings[K]) => {
      const next = { ...atual.current, [key]: value } as AccessibilitySettings;
      await save(next);
    };
  }

  function announce(message: string) {
    if (!atual.current.spokenFeedback || !message.trim()) return;
    AccessibilityInfo.announceForAccessibility(message);
  }

  function vibrate(kind: 'success' | 'warning' | 'error' = 'warning') {
    if (!atual.current.vibrationFeedback) return;
    if (kind === 'success') Vibration.vibrate(45);
    else if (kind === 'error') Vibration.vibrate([0, 70, 55, 70]);
    else Vibration.vibrate(70);
  }

  const value = useMemo<AccessibilityContextValue>(() => ({
    ...settings,
    loaded,
    movimentoSistema,
    movimentoReduzido:reduzirMovimento(settings.reduceMotion,movimentoSistema),
    setFontScale: setter('fontScale'),
    setHighContrast: setter('highContrast'),
    setBoldText: setter('boldText'),
    setReduceMotion: setter('reduceMotion'),
    setSpokenFeedback: setter('spokenFeedback'),
    setVibrationFeedback: setter('vibrationFeedback'),
    setEnhancedVisualFeedback: setter('enhancedVisualFeedback'),
    announce,
    vibrate,
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [settings, loaded,movimentoSistema]);

  return <AccessibilityContext.Provider value={value}>{children}</AccessibilityContext.Provider>;
}

export function useAccessibility() {
  return useContext(AccessibilityContext);
}
