import { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';

export type RuntimePlatform = 'android' | 'electron' | 'web';

export interface ViewportProfile {
  platform: RuntimePlatform;
  width: number;
  height: number;
  isPhone: boolean;
  isTablet: boolean;
  /** True on phones and compact/narrow portrait tablets where mobile touch chrome should be active */
  isMobileLayout: boolean;
  isLandscape: boolean;
  isTouch: boolean;
  keyboardHeight: number;
  keyboardOpen: boolean;
}

export function getRuntimePlatform(): RuntimePlatform {
  if (typeof window !== 'undefined') {
    try {
      if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android') {
        return 'android';
      }
      if (Capacitor.isNativePlatform()) {
        return 'android';
      }
    } catch {
      // Fallback when running in Node/Vitest or plain browser
    }
    const desktop = (window as unknown as { novelforgeDesktop?: unknown }).novelforgeDesktop;
    if (desktop) {
      return 'electron';
    }
  }
  return 'web';
}

export function isAndroidNative(): boolean {
  return getRuntimePlatform() === 'android';
}

export function isElectronDesktop(): boolean {
  return getRuntimePlatform() === 'electron';
}

export function isTouchPrimary(): boolean {
  if (isAndroidNative()) return true;
  if (typeof window === 'undefined') return false;
  try {
    if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) {
      return true;
    }
    return 'ontouchstart' in window || (navigator.maxTouchPoints ?? 0) > 0;
  } catch {
    return false;
  }
}

export function computeViewportProfile(
  width: number,
  height: number,
  keyboardHeight: number,
  platform: RuntimePlatform = getRuntimePlatform(),
  touch: boolean = isTouchPrimary()
): ViewportProfile {
  const isPhone = width < 768;
  const isTablet = width >= 768 && width < 1080;
  const isLandscape = width > height;
  // Use mobile touch chrome on phones, and on Android tablets below 1024px wide
  const isMobileLayout = isPhone || (platform === 'android' && width < 1024);
  return {
    platform,
    width,
    height,
    isPhone,
    isTablet,
    isMobileLayout,
    isLandscape,
    isTouch: touch,
    keyboardHeight: Math.max(0, Math.round(keyboardHeight)),
    keyboardOpen: keyboardHeight > 80,
  };
}

export function useViewportProfile(): ViewportProfile {
  const [profile, setProfile] = useState<ViewportProfile>(() => {
    const w = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const h = typeof window !== 'undefined' ? window.innerHeight : 800;
    return computeViewportProfile(w, h, 0);
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let nativeKbHeight = 0;

    const update = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      let vvKb = 0;
      if (window.visualViewport) {
        const diff = h - window.visualViewport.height - window.visualViewport.offsetTop;
        if (diff > 90) vvKb = diff;
      }
      const effectiveKb = Math.max(nativeKbHeight, vvKb);
      document.documentElement.style.setProperty('--nf-kb-height', `${Math.round(effectiveKb)}px`);
      document.documentElement.dataset.nfKeyboardOpen = effectiveKb > 80 ? '1' : '0';
      setProfile(computeViewportProfile(w, h, effectiveKb));
    };

    update();
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    window.visualViewport?.addEventListener('resize', update);

    let kbShowRemove: (() => void) | null = null;
    let kbHideRemove: (() => void) | null = null;

    if (isAndroidNative()) {
      import('@capacitor/keyboard')
        .then(async ({ Keyboard }) => {
          const h1 = await Keyboard.addListener('keyboardWillShow', (info) => {
            nativeKbHeight = info.keyboardHeight || 0;
            update();
          });
          const h2 = await Keyboard.addListener('keyboardDidShow', (info) => {
            nativeKbHeight = info.keyboardHeight || 0;
            update();
          });
          const h3 = await Keyboard.addListener('keyboardWillHide', () => {
            nativeKbHeight = 0;
            update();
          });
          const h4 = await Keyboard.addListener('keyboardDidHide', () => {
            nativeKbHeight = 0;
            update();
          });
          kbShowRemove = () => {
            h1.remove().catch(() => {});
            h2.remove().catch(() => {});
          };
          kbHideRemove = () => {
            h3.remove().catch(() => {});
            h4.remove().catch(() => {});
          };
        })
        .catch(() => {});
    }

    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
      window.visualViewport?.removeEventListener('resize', update);
      kbShowRemove?.();
      kbHideRemove?.();
    };
  }, []);

  return profile;
}
