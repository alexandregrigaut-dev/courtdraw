import { useEffect, useState } from 'react';
import { useI18n } from '../i18n';
import { go } from '../router';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
}

// Captured as early as possible: Chrome fires it once, often before this screen mounts.
let deferred: BeforeInstallPromptEvent | null = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferred = e as BeforeInstallPromptEvent;
});

export function Help() {
  const { t } = useI18n();
  const [canInstall, setCanInstall] = useState(!!deferred);
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  useEffect(() => {
    const on = () => setCanInstall(true);
    window.addEventListener('beforeinstallprompt', on);
    return () => window.removeEventListener('beforeinstallprompt', on);
  }, []);

  const install = async () => {
    if (!deferred) return;
    await deferred.prompt();
    deferred = null;
    setCanInstall(false);
  };

  const ios = (
    <section className="card help-card" key="ios">
      <h2>{t.iphone}</h2>
      <ol>{t.iphoneSteps.map((s) => <li key={s}>{s}</li>)}</ol>
    </section>
  );
  const android = (
    <section className="card help-card" key="android">
      <h2>{t.android}</h2>
      <ol>{t.androidSteps.map((s) => <li key={s}>{s}</li>)}</ol>
      {canInstall && (
        <button className="btn btn-primary btn-xl" onClick={install}>{t.installNow}</button>
      )}
    </section>
  );

  return (
    <main className="screen help">
      <header className="topbar">
        <button className="btn btn-ghost" onClick={() => go('/')}>← {t.back}</button>
        <h1 className="topbar-title">{t.helpTitle}</h1>
        <span className="topbar-spacer" />
      </header>
      <p className="muted">{t.helpIntro}</p>
      {isIOS ? [ios, android] : [android, ios]}
      <section className="card help-card">
        <h2>{t.dataTitle}</h2>
        <p className="muted">{t.dataText}</p>
      </section>
    </main>
  );
}
