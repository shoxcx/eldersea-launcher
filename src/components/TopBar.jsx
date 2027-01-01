import React from 'react';
import { useAuthStore, useSettingsStore } from '../store/useStore';
import { translations } from '../translations';
import {
  User,
  ChevronDown,
  LogOut,
  Minus,
  X as CloseIcon,
  Settings,
  Users,
  UserPlus,
  Check,
  ShieldCheck
} from 'lucide-react';
import packageJson from '../../package.json';

const TopBar = ({
  activeTab,
  setActiveTab,
  onOpenAuth,
  onOpenSettings,
  onToggleProfile,
  isProfileOpen
}) => {
  const { user, isLoggedIn, logout, accounts, switchAccount } = useAuthStore();
  const { language } = useSettingsStore();
  const t = translations[language] || translations['fr'];

  const [isPremium, setIsPremium] = React.useState(false);
  const [isMaximized, setIsMaximized] = React.useState(false);
  const [incomingCount, setIncomingCount] = React.useState(0);
  const [apiUsers, setApiUsers] = React.useState([]);

  const effectiveAccounts = React.useMemo(() => {
    if (!isLoggedIn || !user) return [];
    const list = Array.isArray(accounts) ? [...accounts] : [];
    if (!list.some((a) => (a.pseudo || '').toLowerCase() === (user.pseudo || '').toLowerCase())) {
      list.unshift(user);
    }
    return list;
  }, [accounts, user, isLoggedIn]);

  const getPseudo = React.useCallback(() => {
    if (typeof user === 'string') return user;
    return user?.pseudo || user?.username || t.player;
  }, [user, t.player]);

  const getSkinHead = () => {
    const pseudo = getPseudo();
    if (pseudo && pseudo !== t.player) {
      return `https://minotar.net/avatar/${pseudo}/64`;
    }
    return 'https://minotar.net/avatar/Steve/64';
  };

  React.useEffect(() => {
    if (window.ipcRenderer) {
      window.ipcRenderer
        .invoke('is-window-maximized')
        .then((val) => {
          if (typeof val === 'boolean') setIsMaximized(val);
        })
        .catch(() => { });

      const handleMaxState = (_, val) => setIsMaximized(!!val);
      window.ipcRenderer.on('window-maximized-state', handleMaxState);
      return () => {
        window.ipcRenderer.removeListener('window-maximized-state', handleMaxState);
      };
    }
  }, []);

  React.useEffect(() => {
    const checkStatus = async () => {
      const pseudo = getPseudo();
      if (pseudo && pseudo !== t.player && window.ipcRenderer) {
        try {
          const result = await window.ipcRenderer.invoke('check-mojang', pseudo);
          setIsPremium(!!result);
        } catch {
          /* ignore */
        }
      }
    };
    checkStatus();
  }, [user, getPseudo, t.player]);

  const processFriendsData = React.useCallback(
    (data) => {
      if (!data) return;
      const rawPseudo = getPseudo().trim();
      if (!rawPseudo) return;
      const curL = rawPseudo.toLowerCase();
      const friends = Array.isArray(data.friends) ? data.friends : [];
      const requests = Array.isArray(data.requests) ? data.requests : [];
      const messages = Array.isArray(data.messages) ? data.messages : [];

      const friendPairs = new Set();
      friends.forEach((f) => {
        if (!f || !f.user1 || !f.user2) return;
        const pair = [f.user1.trim().toLowerCase(), f.user2.trim().toLowerCase()].sort().join('<->');
        friendPairs.add(pair);
      });

      const incomingReqs = requests.filter((r) => {
        if (!r || !r.from || !r.to || r.to.trim().toLowerCase() !== curL) return false;
        const pair = [r.from.trim().toLowerCase(), curL].sort().join('<->');
        return !friendPairs.has(pair);
      });

      let unreadCount = 0;
      messages.forEach((m) => {
        if (m && m.to && m.to.trim().toLowerCase() === curL) {
          const sender = (m.from || '').trim().toLowerCase();
          const lastRead = parseInt(
            localStorage.getItem(`chat_last_read_${curL}_${sender}`) || '0',
            10
          );
          if (m.timestamp > lastRead) {
            unreadCount++;
          }
        }
      });

      setIncomingCount(incomingReqs.length + unreadCount);
    },
    [getPseudo]
  );

  React.useEffect(() => {
    if (!isLoggedIn) {
      return undefined;
    }

    const loadFriendsBadge = async () => {
      let data = null;
      if (window.ipcRenderer) {
        try {
          data = await window.ipcRenderer.invoke('friends-get-data');
        } catch {
          /* ignore */
        }
      }
      if (!data || !Array.isArray(data.friends)) {
        try {
          const res = await fetch(`https://eldersea.tekao.fr/api/users/12?t=${Date.now()}`, {
            cache: 'no-store'
          });
          if (res.ok) {
            const userObj = await res.json();
            if (userObj && userObj.bio) data = JSON.parse(userObj.bio);
          }
        } catch {
          /* ignore */
        }
      }
      if (data) processFriendsData(data);
    };

    const loadUsers = async () => {
      try {
        const res = await fetch(`https://eldersea.tekao.fr/api/users?t=${Date.now()}`, {
          cache: 'no-store'
        });
        if (res.ok) {
          const users = await res.json();
          if (Array.isArray(users)) setApiUsers(users);
        }
      } catch {
        /* ignore */
      }
    };

    loadFriendsBadge();
    loadUsers();
    const friendsInt = setInterval(loadFriendsBadge, 4500);
    const usersInt = setInterval(loadUsers, 15000);
    const onUpdated = (e) => {
      if (e && e.detail) processFriendsData(e.detail);
      else loadFriendsBadge();
    };
    const onIpcUpdated = (_, data) => {
      if (data) processFriendsData(data);
      else loadFriendsBadge();
    };
    window.addEventListener('friends-data-updated', onUpdated);
    if (window.ipcRenderer) {
      window.ipcRenderer.on('friends-data-updated', onIpcUpdated);
    }
    return () => {
      clearInterval(friendsInt);
      clearInterval(usersInt);
      window.removeEventListener('friends-data-updated', onUpdated);
      if (window.ipcRenderer) {
        window.ipcRenderer.removeListener('friends-data-updated', onIpcUpdated);
      }
    };
  }, [isLoggedIn, processFriendsData]);

  const [serverStatus, setServerStatus] = React.useState({
    online: false,
    players: 0,
    maxPlayers: 0,
    loading: true
  });

  const checkServerStatus = React.useCallback(async () => {
    if (window.ipcRenderer) {
      try {
        const res = await window.ipcRenderer.invoke('get-server-status');
        if (res && typeof res.online === 'boolean') {
          setServerStatus({
            online: res.online,
            players: typeof res.players === 'number' ? res.players : 0,
            maxPlayers: typeof res.maxPlayers === 'number' ? res.maxPlayers : 0,
            loading: false
          });
        }
      } catch {
        setServerStatus((prev) => ({ ...prev, loading: false }));
      }
    } else {
      try {
        const response = await fetch('https://api.mcsrvstat.us/3/eldersea.tekao.fr');
        const json = await response.json();
        if (json && typeof json.online === 'boolean') {
          setServerStatus({
            online: json.online,
            players: json.players?.online ?? 0,
            maxPlayers: json.players?.max ?? 0,
            loading: false
          });
          return;
        }
      } catch {
        /* ignore */
      }
      try {
        const response = await fetch('https://api.mcstatus.io/v2/status/java/eldersea.tekao.fr');
        const json = await response.json();
        setServerStatus({
          online: json.online ?? false,
          players: json.players?.online ?? 0,
          maxPlayers: json.players?.max ?? 0,
          loading: false
        });
      } catch {
        setServerStatus({ online: false, players: 0, maxPlayers: 0, loading: false });
      }
    }
  }, []);

  React.useEffect(() => {
    let active = true;
    const poll = () => {
      if (active) checkServerStatus();
    };
    const initialTimer = setTimeout(poll, 0);
    const interval = setInterval(poll, 8000);
    const onFocus = () => poll();
    window.addEventListener('focus', onFocus);
    return () => {
      active = false;
      clearTimeout(initialTimer);
      clearInterval(interval);
      window.removeEventListener('focus', onFocus);
    };
  }, [checkServerStatus]);

  const handleDiscordClick = () => {
    if (window.ipcRenderer) {
      window.ipcRenderer.send('open-external-url', 'https://discord.gg/xABVSPdDk5');
    } else {
      window.open('https://discord.gg/xABVSPdDk5', '_blank');
    }
  };

  const handleControl = (action) => {
    if (window.ipcRenderer) {
      window.ipcRenderer.send('window-control', action);
    }
  };

  const currentRank = React.useMemo(() => {
    const pseudo = getPseudo().toLowerCase();
    const found = apiUsers.find((u) => u && u.pseudo && u.pseudo.toLowerCase() === pseudo);
    return found?.rank || user?.rank || (isPremium ? 'Premium' : 'Crack');
  }, [apiUsers, getPseudo, user?.rank, isPremium]);

  const displayIncomingCount = isLoggedIn ? incomingCount : 0;

  const navItems = [
    { id: 'home', label: t.home },
    { id: 'friends', label: t.friends, badge: displayIncomingCount, requiresAuth: true },
    { id: 'screenshots', label: t.captures, match: ['screenshots', 'image-hosting'] },
    { id: 'shop', label: t.shop }
  ];

  const handleNavClick = (item) => {
    if (item.requiresAuth && !isLoggedIn) {
      onOpenAuth();
      return;
    }
    setActiveTab(item.id);
  };

  return (
    <header className="spatial-header">
      <div
        className="spatial-drag-strip"
        onDoubleClick={() => handleControl('maximize')}
      />

      {/* Left: Brand Identity */}
      <div className="spatial-brand" onClick={() => setActiveTab('home')}>
        <img src="logoapp.png" alt="ElderSea" className="spatial-brand-icon" />
        <div className="spatial-brand-text">
          <span className="spatial-brand-name">ElderSea</span>
          <span className="spatial-version-pill font-mono-tech">v{packageJson.version}</span>
        </div>
      </div>

      {/* Center: Flores-style Frosted Pill Dock */}
      <nav className="nav-pill-dock" aria-label={t.navigation}>
        {navItems.map((item) => {
          const isActive = item.match
            ? item.match.includes(activeTab)
            : activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavClick(item)}
              className={`nav-pill-item ${isActive ? 'is-active' : ''}`}
            >
              <span>{item.label}</span>
              {item.badge > 0 && (
                <span className="nav-pill-badge">{item.badge > 9 ? '9+' : item.badge}</span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Right: Server Status + Account Pill + Quick Settings + Window Controls */}
      <div className="spatial-right-cluster">
        <div className="server-status-pill">
          <span
            className={`status-dot ${serverStatus.loading
              ? 'offline'
              : serverStatus.online
                ? 'online'
                : 'danger'
              }`}
          />
          <span className="server-status-count">
            {serverStatus.loading
              ? '•••'
              : serverStatus.online
                ? serverStatus.players
                : 'OFF'}
          </span>
          <span className="server-status-label">
            {serverStatus.loading
              ? language === 'en'
                ? 'sync'
                : 'vérif.'
              : serverStatus.online
                ? language === 'en'
                  ? 'online'
                  : 'en ligne'
                : language === 'en'
                  ? 'offline'
                  : 'hors ligne'}
          </span>
        </div>

        {/* Account Pill + Popover */}
        {!isLoggedIn ? (
          <button
            type="button"
            onClick={onOpenAuth}
            className="nav-cta-pill"
          >
            {t.connexion}
          </button>
        ) : (
          <div style={{ position: 'relative' }}>
            <button
              type="button"
              className="account-pill-btn"
              onClick={(e) => {
                e.stopPropagation();
                onToggleProfile();
              }}
            >
              <img src={getSkinHead()} alt="avatar" className="account-pill-avatar" />
              <span className="account-pill-name">{getPseudo()}</span>
              <ChevronDown
                size={13}
                style={{
                  opacity: 0.65,
                  transform: isProfileOpen ? 'rotate(180deg)' : 'none',
                  transition: 'transform 0.2s ease'
                }}
              />
              {displayIncomingCount > 0 && <span className="account-dot-alert" />}
            </button>

            {isProfileOpen && (
              <div
                className="account-popover smoked-glass-panel fade-in"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="account-popover-head">
                  <img src={getSkinHead()} alt="avatar" className="account-popover-avatar" />
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div className="account-popover-pseudo">{getPseudo()}</div>
                    <div className="account-popover-rank">
                      <ShieldCheck size={12} color="#34d399" />
                      <span>{currentRank}</span>
                    </div>
                  </div>
                </div>

                <div className="account-popover-sep" />

                <button
                  type="button"
                  className="account-menu-row"
                  onClick={() => {
                    setActiveTab('profile');
                    onToggleProfile();
                  }}
                >
                  <User size={15} />
                  <span>{t.profile}</span>
                </button>

                <button
                  type="button"
                  className="account-menu-row"
                  onClick={() => {
                    setActiveTab('friends');
                    onToggleProfile();
                  }}
                >
                  <Users size={15} />
                  <span style={{ flex: 1, textAlign: 'left' }}>{t.friends_chat}</span>
                  {displayIncomingCount > 0 && <span className="account-menu-badge">{displayIncomingCount}</span>}
                </button>

                {effectiveAccounts.length > 1 && (
                  <>
                    <div className="account-popover-sep" />
                    <div className="account-section-label">{t.accounts_list}</div>
                    <div className="account-swap-list">
                      {effectiveAccounts.map((acc) => {
                        const isCurrent =
                          (acc.pseudo || '').toLowerCase() === (user?.pseudo || '').toLowerCase();
                        return (
                          <button
                            key={acc.pseudo}
                            type="button"
                            className={`account-swap-row ${isCurrent ? 'is-current' : ''}`}
                            onClick={() => {
                              if (!isCurrent) {
                                switchAccount(acc.pseudo);
                                onToggleProfile();
                              }
                            }}
                          >
                            <img
                              src={`https://minotar.net/avatar/${acc.pseudo}/32`}
                              alt={acc.pseudo}
                              className="account-swap-avatar"
                            />
                            <span className="account-swap-name">{acc.pseudo}</span>
                            {isCurrent ? (
                              <Check size={13} color="#34d399" />
                            ) : (
                              <span className="account-swap-action">{t.switch}</span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}

                <button
                  type="button"
                  className="account-menu-row"
                  onClick={() => {
                    onOpenAuth();
                    onToggleProfile();
                  }}
                >
                  <UserPlus size={15} />
                  <span>{t.add_account}</span>
                </button>

                <div className="account-popover-sep" />

                <button
                  type="button"
                  className="account-menu-row is-danger"
                  onClick={() => {
                    logout();
                    onToggleProfile();
                  }}
                >
                  <LogOut size={15} />
                  <span>{t.logout}</span>
                </button>
              </div>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={handleDiscordClick}
          className="icon-pill-btn"
          title="Rejoindre Discord"
          aria-label="Discord"
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor">
            <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028 14.09 14.09 0 0 0 1.226-1.994.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.873-.894.077.077 0 0 1-.008-.128c.126-.093.252-.19.372-.287a.075.075 0 0 1 .077-.011c3.92 1.793 8.18 1.793 12.061 0a.073.073 0 0 1 .078.009c.12.099.246.195.373.289a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.894.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.156-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.156 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.156-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.156 2.418z" />
          </svg>
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          className="icon-pill-btn"
          title={t.settings}
          aria-label={t.settings}
        >
          <Settings size={15} />
        </button>

        {/* Window Controls */}
        <div className="win-controls-group">
          <button
            type="button"
            onClick={() => handleControl('minimize')}
            className="win-ctrl-btn"
            aria-label="Minimize"
          >
            <Minus size={14} />
          </button>
          <button
            type="button"
            onClick={() => handleControl('maximize')}
            className="win-ctrl-btn"
            aria-label="Maximize"
          >
            {isMaximized ? (
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="6" y="9" width="14" height="11" rx="2" />
                <path d="M18 9V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h4" />
              </svg>
            ) : (
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="3" width="18" height="18" rx="3" />
              </svg>
            )}
          </button>
          <button
            type="button"
            onClick={() => handleControl('close')}
            className="win-ctrl-btn is-close"
            aria-label="Close"
          >
            <CloseIcon size={14} />
          </button>
        </div>
      </div>

      <style dangerouslySetInnerHTML={{
        __html: `
        .spatial-header {
          position: relative;
          z-index: 1000;
          height: 66px;
          flex-shrink: 0;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          padding: 0 18px 0 20px;
          border-bottom: 1px solid rgba(255, 255, 255, 0.08);
          background: rgba(8, 9, 12, 0.76);
          backdrop-filter: blur(22px);
          -webkit-backdrop-filter: blur(22px);
        }

        .spatial-drag-strip {
          position: absolute;
          inset: 0;
          -webkit-app-region: drag;
          z-index: 0;
        }

        .spatial-brand,
        .nav-pill-dock,
        .spatial-right-cluster {
          position: relative;
          z-index: 2;
          -webkit-app-region: no-drag;
        }

        .spatial-brand {
          display: inline-flex;
          align-items: center;
          gap: 10px;
          cursor: pointer;
          flex-shrink: 0;
        }

        .spatial-brand-icon {
          width: 28px;
          height: 28px;
          object-fit: contain;
          filter: drop-shadow(0 2px 8px rgba(0, 0, 0, 0.45));
          transition: transform 0.36s var(--ease-spring);
        }

        .spatial-brand:hover .spatial-brand-icon {
          transform: scale(1.18) rotate(-11deg);
        }

        .spatial-brand:active .spatial-brand-icon {
          transform: scale(0.88) rotate(8deg);
        }

        .spatial-brand-text {
          display: inline-flex;
          align-items: center;
          gap: 8px;
        }

        .spatial-brand-name {
          font-size: 15px;
          font-weight: 700;
          letter-spacing: -0.02em;
          color: #ffffff;
        }

        .spatial-version-pill {
          font-size: 10.5px;
          color: rgba(255, 255, 255, 0.6);
          background: rgba(255, 255, 255, 0.06);
          border: 1px solid rgba(255, 255, 255, 0.1);
          padding: 2px 8px;
          border-radius: 999px;
        }

        /* Flores Studio Frosted Pill Dock */
        .nav-pill-dock {
          display: flex;
          align-items: center;
          gap: 3px;
          padding: 4px;
          border-radius: 999px;
          background: rgba(28, 31, 38, 0.72);
          backdrop-filter: blur(24px);
          border: 1px solid rgba(255, 255, 255, 0.14);
          box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.08);
        }

        .nav-pill-item {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 7px 15px;
          border-radius: 999px;
          border: none;
          background: transparent;
          color: rgba(255, 255, 255, 0.72);
          font-size: 12.5px;
          font-weight: 500;
          cursor: pointer;
          white-space: nowrap;
          transition: background-color 0.16s ease, color 0.16s ease, transform 0.28s var(--ease-spring);
        }

        .nav-pill-item:hover {
          color: #ffffff;
          background: rgba(255, 255, 255, 0.08);
          transform: translateY(-1.5px) scale(1.04);
        }

        .nav-pill-item:active {
          transform: scale(0.92, 0.88);
        }

        .nav-pill-item.is-active {
          background: #eceeef;
          color: #111317;
          font-weight: 600;
          box-shadow: 0 4px 12px rgba(0, 0, 0, 0.24);
        }

        .nav-pill-badge {
          min-width: 17px;
          height: 17px;
          padding: 0 5px;
          border-radius: 999px;
          background: #ef4444;
          color: #ffffff;
          font-size: 10px;
          font-weight: 700;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          animation: wiggleBadge 4.2s ease-in-out infinite;
        }

        .spatial-right-cluster {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-shrink: 0;
        }

        .server-status-pill {
          display: inline-flex;
          align-items: center;
          gap: 7px;
          height: 34px;
          padding: 0 12px;
          border-radius: 999px;
          background: rgba(255, 255, 255, 0.055);
          border: 1px solid rgba(255, 255, 255, 0.12);
          font-size: 12px;
          color: rgba(255, 255, 255, 0.88);
          white-space: nowrap;
        }

        .server-status-count {
          font-weight: 600;
          color: #ffffff;
        }

        .server-status-label {
          color: rgba(255, 255, 255, 0.54);
          font-size: 11.5px;
        }

        .nav-cta-pill {
          height: 34px;
          padding: 0 16px;
          border-radius: 999px;
          border: none;
          background: #eceeef;
          color: #111317;
          font-size: 12.5px;
          font-weight: 600;
          cursor: pointer;
          transition: background 0.2s ease, transform 0.3s var(--ease-spring);
          white-space: nowrap;
        }

        .nav-cta-pill:hover {
          background: #ffffff;
          transform: translateY(-2px) scale(1.05);
        }

        .nav-cta-pill:active {
          transform: scale(0.92, 0.88);
        }

        .account-pill-btn {
          position: relative;
          display: inline-flex;
          align-items: center;
          gap: 8px;
          height: 34px;
          padding: 0 11px 0 5px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.16);
          background: rgba(255, 255, 255, 0.07);
          color: #ffffff;
          font-size: 12.5px;
          font-weight: 500;
          cursor: pointer;
          max-width: 155px;
          transition: background 0.2s ease, border-color 0.2s ease, transform 0.3s var(--ease-spring);
        }

        .account-pill-btn:hover {
          background: rgba(255, 255, 255, 0.14);
          border-color: rgba(255, 255, 255, 0.32);
          transform: translateY(-1.5px) scale(1.03);
        }

        .account-pill-btn:active {
          transform: scale(0.94, 0.9);
        }

        .account-pill-avatar {
          width: 24px;
          height: 24px;
          border-radius: 999px;
          image-rendering: pixelated;
          flex-shrink: 0;
          transition: transform 0.34s var(--ease-spring);
        }

        .account-pill-btn:hover .account-pill-avatar {
          transform: scale(1.14) rotate(-8deg);
        }

        .account-pill-name {
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
          font-weight: 600;
        }

        .account-dot-alert {
          position: absolute;
          top: -1px;
          right: -1px;
          width: 9px;
          height: 9px;
          border-radius: 50%;
          background: #ef4444;
          border: 2px solid #090b0f;
          animation: wiggleBadge 3.8s ease-in-out infinite;
        }

        .account-popover {
          position: absolute;
          top: calc(100% + 10px);
          right: 0;
          width: 248px;
          padding: 10px;
          border-radius: 20px;
          background: rgba(18, 20, 26, 0.96);
          border: 1px solid rgba(255, 255, 255, 0.18);
          box-shadow: 0 24px 60px rgba(0, 0, 0, 0.72);
          display: flex;
          flex-direction: column;
          gap: 3px;
          z-index: 2500;
          transform-origin: top right;
          animation: jellyModalPop 0.28s var(--ease-spring);
        }

        .account-popover-head {
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 6px 8px 8px;
        }

        .account-popover-avatar {
          width: 36px;
          height: 36px;
          border-radius: 10px;
          image-rendering: pixelated;
          border: 1px solid rgba(255, 255, 255, 0.14);
        }

        .account-popover-pseudo {
          font-size: 13.5px;
          font-weight: 700;
          color: #ffffff;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .account-popover-rank {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          font-size: 11px;
          color: rgba(255, 255, 255, 0.65);
          margin-top: 2px;
        }

        .account-popover-sep {
          height: 1px;
          background: rgba(255, 255, 255, 0.09);
          margin: 4px 6px;
        }

        .account-section-label {
          font-size: 10px;
          font-weight: 600;
          text-transform: uppercase;
          letter-spacing: 0.06em;
          color: rgba(255, 255, 255, 0.45);
          padding: 4px 10px 2px;
        }

        .account-menu-row {
          width: 100%;
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 9px 10px;
          border-radius: 11px;
          border: none;
          background: transparent;
          color: rgba(255, 255, 255, 0.88);
          font-size: 12.5px;
          font-weight: 500;
          cursor: pointer;
          transition: background 0.16s ease, color 0.16s ease;
        }

        .account-menu-row:hover {
          background: rgba(255, 255, 255, 0.08);
          color: #ffffff;
        }

        .account-menu-row.is-danger {
          color: #fca5a5;
        }

        .account-menu-row.is-danger:hover {
          background: rgba(239, 68, 68, 0.14);
          color: #fecaca;
        }

        .account-menu-badge {
          background: #ef4444;
          color: #ffffff;
          font-size: 10px;
          font-weight: 700;
          padding: 1px 6px;
          border-radius: 999px;
        }

        .account-swap-list {
          display: flex;
          flex-direction: column;
          gap: 3px;
          max-height: 132px;
          overflow-y: auto;
          padding: 2px 4px;
        }

        .account-swap-row {
          display: flex;
          align-items: center;
          gap: 8px;
          width: 100%;
          padding: 6px 8px;
          border-radius: 10px;
          border: 1px solid transparent;
          background: rgba(255, 255, 255, 0.03);
          color: rgba(255, 255, 255, 0.8);
          font-size: 12px;
          cursor: pointer;
          transition: all 0.16s ease;
        }

        .account-swap-row:hover:not(.is-current) {
          background: rgba(255, 255, 255, 0.09);
          color: #ffffff;
        }

        .account-swap-row.is-current {
          background: rgba(255, 255, 255, 0.09);
          border-color: rgba(255, 255, 255, 0.18);
          color: #ffffff;
          font-weight: 600;
          cursor: default;
        }

        .account-swap-avatar {
          width: 18px;
          height: 18px;
          border-radius: 4px;
          image-rendering: pixelated;
        }

        .account-swap-name {
          flex: 1;
          text-align: left;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .account-swap-action {
          font-size: 10.5px;
          color: rgba(255, 255, 255, 0.55);
        }

        .win-controls-group {
          display: flex;
          align-items: center;
          gap: 5px;
          padding-left: 4px;
          border-left: 1px solid rgba(255, 255, 255, 0.1);
        }

        .win-ctrl-btn {
          width: 30px;
          height: 30px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.1);
          background: rgba(255, 255, 255, 0.04);
          color: rgba(255, 255, 255, 0.72);
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          transition: all 0.28s var(--ease-spring);
        }

        .win-ctrl-btn:hover {
          background: rgba(255, 255, 255, 0.16);
          border-color: rgba(255, 255, 255, 0.34);
          color: #ffffff;
          transform: scale(1.1);
        }

        .win-ctrl-btn:active {
          transform: scale(0.86);
        }

        .win-ctrl-btn.is-close:hover {
          background: rgba(239, 68, 68, 0.28);
          border-color: rgba(248, 113, 113, 0.62);
          color: #fecaca;
          transform: scale(1.12) rotate(90deg);
        }

        @media (max-width: 1060px) {
          .spatial-version-pill,
          .server-status-label {
            display: none;
          }
          .nav-pill-item {
            padding: 7px 11px;
            font-size: 12px;
          }
        }
      `}} />
    </header>
  );
};

export default TopBar;
