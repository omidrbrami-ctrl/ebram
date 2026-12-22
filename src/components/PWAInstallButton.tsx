import { useState } from 'react';
import { Download, Monitor, Smartphone, WifiOff, X } from 'lucide-react';
import { useI18n } from '../i18n';
import { useStore } from '../store/useStore';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';
import { useBodyScrollLock, useEscapeKey } from './MotionPrimitives';

export function PWAInstallButton({
  variant = 'topbar',
  onTriggered,
}: {
  variant?: 'topbar' | 'drawer' | 'footer';
  onTriggered?: () => void;
}) {
  const { t } = useI18n();
  const { pushToast } = useStore();
  const { isInstallable, isInstalled, isIOS, isWindows, isEmbeddedFrame, install } =
    usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  useEscapeKey(showGuide, () => setShowGuide(false));
  useBodyScrollLock(showGuide);

  // Never show install trigger when already running inside standalone installed desktop/mobile app
  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) {
        onTriggered?.();
        pushToast({
          tone: 'ok',
          message: t(
            'Arsenal app installed on your device.',
            'اپلیکیشن آرسنال با موفقیت روی دستگاه شما نصب شد.',
          ),
        });
      }
      return;
    }
    setShowGuide(true);
  };

  const buttonClass =
    variant === 'topbar'
      ? 'inline-flex items-center gap-1.5 px-2 py-0.5 border border-[#C8102E]/70 bg-[#C8102E]/15 hover:bg-[#C8102E] text-white transition-colors whitespace-nowrap font-medium text-[11px] cursor-pointer'
      : variant === 'drawer'
      ? 'py-3.5 text-start text-base text-[#F0566F] hover:text-white flex items-center gap-2.5 cursor-pointer'
      : 'inline-flex items-center gap-1.5 underline underline-offset-4 text-[#F0566F] hover:text-white transition-colors cursor-pointer';

  const buttonLabel =
    variant === 'topbar'
      ? t('Install App', 'نصب اپ')
      : variant === 'drawer'
      ? t('Install App (Windows / Mobile)', 'نصب اپ ویندوز (Install App)')
      : t('Install App', 'نصب اپ ویندوز (Install App)');

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        title={t('Install Arsenal on Windows or Mobile', 'نصب نسخه ویندوز و موبایل آرسنال')}
        aria-label={t('Install App', 'نصب اپ ویندوز آرسنال')}
        className={buttonClass}
      >
        <Download className={variant === 'drawer' ? 'w-4 h-4 shrink-0' : 'w-3.5 h-3.5 shrink-0'} />
        <span>{buttonLabel}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-guide-title"
        >
          <div
            className="ars-fade-in fixed inset-0 bg-black/75"
            onClick={() => setShowGuide(false)}
          />
          <div className="ars-slide-up relative z-10 w-full max-w-md bg-[#0A0B0D] text-white border border-white/15 p-6 shadow-2xl space-y-5">
            <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
              <div className="space-y-1">
                <p className="text-[11px] font-mono-num uppercase tracking-[0.14em] text-[#F0566F]">
                  {t('Windows & Mobile App', 'نسخه قابل نصب ویندوز و موبایل')}
                </p>
                <h3 id="pwa-guide-title" className="text-lg font-bold text-white">
                  {t('Install Arsenal App', 'نصب اپلیکیشن ویندوز آرسنال')}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label={t('Close', 'بستن')}
                className="w-8 h-8 flex items-center justify-center text-[#A4A9B3] hover:text-white transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isEmbeddedFrame && (
              <div className="border border-[#C8102E]/45 bg-[#C8102E]/10 px-3.5 py-2.5 text-xs text-[#F5D0D6] leading-relaxed">
                {t(
                  'You are viewing inside an embedded preview frame. Open the site URL directly in Chrome or Edge on Windows for one-click app installation.',
                  'در حال مشاهده داخل پیش‌نمایش هستید. برای نصب مستقیم یک‌کلیکی روی ویندوز، آدرس سایت را مستقیماً در مرورگر Chrome یا Edge باز کنید.',
                )}
              </div>
            )}

            <div className="space-y-4 text-xs leading-relaxed text-[#D0D4DC]">
              {!isIOS && (
                <div className="border border-white/12 bg-white/[0.03] p-4 space-y-2">
                  <div className="flex items-center gap-2 text-white font-semibold">
                    <Monitor className="w-4 h-4 text-[#F0566F]" />
                    <span>
                      {isWindows
                        ? t('Windows Desktop (Chrome / Edge)', 'ویندوز (مرورگر Chrome یا Edge)')
                        : t('Desktop (Chrome / Edge)', 'نسخه دسکتاپ و ویندوز (Chrome / Edge)')}
                    </span>
                  </div>
                  <ol className="space-y-1.5 list-decimal list-inside text-[#B4B8C0]">
                    <li>
                      {t(
                        'Click the Install App icon in the browser address bar (top right).',
                        'روی آیکون نصب (Install) در نوار آدرس بالای مرورگر کلیک کنید.',
                      )}
                    </li>
                    <li>
                      {t(
                        'Or open Menu (⋮) → Cast, save, and share (or Apps) → Install Arsenal.',
                        'یا منوی سه‌نقطه (⋮) ← بخش Apps / Save & Share ← گزینه Install Arsenal را بزنید تا آیکون برنامه روی دسکتاپ و منوی استارت ویندوز ساخته شود.',
                      )}
                    </li>
                  </ol>
                </div>
              )}

              <div className="border border-white/12 bg-white/[0.03] p-4 space-y-2">
                <div className="flex items-center gap-2 text-white font-semibold">
                  <Smartphone className="w-4 h-4 text-[#F0566F]" />
                  <span>{t('iPhone / iPad / Android', 'آیفون، آیپد و اندروید')}</span>
                </div>
                <p className="text-[#B4B8C0]">
                  {isIOS
                    ? t(
                        'Tap the Share button in Safari, then choose "Add to Home Screen".',
                        'در مرورگر Safari دکمه Share را بزنید و گزینه «Add to Home Screen» را انتخاب کنید.',
                      )
                    : t(
                        'In Safari (iOS) tap Share → Add to Home Screen, or in Chrome (Android) tap ⋮ → Install app.',
                        'در آیفون (Safari) دکمه Share و سپس «Add to Home Screen» و در اندروید (Chrome) منوی ⋮ و «Install app» را انتخاب کنید.',
                      )}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full py-2.5 text-xs font-medium bg-[#C8102E] hover:bg-[#A20C24] text-white transition-colors cursor-pointer"
            >
              {t('Got it', 'متوجه شدم')}
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export function OfflineIndicator() {
  const { t } = useI18n();
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 start-4 z-50 flex items-center gap-2 bg-[#111214] border border-[#F0566F] px-3.5 py-2 text-xs font-medium text-white shadow-lg"
    >
      <WifiOff className="w-3.5 h-3.5 text-[#F0566F] shrink-0" />
      <span>{t('Offline Mode — Cached app data active.', 'حالت آفلاین — استفاده از نسخه کش‌شده اپ')}</span>
    </div>
  );
}
