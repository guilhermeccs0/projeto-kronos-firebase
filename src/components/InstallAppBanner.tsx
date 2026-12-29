import React, { useEffect, useState } from 'react';
import { Download, PlusSquare, Share, Smartphone, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const DISMISS_KEY = 'kronos_pwa_install_dismissed';

function isStandaloneMode(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

function isIosDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent.toLowerCase();
  const isIphoneOrIpad = /iphone|ipad|ipod/.test(ua);
  const isIpadOs = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  return isIphoneOrIpad || isIpadOs;
}

export const InstallAppBanner: React.FC = () => {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showIosBanner, setShowIosBanner] = useState(false);
  const [showIosGuide, setShowIosGuide] = useState(false);
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    if (isStandaloneMode()) return;

    const wasDismissed = localStorage.getItem(DISMISS_KEY) === '1';
    if (wasDismissed) return;

    setDismissed(false);

    if (isIosDevice()) {
      setShowIosBanner(true);
      return;
    }

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleInstalled = () => {
      setDeferredPrompt(null);
      setDismissed(true);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

  const handleDismiss = () => {
    localStorage.setItem(DISMISS_KEY, '1');
    setDismissed(true);
    setShowIosGuide(false);
  };

  const handleAndroidInstall = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setDeferredPrompt(null);
      setDismissed(true);
    }
  };

  if (dismissed || (!deferredPrompt && !showIosBanner)) {
    return null;
  }

  return (
    <>
      <div className="fixed bottom-3 left-3 right-3 sm:left-auto sm:right-4 sm:w-96 z-40 pb-[env(safe-area-inset-bottom)]">
        <div className="bg-[#0B1E3D] text-white rounded-2xl border border-white/15 shadow-2xl shadow-slate-950/40 p-3.5 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-600/30 border border-blue-400/30 flex items-center justify-center shrink-0">
            <Smartphone className="w-5 h-5 text-sky-300" />
          </div>

          <div className="min-w-0 flex-1">
            <p className="text-xs font-extrabold tracking-wide text-white">Instalar app Kronos</p>
            <p className="text-[11px] text-blue-200/85 leading-snug mt-0.5">
              {showIosBanner
                ? 'Adicione à Tela de Início para abrir em tela cheia.'
                : 'Acesse direto da tela inicial como aplicativo.'}
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {showIosBanner ? (
              <button
                type="button"
                onClick={() => setShowIosGuide(true)}
                className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition"
              >
                Como instalar
              </button>
            ) : (
              <button
                type="button"
                onClick={handleAndroidInstall}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition"
              >
                <Download className="w-3.5 h-3.5" />
                Instalar
              </button>
            )}
            <button
              type="button"
              onClick={handleDismiss}
              aria-label="Fechar aviso"
              className="p-1.5 rounded-lg text-blue-200/70 hover:text-white hover:bg-white/10 transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Modal passo a passo iOS (Safari) */}
      {showIosGuide && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm border border-slate-200 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-blue-50 text-blue-600">
                  <Smartphone className="w-4 h-4" />
                </div>
                <h3 className="font-bold text-slate-900 text-sm">Instalar no iPhone / iPad</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowIosGuide(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-3.5 text-sm text-slate-700">
              <div className="flex items-start gap-3">
                <span className="w-6 h-6 rounded-full bg-blue-600 text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                  1
                </span>
                <p className="text-xs leading-relaxed">
                  No <strong>Safari</strong>, toque no botão{' '}
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 font-semibold text-slate-900">
                    <Share className="w-3.5 h-3.5 text-blue-600" /> Compartilhar
                  </span>{' '}
                  na barra inferior da tela.
                </p>
              </div>

              <div className="flex items-start gap-3">
                <span className="w-6 h-6 rounded-full bg-blue-600 text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                  2
                </span>
                <p className="text-xs leading-relaxed">
                  Role para baixo e toque em{' '}
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 font-semibold text-slate-900">
                    <PlusSquare className="w-3.5 h-3.5 text-blue-600" /> Adicionar à Tela de Início
                  </span>{' '}
                  e depois em <strong>Adicionar</strong>.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setShowIosGuide(false)}
                className="w-full mt-2 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition"
              >
                Entendi
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
