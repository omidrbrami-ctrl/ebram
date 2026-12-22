import { useCallback, useEffect, useState } from 'react';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

// Capture beforeinstallprompt early at module evaluation so fast browser signals are never lost
let cachedPromptEvent: BeforeInstallPromptEvent | null = null;
const promptSubscribers = new Set<(ev: BeforeInstallPromptEvent | null) => void>();

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    cachedPromptEvent = e as BeforeInstallPromptEvent;
    for (const fn of promptSubscribers) fn(cachedPromptEvent);
  });
  window.addEventListener('appinstalled', () => {
    cachedPromptEvent = null;
    for (const fn of promptSubscribers) fn(null);
  });
}

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(
    () => cachedPromptEvent,
  );
  const [isInstalled, setIsInstalled] = useState<boolean>(detectStandalone);
  const [isIOS, setIsIOS] = useState(false);
  const [isWindows, setIsWindows] = useState(false);
  const [isEmbeddedFrame, setIsEmbeddedFrame] = useState(false);

  useEffect(() => {
    setIsInstalled(detectStandalone());

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));
    setIsWindows(/windows|win32|win64/.test(ua));
    try {
      setIsEmbeddedFrame(window.self !== window.top);
    } catch {
      setIsEmbeddedFrame(true);
    }

    const onPromptChange = (ev: BeforeInstallPromptEvent | null) => {
      setDeferredPrompt(ev);
    };
    promptSubscribers.add(onPromptChange);
    if (cachedPromptEvent) setDeferredPrompt(cachedPromptEvent);

    const onAppInstalled = () => {
      cachedPromptEvent = null;
      setDeferredPrompt(null);
      setIsInstalled(true);
    };
    const mq = window.matchMedia?.('(display-mode: standalone)');
    const onDisplayChange = () => setIsInstalled(detectStandalone());

    window.addEventListener('appinstalled', onAppInstalled);
    mq?.addEventListener?.('change', onDisplayChange);

    return () => {
      promptSubscribers.delete(onPromptChange);
      window.removeEventListener('appinstalled', onAppInstalled);
      mq?.removeEventListener?.('change', onDisplayChange);
    };
  }, []);

  const install = useCallback(async () => {
    const ev = deferredPrompt ?? cachedPromptEvent;
    if (!ev) return false;
    await ev.prompt();
    const { outcome } = await ev.userChoice;
    if (outcome === 'accepted') {
      cachedPromptEvent = null;
      setDeferredPrompt(null);
      setIsInstalled(true);
      return true;
    }
    return false;
  }, [deferredPrompt]);

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled,
    isIOS,
    isWindows,
    isEmbeddedFrame,
    install,
  };
}

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOnline;
}
