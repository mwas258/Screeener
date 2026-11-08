import { useEffect, useState } from 'react';
import { Download, Share, X } from 'lucide-react';

// Chrome/Edge/Samsung Internet fire this when the site qualifies as an installable app.
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

// Always download from the clean public address, never from a long auto-generated deployment URL
// (those expose the project and account names in Chrome's download warning).
const PUBLIC_SITE = 'https://screeneri.vercel.app';
const APK_URL = (/^(localhost|127\.)/.test(location.hostname) ? '' : PUBLIC_SITE) + '/downloads/arbitrage-finder.apk';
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
  const [apk, setApk] = useState<{ sizeBytes?: number } | null>(null);
  const [showSteps, setShowSteps] = useState(false);

  useEffect(() => {
    if (isStandalone() || recentlyDismissed()) return;

    const ua = navigator.userAgent;
    const isIos = /iPad|iPhone|iPod/.test(ua) || (ua.includes('Mac') && 'ontouchend' in document);
    const isAndroid = /Android/i.test(ua);
    // On Android we offer the real app (APK) instead of Chrome's "install" shortcut, once a build has been published.
    if (isAndroid) {
      fetch('/downloads/version.json', { cache: 'no-store' })
        .then(r => (r.ok ? r.json() : null))
        .then(v => {
          if (v) {
            setApk(v);
            setHidden(false);
          }
        })
        .catch(() => undefined);
    }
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

  if (hidden || (!apk && !deferred && !showIos)) return null;

  return (
    <div
      role="dialog"
      aria-label="Install Arbitrage Finder"
      className="fixed inset-x-3 bottom-3 z-[100] mx-auto max-w-md rounded-2xl border border-[color:var(--color-gold)]/35 bg-[color:var(--color-secondary-bg)]/95 backdrop-blur-xl shadow-2xl shadow-[color:var(--color-shadow-strong)] p-3.5 flex flex-wrap items-center gap-3"
      style={{ paddingBottom: 'max(0.875rem, env(safe-area-inset-bottom))' }}
    >
      <img src="/icons/icon-192.png" alt="" className="w-11 h-11 rounded-xl shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold text-[color:var(--color-primary-text)] leading-tight">Get the Arbitrage Finder app</p>
        {apk ? (
          <p className="text-xs text-[color:var(--color-secondary-text)] mt-0.5">
            Android app{apk.sizeBytes ? ` · ${(apk.sizeBytes / 1048576).toFixed(0)} MB` : ''}.{' '}
            <button type="button" onClick={() => setShowSteps(v => !v)} className="underline text-[color:var(--color-gold-text)]">
              How to install
            </button>
          </p>
        ) : deferred ? (
          <p className="text-xs text-[color:var(--color-secondary-text)] mt-0.5">Install it on your phone for one-tap access, full screen.</p>
        ) : (
          <p className="text-xs text-[color:var(--color-secondary-text)] mt-0.5">
            Tap <Share className="inline w-3.5 h-3.5 -mt-0.5 text-[color:var(--color-gold-text)]" /> Share, then <b className="text-[color:var(--color-primary-text)]">Add to Home Screen</b>.
          </p>
        )}
      </div>
      {apk && (
        <a
          href={APK_URL}
          download="arbitrage-finder.apk"
          onClick={() => setShowSteps(true)}
          className="shrink-0 inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-[color:var(--color-gold)] hover:bg-[color:var(--color-pressed-gold)] text-[color:var(--color-on-gold)] text-sm font-bold"
        >
          <Download className="w-4 h-4" /> Download
        </a>
      )}
      {!apk && deferred && (
        <button
          onClick={install}
          className="shrink-0 inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-[color:var(--color-gold)] hover:bg-[color:var(--color-pressed-gold)] text-[color:var(--color-on-gold)] text-sm font-bold"
        >
          <Download className="w-4 h-4" /> Install
        </button>
      )}
      <button onClick={dismiss} aria-label="Dismiss" className="shrink-0 p-1.5 text-[color:var(--color-disabled-text)] hover:text-[color:var(--color-primary-text)]">
        <X className="w-4 h-4" />
      </button>
      {apk && showSteps && (
        <ol className="basis-full text-xs text-[color:var(--color-secondary-text)] list-decimal pl-5 space-y-1 pt-1">
          <li>Wait for the download to finish, then open the <b className="text-[color:var(--color-primary-text)]">Files</b> app (or tap the download notification).</li>
          <li>Open <b className="text-[color:var(--color-primary-text)]">Downloads</b> and tap <b className="text-[color:var(--color-primary-text)]">arbitrage-finder.apk</b>.</li>
          <li>If asked, allow <b className="text-[color:var(--color-primary-text)]">Install unknown apps</b> for Chrome or Files, go back, and tap <b className="text-[color:var(--color-primary-text)]">Install</b>.</li>
          <li>If Play Protect warns about an unknown developer, choose <b className="text-[color:var(--color-primary-text)]">Install anyway</b>. The app is not on the Play Store.</li>
        </ol>
      )}
    </div>
  );
}
