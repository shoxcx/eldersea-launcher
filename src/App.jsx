import { useState, useEffect, useRef } from 'react';
import {
  X,
  Lightbulb,
  RefreshCw,
  AlertTriangle,
  CheckCircle,
  Zap,
  Shield,
  Clock,
  Calendar,
  Info,
  Download
} from 'lucide-react';
import TopBar from './components/TopBar';
import HomeView from './views/HomeView';
import ScreenshotsView from './views/ScreenshotsView';
import ImageHostingView from './views/ImageHostingView';
import ShopView from './views/ShopView';
import ProfileView from './views/ProfileView';
import FriendsView from './views/FriendsView';
import AuthModal from './components/AuthModal';
import SettingsModal from './components/SettingsModal';
import CrashModal from './components/CrashModal';
import SeasonalOverlay from './components/SeasonalOverlay';
import LaunchSplash from './components/LaunchSplash';
import { useAuthStore, useSettingsStore } from './store/useStore';
import { firebaseService } from './services/firebase';
import { translations } from './translations';

function App() {
  const { isLoggedIn, user, updateUser } = useAuthStore();
  const { launchOnStartup, backgroundMode, showConsole, language } = useSettingsStore();
  const [activeTab, setActiveTab] = useState('home');
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [showSplash, setShowSplash] = useState(true);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [fullscreenImage, setFullscreenImage] = useState(null);
  const [activeChatFriend, setActiveChatFriend] = useState(null);
  const [crashData, setCrashData] = useState(null);
  const [elderAlert, setElderAlert] = useState(null);
  const [selectedNews, setSelectedNews] = useState(null);

  const [inspectedUser, setInspectedUser] = useState(null);
  const [inspectedUserDetails, setInspectedUserDetails] = useState(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 5000);
    return () => clearInterval(timer);
  }, []);

  const getStatusColor = (userObjOrLastActive) => {
    if (!userObjOrLastActive) return { bg: 'rgba(255,255,255,0.35)', glow: 'none' };
    if (typeof userObjOrLastActive === 'boolean') {
      return userObjOrLastActive
        ? { bg: '#34d399', glow: '0 0 8px rgba(52, 211, 153, 0.7)' }
        : { bg: 'rgba(255,255,255,0.35)', glow: 'none' };
    }
    if (typeof userObjOrLastActive === 'object') {
      const isRecent = userObjOrLastActive.lastActive
        ? Math.abs(nowMs - new Date(userObjOrLastActive.lastActive).getTime()) < 65000
        : false;
      const isOnline = Boolean(
        (userObjOrLastActive.isOnline === true ||
          userObjOrLastActive.isOnline === 1 ||
          userObjOrLastActive.isOnline === '1') &&
          isRecent
      );
      return isOnline
        ? { bg: '#34d399', glow: '0 0 8px rgba(52, 211, 153, 0.7)' }
        : { bg: 'rgba(255,255,255,0.35)', glow: 'none' };
    }
    const diff = Math.abs(nowMs - new Date(userObjOrLastActive).getTime()) / 1000;
    return diff <= 65
      ? { bg: '#34d399', glow: '0 0 8px rgba(52, 211, 153, 0.7)' }
      : { bg: 'rgba(255,255,255,0.35)', glow: 'none' };
  };

  const formatLastActive = (dateStr, lang) => {
    const t = translations[lang] || translations['fr'];
    if (!dateStr) return t.offline;
    const diff = (nowMs - new Date(dateStr).getTime()) / 1000 / 60;
    if (diff <= 3) return t.online_launcher;
    try {
      const d = new Date(dateStr);
      return d.toLocaleString(lang === 'en' ? 'en-US' : 'fr-FR', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch {
      return t.offline;
    }
  };

  useEffect(() => {
    if (!inspectedUser) {
      return undefined;
    }

    let isMounted = true;
    const fetchInspectedUser = async () => {
      try {
        const res = await fetch(`https://eldersea.tekao.fr/api/users?t=${Date.now()}`, {
          cache: 'no-store'
        });
        if (res.ok && isMounted) {
          const users = await res.json();
          const found = users.find(
            (u) => u.pseudo && u.pseudo.toLowerCase() === inspectedUser.toLowerCase()
          );
          if (found) {
            setInspectedUserDetails(found);
          } else {
            setInspectedUserDetails({
              pseudo: inspectedUser,
              rank: 'Joueur',
              isOnline: false,
              lastActive: null,
              createdAt: null
            });
          }
        }
      } catch {
        if (isMounted) {
          setInspectedUserDetails({
            pseudo: inspectedUser,
            rank: 'Joueur',
            isOnline: false,
            lastActive: null,
            createdAt: null
          });
        }
      }
    };

    fetchInspectedUser();
    return () => {
      isMounted = false;
    };
  }, [inspectedUser]);

  useEffect(() => {
    if (!isLoggedIn || !user?.pseudo) return;
    let resolvedUserId = null;

    const pingStatus = async () => {
      const currentUser = useAuthStore.getState().user;
      const pseudo = typeof currentUser === 'string' ? currentUser : currentUser?.pseudo;
      if (!pseudo) return;
      try {
        const found = await firebaseService.syncAndFetchLiveUser(pseudo);
        if (found) {
          resolvedUserId = found.id;
          if (
            found.rank !== currentUser?.rank ||
            found.id !== currentUser?.id ||
            found.thallis !== currentUser?.thallis ||
            found.balance !== currentUser?.balance
          ) {
            updateUser({
              id: found.id,
              rank: found.rank,
              thallis: found.thallis ?? 0,
              balance: found.balance ?? 0,
              isPremium: found.isPremium,
              isAdmin: found.isAdmin,
              createdAt: found.createdAt || currentUser?.createdAt
            });
          }
          if (window.ipcRenderer) {
            window.ipcRenderer.send('sync-active-user', { pseudo, id: found.id });
          }
          await fetch(`https://eldersea.tekao.fr/api/users/${found.id}/online`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ isOnline: true })
          });
          await fetch(
            `https://eldersea.tekao.fr/api/shop/deliver-pending?pseudo=${encodeURIComponent(pseudo)}`
          ).catch(() => {});
        }
      } catch (err) {
        console.error('Failed to ping status:', err);
      }
    };

    pingStatus();
    const interval = setInterval(pingStatus, 15000);

    const handleBeforeUnload = () => {
      if (resolvedUserId) {
        try {
          fetch(`https://eldersea.tekao.fr/api/users/${resolvedUserId}/online`, {
            method: 'PATCH',
            keepalive: true,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ isOnline: false })
          });
        } catch {
          // Ignore unload beacon errors
        }
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      clearInterval(interval);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      handleBeforeUnload();
    };
  }, [isLoggedIn, user?.pseudo, updateUser]);

  const [downloadInfo, setDownloadInfo] = useState(null);
  const downloadTracker = useRef({
    sessionStartTime: null,
    currentProgress: 0,
    smoothRemaining: null,
    lastFileBytes: 0,
    lastByteTick: null
  });

  const [updateState, setUpdateState] = useState(null);

  useEffect(() => {
    window.ipcRenderer?.send('set-launch-on-startup', launchOnStartup);
  }, [launchOnStartup]);

  useEffect(() => {
    window.ipcRenderer?.send('set-background-mode', backgroundMode);
  }, [backgroundMode]);

  useEffect(() => {
    window.ipcRenderer?.send('set-show-console', showConsole);
  }, [showConsole]);

  const effectiveTab =
    activeTab === 'mods' || (!isLoggedIn && (activeTab === 'friends' || activeTab === 'profile'))
      ? 'home'
      : activeTab;

  const activeInspectedDetails =
    inspectedUser &&
    inspectedUserDetails?.pseudo?.toLowerCase() === inspectedUser.toLowerCase()
      ? inspectedUserDetails
      : null;

  useEffect(() => {
    if (window.ipcRenderer) {
      let lastUpdate = 0;
      let updateTimeout = null;
      let pendingData = null;

      const updateStateNow = (data) => {
        const now = Date.now();
        lastUpdate = now;
        const tracker = downloadTracker.current;

        let progress = 0;
        if (data.total && data.total > 0) {
          progress = Math.min(100, Math.round((data.task / data.total) * 100));
        }

        if (!tracker.sessionStartTime || data.type === 'finished' || progress >= 100) {
          if (progress < 100 && data.type !== 'finished') {
            tracker.sessionStartTime = now;
            tracker.currentProgress = progress;
            tracker.smoothRemaining = null;
          }
        }

        tracker.currentProgress = Math.max(tracker.currentProgress || 0, progress);

        let remainingText = '';
        if (tracker.sessionStartTime && tracker.currentProgress > 0 && tracker.currentProgress < 100) {
          const totalElapsed = Math.max(0.2, (now - tracker.sessionStartTime) / 1000);
          const estimatedTotalSeconds = totalElapsed / (tracker.currentProgress / 100);
          const rawRemaining = Math.max(0, estimatedTotalSeconds - totalElapsed);
          tracker.smoothRemaining =
            tracker.smoothRemaining === null
              ? rawRemaining
              : tracker.smoothRemaining * 0.7 + rawRemaining * 0.3;

          const rem = Math.max(1, Math.round(tracker.smoothRemaining));
          if (rem < 60) {
            remainingText = `~${rem}s`;
          } else {
            const mins = Math.floor(rem / 60);
            const secs = rem % 60;
            remainingText = `~${mins}m ${secs < 10 ? '0' : ''}${secs}s`;
          }
        } else if (progress >= 100 || data.type === 'finished') {
          remainingText = 'Terminé';
          tracker.sessionStartTime = null;
        } else {
          remainingText = 'Calcul...';
        }

        let currentSpeed = data.speed;
        if (!currentSpeed && data.fileCurrent && data.fileTotal) {
          const dt = (now - (tracker.lastByteTick || now)) / 1000;
          if (dt >= 0.4) {
            const deltaBytes = Math.max(0, data.fileCurrent - (tracker.lastFileBytes || 0));
            tracker.lastFileBytes = data.fileCurrent;
            tracker.lastByteTick = now;
            const bps = deltaBytes / dt;
            if (bps >= 1048576) currentSpeed = (bps / 1048576).toFixed(1) + ' Mo/s';
            else if (bps >= 1024) currentSpeed = Math.round(bps / 1024) + ' Ko/s';
          }
        }

        setDownloadInfo((prev) => ({
          type: data.type || prev?.type || '...',
          progress: progress > 0 ? progress : prev?.progress || 0,
          task: data.task || 0,
          total: data.total || 100,
          filename: data.filename || null,
          speed: currentSpeed || prev?.speed || null,
          bytesText: data.bytesText || prev?.bytesText || '0.0 Mo',
          remainingText
        }));

        if (data.type === 'finished') {
          setTimeout(() => setDownloadInfo(null), 3000);
        }
      };

      const handleProgress = (_, data) => {
        const now = Date.now();
        const isCritical =
          !data.task ||
          data.task === data.total ||
          data.type === 'finished' ||
          data.type === 'Décollage...' ||
          data.type === 'Extraction de Java...' ||
          data.type === 'Chargement Forge...';

        if (isCritical || now - lastUpdate >= 100) {
          if (updateTimeout) {
            clearTimeout(updateTimeout);
            updateTimeout = null;
          }
          pendingData = null;
          updateStateNow(data);
        } else {
          pendingData = data;
          if (!updateTimeout) {
            updateTimeout = setTimeout(() => {
              if (pendingData) {
                updateStateNow(pendingData);
                pendingData = null;
              }
              updateTimeout = null;
            }, 100);
          }
        }
      };

      const handleFinished = () => {
        setDownloadInfo({ type: 'Lancement réussi !', progress: 100, remainingText: 'Terminé' });
        setTimeout(() => setDownloadInfo(null), 3000);
      };

      const handleError = (_, msg) => {
        setDownloadInfo(null);
        if (typeof msg === 'object' && msg !== null) {
          setCrashData(msg);
        } else {
          setCrashData({
            title: 'Erreur de lancement',
            message: msg || "Une erreur est survenue lors de l'exécution du jeu.",
            logs: msg || 'Aucun log disponible.'
          });
        }
      };

      const handleGameCrashed = (_, data) => {
        setDownloadInfo(null);
        if (typeof data === 'object' && data !== null) {
          setCrashData(data);
        } else {
          setCrashData({ title: 'Crash du jeu', message: data, logs: data });
        }
      };

      window.ipcRenderer.on('launch-progress', handleProgress);
      window.ipcRenderer.on('launch-finished', handleFinished);
      window.ipcRenderer.on('launch-error', handleError);
      window.ipcRenderer.on('game-crashed', handleGameCrashed);
      window.ipcRenderer.on('hide-progress', () => setDownloadInfo(null));
      window.ipcRenderer.on('update-status', (_, data) => setUpdateState(data));
      window.ipcRenderer.on('show-toast', (_, toast) => {
        if (toast) {
          setElderAlert({
            title: toast.title || 'Notification ElderSea',
            message: toast.message || '',
            type: toast.type || 'info'
          });
        }
      });
      window.ipcRenderer.on('trigger-verify-files', () => setIsSettingsOpen(true));

      return () => {
        if (updateTimeout) clearTimeout(updateTimeout);
        window.ipcRenderer.removeAllListeners('launch-progress');
        window.ipcRenderer.removeAllListeners('launch-finished');
        window.ipcRenderer.removeAllListeners('launch-error');
        window.ipcRenderer.removeAllListeners('game-crashed');
        window.ipcRenderer.removeAllListeners('hide-progress');
        window.ipcRenderer.removeAllListeners('update-status');
        window.ipcRenderer.removeAllListeners('show-toast');
        window.ipcRenderer.removeAllListeners('trigger-verify-files');
      };
    }
  }, []);

  useEffect(() => {
    window.alert = (msg) => {
      const text = String(msg || '');
      const isErr =
        text.toLowerCase().includes('erreur') ||
        text.toLowerCase().includes('échec') ||
        text.toLowerCase().includes('impossible') ||
        text.toLowerCase().includes('interdit') ||
        text.toLowerCase().includes('invalide');
      setElderAlert({
        title: isErr ? 'Attention' : 'Information',
        message: text,
        type: isErr ? 'error' : 'info'
      });
    };

    window.showElderAlert = (message, type = 'info', title = null) => {
      setElderAlert({
        title:
          title ||
          (type === 'error' ? 'Erreur' : type === 'success' ? 'Succès' : 'Information'),
        message: String(message || ''),
        type
      });
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key !== 'Escape') return;
      if (fullscreenImage) setFullscreenImage(null);
      else if (elderAlert) setElderAlert(null);
      else if (selectedNews) setSelectedNews(null);
      else if (inspectedUser) setInspectedUser(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [fullscreenImage, elderAlert, selectedNews, inspectedUser]);

  const handleInstallUpdate = () => {
    window.ipcRenderer?.send('install-update');
  };

  return (
    <div
      className="app-container"
      onClick={() => {
        if (isProfileOpen) setIsProfileOpen(false);
      }}
    >
      <div className="bg-layer" />
      {effectiveTab === 'home' && <SeasonalOverlay />}
      {showSplash && <LaunchSplash onDone={() => setShowSplash(false)} />}

      <TopBar
        activeTab={effectiveTab}
        setActiveTab={setActiveTab}
        onOpenAuth={() => setIsAuthModalOpen(true)}
        onOpenSettings={() => setIsSettingsOpen(true)}
        isProfileOpen={isProfileOpen}
        onToggleProfile={() => setIsProfileOpen(!isProfileOpen)}
      />

      <main className="main-content">
        <div className="view-container fade-in" key={effectiveTab}>
          {effectiveTab === 'home' && (
            <HomeView
              onOpenAuth={() => setIsAuthModalOpen(true)}
              onOpenSettings={() => setIsSettingsOpen(true)}
              setSelectedNews={setSelectedNews}
              setActiveTab={setActiveTab}
              setActiveChatFriend={setActiveChatFriend}
            />
          )}
          {effectiveTab === 'screenshots' && (
            <ScreenshotsView setFullscreen={setFullscreenImage} setActiveTab={setActiveTab} />
          )}
          {effectiveTab === 'image-hosting' && (
            <ImageHostingView setFullscreen={setFullscreenImage} setActiveTab={setActiveTab} />
          )}
          {effectiveTab === 'shop' && <ShopView onOpenAuth={() => setIsAuthModalOpen(true)} />}
          {effectiveTab === 'profile' && <ProfileView onOpenAuth={() => setIsAuthModalOpen(true)} />}
          {effectiveTab === 'friends' && (
            <FriendsView
              setFullscreen={setFullscreenImage}
              activeChatFriend={activeChatFriend}
              setActiveChatFriend={setActiveChatFriend}
              onInspectUser={setInspectedUser}
            />
          )}
        </div>
      </main>

      {isAuthModalOpen && <AuthModal onClose={() => setIsAuthModalOpen(false)} />}
      {isSettingsOpen && <SettingsModal onClose={() => setIsSettingsOpen(false)} />}
      <CrashModal isOpen={!!crashData} data={crashData} onClose={() => setCrashData(null)} />

      {/* ── LIGHTBOX FULLSCREEN IMAGE ── */}
      {fullscreenImage && (
        <div
          className="modal-overlay"
          style={{ zIndex: 9999, cursor: 'zoom-out' }}
          onClick={() => setFullscreenImage(null)}
        >
          <img
            src={fullscreenImage}
            alt="Aperçu"
            style={{
              maxWidth: '90%',
              maxHeight: '90%',
              borderRadius: '20px',
              border: '1px solid rgba(255,255,255,0.2)',
              boxShadow: '0 30px 90px rgba(0,0,0,0.85)'
            }}
          />
        </div>
      )}

      {/* ── FLOATING DOWNLOAD / LAUNCH PROGRESS BUBBLE ── */}
      {downloadInfo && (
        <div
          className="smoked-glass-panel fade-in"
          style={{
            position: 'fixed',
            bottom: '22px',
            right: '22px',
            width: '326px',
            padding: '15px 18px',
            zIndex: 10000,
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
            background: 'rgba(15, 17, 22, 0.94)',
            borderColor: 'rgba(255, 255, 255, 0.2)',
            boxShadow: '0 22px 54px rgba(0, 0, 0, 0.72)'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
              <div
                style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: '10px',
                  background: 'rgba(255, 255, 255, 0.08)',
                  border: '1px solid rgba(255, 255, 255, 0.16)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0
                }}
              >
                {downloadInfo.type === 'launching' ||
                downloadInfo.type?.includes('Décollage') ||
                downloadInfo.type?.includes('Forge') ? (
                  <Zap size={15} color="#ffffff" />
                ) : (
                  <Download size={15} color="#ffffff" />
                )}
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: '12.5px', fontWeight: 600, color: '#ffffff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {downloadInfo.type === 'launching' ? 'Lancement du jeu' : 'Préparation des fichiers'}
                </div>
                <div style={{ fontSize: '11px', color: 'rgba(255,255,255,0.52)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {downloadInfo.filename
                    ? downloadInfo.filename.includes('/')
                      ? downloadInfo.filename.split('/').pop()
                      : downloadInfo.filename
                    : downloadInfo.type}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
              {downloadInfo.speed && downloadInfo.speed !== '0 Ko/s' && downloadInfo.speed !== '—' && (
                <span
                  className="font-mono-tech"
                  style={{
                    fontSize: '10.5px',
                    fontWeight: 600,
                    color: '#34d399',
                    background: 'rgba(52, 211, 153, 0.12)',
                    border: '1px solid rgba(52, 211, 153, 0.28)',
                    padding: '2px 7px',
                    borderRadius: '999px'
                  }}
                >
                  {downloadInfo.speed}
                </span>
              )}
              <span className="font-mono-tech" style={{ fontSize: '12.5px', fontWeight: 700, color: '#ffffff' }}>
                {downloadInfo.progress}%
              </span>
            </div>
          </div>

          <div
            style={{
              height: '5px',
              width: '100%',
              background: 'rgba(255, 255, 255, 0.1)',
              borderRadius: '999px',
              overflow: 'hidden'
            }}
          >
            <div
              className="progress-bar-animated"
              style={{
                height: '100%',
                width: `${downloadInfo.progress}%`,
                borderRadius: '999px',
                transition: 'width 0.2s cubic-bezier(0.22, 1, 0.36, 1)'
              }}
            />
          </div>

          <div
            className="font-mono-tech"
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              fontSize: '10.5px',
              color: 'rgba(255, 255, 255, 0.56)'
            }}
          >
            <span>
              {downloadInfo.bytesText && (
                <strong style={{ color: '#ffffff', marginRight: 6 }}>{downloadInfo.bytesText}</strong>
              )}
              {downloadInfo.task && downloadInfo.total ? `(${downloadInfo.task}/${downloadInfo.total})` : ''}
            </span>
            <span style={{ color: 'rgba(255, 255, 255, 0.85)', fontWeight: 600 }}>
              {downloadInfo.remainingText || ''}
            </span>
          </div>
        </div>
      )}

      {/* ── AUTO-UPDATE MODAL ── */}
      {updateState &&
        (updateState.status === 'downloading' ||
          updateState.status === 'downloaded' ||
          updateState.status === 'error') && (
          <div className="modal-overlay" style={{ zIndex: 11000 }}>
            <div
              className="spatial-modal-shell"
              style={{
                width: '100%',
                maxWidth: '420px',
                padding: '32px 28px',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '20px',
                textAlign: 'center'
              }}
            >
              {updateState.status === 'error' && (
                <button
                  onClick={() => setUpdateState(null)}
                  className="icon-pill-btn"
                  style={{ position: 'absolute', top: '16px', right: '16px' }}
                >
                  <X size={16} />
                </button>
              )}

              <div
                style={{
                  width: '58px',
                  height: '58px',
                  borderRadius: '18px',
                  background:
                    updateState.status === 'error'
                      ? 'rgba(239, 68, 68, 0.14)'
                      : updateState.status === 'downloaded'
                        ? 'rgba(52, 211, 153, 0.14)'
                        : 'rgba(255, 255, 255, 0.08)',
                  border:
                    updateState.status === 'error'
                      ? '1px solid rgba(239, 68, 68, 0.34)'
                      : updateState.status === 'downloaded'
                        ? '1px solid rgba(52, 211, 153, 0.34)'
                        : '1px solid rgba(255, 255, 255, 0.16)',
                  color:
                    updateState.status === 'error'
                      ? '#f87171'
                      : updateState.status === 'downloaded'
                        ? '#34d399'
                        : '#ffffff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
              >
                {updateState.status === 'error' ? (
                  <AlertTriangle size={26} />
                ) : updateState.status === 'downloaded' ? (
                  <CheckCircle size={26} />
                ) : (
                  <RefreshCw size={26} className="spin" />
                )}
              </div>

              <div>
                <h2 style={{ fontSize: '19px', fontWeight: 600, letterSpacing: '-0.02em', color: '#ffffff' }}>
                  {updateState.status === 'error'
                    ? 'Échec de la mise à jour'
                    : updateState.status === 'downloaded'
                      ? 'Mise à jour prête'
                      : 'Mise à jour en cours'}
                </h2>
                <p style={{ fontSize: '13px', color: 'rgba(255,255,255,0.64)', marginTop: '6px', lineHeight: 1.55 }}>
                  {updateState.status === 'error'
                    ? 'Une erreur est survenue lors du téléchargement de la mise à jour.'
                    : updateState.status === 'downloaded'
                      ? `La version ${updateState.version} d'ElderSea est prête à être installée.`
                      : 'Téléchargement de la dernière version du launcher...'}
                </p>
              </div>

              {updateState.status === 'downloading' && (
                <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: 'rgba(255,255,255,0.82)' }}>
                    <span>Téléchargement</span>
                    <span className="font-mono-tech">{updateState.percent || 0}%</span>
                  </div>
                  <div style={{ height: '6px', width: '100%', background: 'rgba(255,255,255,0.1)', borderRadius: '999px', overflow: 'hidden' }}>
                    <div
                      style={{
                        height: '100%',
                        width: `${updateState.percent || 0}%`,
                        background: '#eceeef',
                        borderRadius: '999px',
                        transition: 'width 0.2s ease'
                      }}
                    />
                  </div>
                </div>
              )}

              {updateState.status === 'downloaded' && (
                <button
                  onClick={handleInstallUpdate}
                  className="frosted-primary-btn"
                  style={{ width: '100%' }}
                >
                  Redémarrer et installer
                </button>
              )}

              {updateState.status === 'error' && (
                <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <div
                    className="font-mono-tech"
                    style={{
                      background: 'rgba(0,0,0,0.45)',
                      border: '1px solid rgba(248, 113, 113, 0.25)',
                      borderRadius: '14px',
                      padding: '12px',
                      fontSize: '11px',
                      color: '#fecaca',
                      maxHeight: '100px',
                      overflowY: 'auto',
                      textAlign: 'left'
                    }}
                  >
                    {updateState.message}
                  </div>
                  <button
                    onClick={() => setUpdateState(null)}
                    className="frosted-secondary-btn"
                    style={{ width: '100%' }}
                  >
                    Fermer
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

      {/* ── CUSTOM ELDERSEA NOTIFICATION DIALOG ── */}
      {elderAlert && (
        <div
          className="modal-overlay"
          style={{ zIndex: 12000 }}
          onClick={() => setElderAlert(null)}
        >
          <div
            className="spatial-modal-shell"
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '420px',
              padding: '28px 26px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              textAlign: 'center',
              gap: '16px',
              borderColor:
                elderAlert.type === 'error'
                  ? 'rgba(248, 113, 113, 0.36)'
                  : elderAlert.type === 'success'
                    ? 'rgba(52, 211, 153, 0.36)'
                    : 'rgba(255, 255, 255, 0.2)'
            }}
          >
            <div
              style={{
                width: '52px',
                height: '52px',
                borderRadius: '16px',
                background:
                  elderAlert.type === 'error'
                    ? 'rgba(248, 113, 113, 0.14)'
                    : elderAlert.type === 'success'
                      ? 'rgba(52, 211, 153, 0.14)'
                      : 'rgba(255, 255, 255, 0.08)',
                border:
                  elderAlert.type === 'error'
                    ? '1px solid rgba(248, 113, 113, 0.34)'
                    : elderAlert.type === 'success'
                      ? '1px solid rgba(52, 211, 153, 0.34)'
                      : '1px solid rgba(255, 255, 255, 0.16)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}
            >
              {elderAlert.type === 'error' ? (
                <AlertTriangle size={24} color="#f87171" />
              ) : elderAlert.type === 'success' ? (
                <CheckCircle size={24} color="#34d399" />
              ) : (
                <Info size={24} color="#ffffff" />
              )}
            </div>

            <div style={{ width: '100%' }}>
              <h3 style={{ fontSize: '17px', fontWeight: 600, color: '#ffffff', marginBottom: '8px' }}>
                {elderAlert.title}
              </h3>
              <p
                style={{
                  fontSize: '13.5px',
                  color: 'rgba(255,255,255,0.68)',
                  lineHeight: 1.55,
                  whiteSpace: 'pre-line',
                  wordBreak: 'break-word'
                }}
              >
                {elderAlert.message}
              </p>
            </div>

            <button
              onClick={() => setElderAlert(null)}
              className="frosted-primary-btn"
              style={{ width: '100%', marginTop: '4px' }}
            >
              Compris
            </button>
          </div>
        </div>
      )}

      {/* ── GLOBAL NEWS READER MODAL (FLORES STUDIO DEVLOG MODAL STYLE) ── */}
      {selectedNews && (
        <div
          className="modal-overlay"
          style={{ zIndex: 10000 }}
          onClick={() => setSelectedNews(null)}
        >
          <div
            className="spatial-modal-shell"
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '800px',
              maxHeight: '88vh',
              padding: '22px 26px 26px',
              display: 'flex',
              flexDirection: 'column',
              gap: '18px'
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '12px',
                paddingBottom: '14px',
                borderBottom: '1px solid rgba(255, 255, 255, 0.1)'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <img
                  src="logoapp.png"
                  alt="ElderSea"
                  style={{ width: '34px', height: '34px', objectFit: 'contain' }}
                />
                <div>
                  <div style={{ fontSize: '14px', fontWeight: 600, color: '#ffffff' }}>
                    ElderSea
                  </div>
                  <div style={{ fontSize: '12px', color: 'rgba(255, 255, 255, 0.56)' }}>
                    {selectedNews.tag || 'Actualité'}
                    {selectedNews.date
                      ? ` • ${new Date(selectedNews.date).toLocaleDateString('fr-FR', {
                          day: '2-digit',
                          month: 'long',
                          year: 'numeric'
                        })}`
                      : ''}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedNews(null)}
                className="icon-pill-btn"
                aria-label="Fermer"
              >
                <X size={17} />
              </button>
            </div>

            <div style={{ overflowY: 'auto', paddingRight: '6px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {selectedNews.image && (
                <div
                  style={{
                    width: '100%',
                    borderRadius: '18px',
                    overflow: 'hidden',
                    border: '1px solid rgba(255, 255, 255, 0.14)',
                    background: '#050608'
                  }}
                >
                  <img
                    src={
                      selectedNews.image.startsWith('http') || selectedNews.image.startsWith('data:')
                        ? selectedNews.image
                        : `https://flores-studio.tekao.fr${selectedNews.image.startsWith('/') ? selectedNews.image : `/${selectedNews.image}`}`
                    }
                    alt={selectedNews.title || 'Actualité'}
                    onError={(e) => {
                      if (e.currentTarget.parentElement) {
                        e.currentTarget.parentElement.style.display = 'none';
                      }
                    }}
                    style={{ width: '100%', maxHeight: '320px', objectFit: 'cover', display: 'block' }}
                  />
                </div>
              )}

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span className="spatial-eyebrow">{selectedNews.tag || 'Info'}</span>
                {selectedNews.date && (
                  <span style={{ fontSize: '12px', color: 'rgba(255,255,255,0.52)', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                    <Calendar size={13} />
                    {new Date(selectedNews.date).toLocaleDateString('fr-FR')}
                  </span>
                )}
              </div>

              <h1 style={{ fontSize: 'clamp(22px, 3vw, 28px)', fontWeight: 600, letterSpacing: '-0.025em', color: '#ffffff', lineHeight: 1.2 }}>
                {selectedNews.title || 'Nouvelle'}
              </h1>

              <div
                className="selectable-text"
                style={{ color: 'rgba(255, 255, 255, 0.80)', fontSize: '14.5px', lineHeight: 1.72 }}
                dangerouslySetInnerHTML={{ __html: selectedNews.content || '' }}
              />

              {selectedNews.tip && (
                <div
                  style={{
                    background: 'rgba(255, 255, 255, 0.05)',
                    border: '1px solid rgba(255, 255, 255, 0.14)',
                    borderRadius: '18px',
                    padding: '18px 20px',
                    display: 'flex',
                    gap: '14px',
                    alignItems: 'flex-start'
                  }}
                >
                  <div
                    style={{
                      width: '36px',
                      height: '36px',
                      borderRadius: '12px',
                      background: '#eceeef',
                      color: '#111317',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0
                    }}
                  >
                    <Lightbulb size={18} />
                  </div>
                  <div>
                    <div style={{ fontSize: '12px', fontWeight: 600, color: '#ffffff', marginBottom: '4px' }}>
                      Conseil de jeu
                    </div>
                    <div style={{ fontSize: '13.5px', color: 'rgba(255,255,255,0.74)', lineHeight: 1.55 }}>
                      {selectedNews.tip}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── 3D SKIN INSPECTION MODAL ── */}
      {inspectedUser && (
        <div className="modal-overlay" onClick={() => setInspectedUser(null)}>
          <div
            className="spatial-modal-shell"
            style={{
              width: '560px',
              maxWidth: '94vw',
              padding: '26px',
              display: 'flex',
              gap: '24px',
              alignItems: 'stretch'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setInspectedUser(null)}
              className="icon-pill-btn"
              style={{ position: 'absolute', top: '16px', right: '16px', zIndex: 10 }}
            >
              <X size={16} />
            </button>

            <div
              style={{
                width: '215px',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
                alignItems: 'center',
                background: 'rgba(0, 0, 0, 0.45)',
                borderRadius: '18px',
                border: '1px solid rgba(255, 255, 255, 0.1)',
                padding: '14px'
              }}
            >
              <div style={{ width: '100%', height: '270px', position: 'relative', overflow: 'hidden' }}>
                <iframe
                  src={`https://kurojs.github.io/McView3D/embed.html?skin=${inspectedUser}&width=190&height=260`}
                  width="100%"
                  height="100%"
                  scrolling="no"
                  style={{ border: 'none', overflow: 'hidden', display: 'block' }}
                  title="3D Skin Viewer"
                />
              </div>
              <div style={{ fontSize: '11px', color: 'rgba(255,255,255,0.48)', textAlign: 'center' }}>
                Glisser pour faire pivoter
              </div>
            </div>

            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', paddingRight: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '18px' }}>
                <h2 style={{ fontSize: '22px', fontWeight: 700, color: '#ffffff', letterSpacing: '-0.02em' }}>
                  {inspectedUser}
                </h2>
                {activeInspectedDetails && (
                  <span
                    style={{
                      width: '9px',
                      height: '9px',
                      borderRadius: '50%',
                      background: getStatusColor(activeInspectedDetails).bg,
                      boxShadow: getStatusColor(activeInspectedDetails).glow
                    }}
                  />
                )}
              </div>

              {activeInspectedDetails ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  <div style={inspectRowStyle}>
                    <div style={inspectIconBox}>
                      <Shield size={16} color="#ffffff" />
                    </div>
                    <div>
                      <div style={inspectLabelStyle}>Grade</div>
                      <div style={inspectValStyle}>{activeInspectedDetails.rank || 'Joueur'}</div>
                    </div>
                  </div>

                  <div style={inspectRowStyle}>
                    <div style={inspectIconBox}>
                      <Clock size={16} color="#ffffff" />
                    </div>
                    <div>
                      <div style={inspectLabelStyle}>Dernière connexion</div>
                      <div style={inspectValStyle}>
                        {formatLastActive(activeInspectedDetails.lastActive, language)}
                      </div>
                    </div>
                  </div>

                  {activeInspectedDetails.createdAt && (
                    <div style={inspectRowStyle}>
                      <div style={inspectIconBox}>
                        <Calendar size={16} color="#ffffff" />
                      </div>
                      <div>
                        <div style={inspectLabelStyle}>Membre depuis</div>
                        <div style={inspectValStyle}>
                          {new Date(activeInspectedDetails.createdAt).toLocaleDateString(
                            language === 'en' ? 'en-US' : 'fr-FR',
                            { day: 'numeric', month: 'long', year: 'numeric' }
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div style={{ padding: '20px 0', color: 'rgba(255,255,255,0.55)', fontSize: '13px' }}>
                  Chargement du profil...
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const inspectRowStyle = {
  display: 'flex',
  alignItems: 'center',
  gap: '12px',
  padding: '10px 12px',
  borderRadius: '14px',
  background: 'rgba(255, 255, 255, 0.04)',
  border: '1px solid rgba(255, 255, 255, 0.09)'
};

const inspectIconBox = {
  width: '34px',
  height: '34px',
  borderRadius: '10px',
  background: 'rgba(255, 255, 255, 0.07)',
  border: '1px solid rgba(255, 255, 255, 0.12)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  flexShrink: 0
};

const inspectLabelStyle = {
  fontSize: '11px',
  color: 'rgba(255, 255, 255, 0.48)'
};

const inspectValStyle = {
  fontSize: '13.5px',
  fontWeight: 600,
  color: '#ffffff',
  marginTop: '1px'
};

export default App;
