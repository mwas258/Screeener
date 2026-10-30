import { useEffect, useState } from 'react';
import { Download, Share, X } from 'lucide-react';

// Chrome/Edge/Samsung Internet fire this when the site qualifies as an installable app.
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const DISMISS_KEY = 'afp_install_dismissed_at';
const DISMISS_DAYS = 7;

function recentlyDismissed(): boolean {
  try {
    const at = Number(localStorage.getItem(DISMISS_KEY) || 0);
    return Date.now() - at < DISMISS_DAYS * 86_400_000;
  } catch {
    return false;
  }
}

function isStandalone(): boolean {
  return window.matchMedia?.('(display-mode: standalone)').matches || (navigator as any).standalone === true;
}

/** "Install app" banner: one tap on Android/desktop Chrome, Add-to-Home-Screen steps on iPhone/iPad Safari. */
export default function InstallApp() {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [showIos, setShowIos] = useState(false);
  const [hidden, setHidden] = useState(true);

  useEffect(() => {
    if (isStandalone() || recentlyDismissed()) return;

    const ua = navigator.userAgent;
    const isIos = /iPad|iPhone|iPod/.test(ua) || (ua.includes('Mac') && 'ontouchend' in document);
    const isSafari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
    if (isIos && isSafari) {
      setShowIos(true);
      setHidden(false);
    }

    const onPrompt = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
      setHidden(false);
    };
    const onInstalled = () => {
      setDeferred(null);
      setHidden(true);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const dismiss = () => {
    setHidden(true);
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      /* private mode: the banner just returns next visit */
    }
  };

  const install = async () => {
    if (!deferred) return;
    await deferred.prompt();
    const { outcome } = await deferred.userChoice;
    setDeferred(null);
    if (outcome === 'accepted') setHidden(true);
    else dismiss();
  };

  if (hidden || (!deferred && !showIos)) return null;

  return (
    <div
      role="dialog"
      aria-label="Install Arbitrage Finder Pro"
      className="fixed inset-x-3 bottom-3 z-[100] mx-auto max-w-md rounded-2xl border border-[#F5C542]/35 bg-[#111722]/90 backdrop-blur-xl shadow-2xl shadow-black/50 p-3.5 flex items-center gap-3"
      style={{ paddingBottom: 'max(0.875rem, env(safe-area-inset-bottom))' }}
    >
      <img src="/icons/icon-192.png" alt="" className="w-11 h-11 rounded-xl shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold text-[#F5F7FA] leading-tight">Get the Arbitrage Finder Pro app</p>
        {deferred ? (
          <p className="text-xs text-[#A4ADBC] mt-0.5">Install it on your phone for one-tap access, full screen.</p>
        ) : (
          <p className="text-xs text-[#A4ADBC] mt-0.5">
            Tap <Share className="inline w-3.5 h-3.5 -mt-0.5 text-[#F5C542]" /> Share, then <b className="text-[#F5F7FA]">Add to Home Screen</b>.
          </p>
        )}
      </div>
      {deferred && (
        <button
          onClick={install}
          className="shrink-0 inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-[#F5C542] hover:bg-[#DDAE2E] text-[#0B0E14] text-sm font-bold"
        >
          <Download className="w-4 h-4" /> Install
        </button>
      )}
      <button onClick={dismiss} aria-label="Dismiss" className="shrink-0 p-1.5 text-[#707B8D] hover:text-[#F5F7FA]">
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}
