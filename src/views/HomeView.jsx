import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useAuthStore, useSettingsStore } from '../store/useStore';
import { translations } from '../translations';
import {
  Play,
  ArrowRight,
  SlidersHorizontal,
  Users,
  Calendar,
  BookOpen,
  Newspaper,
  Gamepad2,
  ChevronDown,
  Sparkles
} from 'lucide-react';

function stripHtmlTags(html) {
  if (!html) return '';
  return String(html)
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeNewsImage(img) {
  if (!img || typeof img !== 'string') return null;
  const trimmed = img.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.startsWith('data:')) {
    return trimmed;
  }
  return `https://flores-studio.tekao.fr${trimmed.startsWith('/') ? trimmed : `/${trimmed}`}`;
}

const HomeView = ({
  onOpenAuth,
  onOpenSettings,
  setSelectedNews,
  setActiveTab,
  setActiveChatFriend
}) => {
  const { user, isLoggedIn } = useAuthStore();
  const { ram, resolution, language } = useSettingsStore();
  const t = translations[language] || translations['fr'];

  const [isLaunching, setIsLaunching] = useState(false);
  const [gameRunning, setGameRunning] = useState(false);
  const [newsList, setNewsList] = useState([]);
  const [quickFriends, setQuickFriends] = useState([]);
  const [apiUsers, setApiUsers] = useState([]);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [seenNewsKey, setSeenNewsKey] = useState(
    () => localStorage.getItem('eldersea-seen-news-key') || ''
  );
  const newsSectionRef = useRef(null);
  const homeRootRef = useRef(null);
  const heroStageRef = useRef(null);
  const [logoBoing, setLogoBoing] = useState(false);

  const triggerLogoBoing = () => {
    setLogoBoing(false);
    requestAnimationFrame(() => setLogoBoing(true));
  };

  useEffect(() => {
    const rootEl = homeRootRef.current;
    const stageEl = heroStageRef.current;
    const scrollEl = rootEl?.closest('.view-container');
    if (!rootEl || !scrollEl) return undefined;

    let rafPending = false;

    const applyScrollProgress = () => {
      rafPending = false;
      const stageH = stageEl?.offsetHeight || 540;
      const maxScroll = Math.max(100, scrollEl.scrollHeight - scrollEl.clientHeight);
      const maxDist = Math.max(100, Math.min(stageH * 0.65, maxScroll * 0.82));
      const p = Math.min(1, Math.max(0, scrollEl.scrollTop / maxDist));
      const newsP = Math.min(1, Math.max(0, (p - 0.08) / 0.72));
      rootEl.style.setProperty('--hero-p', p.toFixed(4));
      rootEl.style.setProperty('--news-p', newsP.toFixed(4));
    };

    const onScroll = () => {
      applyScrollProgress();
      if (!rafPending) {
        rafPending = true;
        requestAnimationFrame(applyScrollProgress);
      }
    };

    applyScrollProgress();
    scrollEl.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      scrollEl.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [newsList.length]);

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 5000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    let cleanupIpc = null;
    if (window.ipcRenderer) {
      const onStatus = (_, running) => {
        setGameRunning(running);
        if (!running) setIsLaunching(false);
      };
      const onErr = () => {
        setIsLaunching(false);
        setGameRunning(false);
      };
      const onFin = () => {
        setIsLaunching(false);
        setGameRunning(false);
      };

      window.ipcRenderer.on('game-status', onStatus);
      window.ipcRenderer.on('launch-error', onErr);
      window.ipcRenderer.on('launch-finished', onFin);

      window.ipcRenderer
        .invoke('check-game-running')
        .then((running) => setGameRunning(running))
        .catch(() => {});

      cleanupIpc = () => {
        window.ipcRenderer.removeListener('game-status', onStatus);
        window.ipcRenderer.removeListener('launch-error', onErr);
        window.ipcRenderer.removeListener('launch-finished', onFin);
      };
    }

    const fetchNews = async () => {
      try {
        const res = await fetch('https://flores-studio.tekao.fr/api/news');
        if (!res.ok) return;
        const data = await res.json();
        if (data && !data.error) {
          const arr = Array.isArray(data) ? data : Object.values(data);
          arr.sort((a, b) => new Date(b.date) - new Date(a.date));
          setNewsList(arr);
        }
      } catch (err) {
        console.error('Failed to fetch news', err);
      }
    };
    fetchNews();

    return () => {
      if (cleanupIpc) cleanupIpc();
    };
  }, []);

  // Load quick friends strip for logged-in user
  useEffect(() => {
    if (!isLoggedIn || !user) {
      return undefined;
    }

    const currentPseudo = (typeof user === 'string' ? user : user?.pseudo || '').trim().toLowerCase();
    if (!currentPseudo) return undefined;

    const extractFriends = (data) => {
      const list = [];
      const friends = Array.isArray(data?.friends) ? data.friends : [];
      friends.forEach((f) => {
        if (!f) return;
        const u1 = (f.user1 || '').trim();
        const u2 = (f.user2 || '').trim();
        if (u1.toLowerCase() === currentPseudo && u2 && !list.some((x) => x.toLowerCase() === u2.toLowerCase())) {
          list.push(u2);
        } else if (u2.toLowerCase() === currentPseudo && u1 && !list.some((x) => x.toLowerCase() === u1.toLowerCase())) {
          list.push(u1);
        }
      });
      setQuickFriends(list);
    };

    const loadQuickFriends = async () => {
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
          const res = await fetch('https://eldersea.tekao.fr/api/users/12');
          if (res.ok) {
            const obj = await res.json();
            if (obj?.bio) data = JSON.parse(obj.bio);
          }
        } catch {
          /* ignore */
        }
      }
      if (data) extractFriends(data);
    };

    const loadUsers = async () => {
      try {
        const res = await fetch(`https://eldersea.tekao.fr/api/users?t=${Date.now()}`, {
          cache: 'no-store'
        });
        if (res.ok) {
          const list = await res.json();
          if (Array.isArray(list)) setApiUsers(list);
        }
      } catch {
        /* ignore */
      }
    };

    loadQuickFriends();
    loadUsers();
    const interval = setInterval(loadQuickFriends, 6000);
    const onUpdated = (e) => {
      if (e?.detail) extractFriends(e.detail);
      else loadQuickFriends();
    };
    const onIpcUpdated = (_, data) => {
      if (data) extractFriends(data);
    };
    window.addEventListener('friends-data-updated', onUpdated);
    if (window.ipcRenderer) {
      window.ipcRenderer.on('friends-data-updated', onIpcUpdated);
    }
    return () => {
      clearInterval(interval);
      window.removeEventListener('friends-data-updated', onUpdated);
      if (window.ipcRenderer) {
        window.ipcRenderer.removeListener('friends-data-updated', onIpcUpdated);
      }
    };
  }, [isLoggedIn, user]);

  const isFriendOnline = React.useCallback(
    (pseudo) => {
      const clean = (pseudo || '').trim().toLowerCase();
      const found = apiUsers.find((u) => u?.pseudo && u.pseudo.trim().toLowerCase() === clean);
      if (!found) return false;
      const isRecent = found.lastActive
        ? Math.abs(nowMs - new Date(found.lastActive).getTime()) < 65000
        : false;
      return Boolean((found.isOnline === true || found.isOnline === 1 || found.isOnline === '1') && isRecent);
    },
    [apiUsers, nowMs]
  );

  const sortedQuickFriends = React.useMemo(() => {
    if (!isLoggedIn) return [];
    return [...quickFriends].sort((a, b) => Number(isFriendOnline(b)) - Number(isFriendOnline(a)));
  }, [isLoggedIn, quickFriends, isFriendOnline]);

  const handleLaunch = () => {
    if (!isLoggedIn) {
      onOpenAuth();
      return;
    }
    if (isLaunching || gameRunning) return;

    setIsLaunching(true);
    setGameRunning(true);
    if (window.ipcRenderer) {
      window.ipcRenderer.send('launch-started');
      window.ipcRenderer.send('launch-game', {
        pseudo: user.pseudo,
        ram,
        resolution: resolution || '1280x720',
        installPath: null
      });
    } else {
      setTimeout(() => {
        setIsLaunching(false);
        setGameRunning(false);
      }, 2000);
    }
  };

  const latestNews = newsList[0] || null;
  const latestNewsKey = latestNews
    ? String(latestNews.id || latestNews.date || latestNews.title || '')
    : '';
  const hasUnreadNews = Boolean(latestNewsKey && latestNewsKey !== seenNewsKey);

  const markNewsSeen = useCallback(() => {
    if (!latestNewsKey) return;
    localStorage.setItem('eldersea-seen-news-key', latestNewsKey);
    setSeenNewsKey(latestNewsKey);
  }, [latestNewsKey]);

  const scrollToNews = useCallback(() => {
    markNewsSeen();
    newsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [markNewsSeen]);

  useEffect(() => {
    const el = newsSectionRef.current;
    if (!el || !hasUnreadNews || typeof IntersectionObserver === 'undefined') {
      return undefined;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          markNewsSeen();
        }
      },
      { threshold: 0.25 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasUnreadNews, markNewsSeen]);

  return (
    <div ref={homeRootRef} className="home-view fade-in">
      <div className="home-inner">
        {/* ── FULL-HEIGHT 2-COLUMN SPATIAL HERO STAGE ── */}
        <section ref={heroStageRef} className="home-hero-stage">
          <div className="home-hero-grid">
            <div className="home-hero-left">
              <span className="spatial-eyebrow">
                <Gamepad2 size={12} />
                <span>Minecraft 1.20.1</span>
              </span>

              <h1 className="home-editorial-h1">
                {language === 'en' ? (
                  <>
                    Board the seas of
                    <br />
                    ElderSea.
                  </>
                ) : (
                  <>
                    Prenez la mer sur
                    <br />
                    ElderSea.
                  </>
                )}
              </h1>

              <p className="home-micro-copy">
                {language === 'en'
                  ? 'Mods, updates and Java 17 synced automatically in one click.'
                  : 'Mods, mises à jour et environnement Java synchronisés automatiquement en un clic.'}
              </p>

              {/* Primary Play + Settings Capsule */}
              <div className="home-action-row">
                <button
                  type="button"
                  className="frosted-primary-btn home-play-cta"
                  onClick={handleLaunch}
                  disabled={isLaunching || gameRunning}
                >
                  <Play size={16} fill="currentColor" />
                  <span>
                    {gameRunning
                      ? isLaunching
                        ? t.launching
                        : t.in_game
                      : isLaunching
                        ? t.launching
                        : t.play}
                  </span>
                </button>

                <button
                  type="button"
                  className="frosted-secondary-pill-cfg"
                  onClick={onOpenSettings}
                >
                  <SlidersHorizontal size={14} />
                  <span>{t.settings}</span>
                </button>
              </div>

              {/* Flores Studio-style Mini Strip (Friends Quick Bar or Login CTA) */}
              {isLoggedIn ? (
                <div className="hero-mini-strip">
                  {sortedQuickFriends.length > 0 ? (
                    <div className="mini-strip-thumbs">
                      {sortedQuickFriends.slice(0, 5).map((friend) => {
                        const online = isFriendOnline(friend);
                        return (
                          <button
                            key={friend}
                            type="button"
                            className="mini-thumb-tile"
                            onClick={() => {
                              setActiveChatFriend(friend);
                              setActiveTab('friends');
                            }}
                            title={`${friend} (${online ? t.online : t.offline})`}
                          >
                            <img
                              src={`https://minotar.net/avatar/${friend}/32`}
                              alt={friend}
                              className="mini-friend-avatar"
                            />
                            <span className={`mini-friend-dot ${online ? 'is-online' : ''}`} />
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="mini-strip-empty">
                      <Users size={15} />
                      <span>{t.friends_chat}</span>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => setActiveTab('friends')}
                    className="mini-strip-more"
                  >
                    <span>
                      {sortedQuickFriends.length > 0
                        ? `${sortedQuickFriends.filter(isFriendOnline).length} ${language === 'en' ? 'online' : 'en ligne'}`
                        : language === 'en'
                          ? 'View friends'
                          : 'Voir mes amis'}
                    </span>
                    <ArrowRight size={13} />
                  </button>
                </div>
              ) : (
                <div className="hero-mini-strip">
                  <div className="mini-strip-empty" style={{ paddingLeft: '6px' }}>
                    <span>
                      {language === 'en'
                        ? 'Sign in with your ElderSea account to play'
                        : 'Connectez-vous avec votre compte ElderSea pour jouer'}
                    </span>
                  </div>
                  <button type="button" onClick={onOpenAuth} className="mini-strip-more">
                    <span>{t.connexion}</span>
                    <ArrowRight size={13} />
                  </button>
                </div>
              )}
            </div>

            <div className="home-hero-right">
              <img
                src="logo.png"
                alt="ElderSea"
                onClick={triggerLogoBoing}
                onAnimationEnd={() => setLogoBoing(false)}
                className={`home-floating-logo ${logoBoing ? 'is-boinging' : ''}`}
              />
            </div>
          </div>

          {newsList.length > 0 && (
            <div className="home-scroll-bar">
              {hasUnreadNews ? (
                <button
                  type="button"
                  onClick={scrollToNews}
                  className="home-new-news-alert"
                >
                  <span className="status-dot online" />
                  <Sparkles size={13} />
                  <span className="home-new-news-text">
                    {language === 'en' ? 'New article:' : 'Nouvelle actualité :'}{' '}
                    <strong>{latestNews?.title}</strong>
                  </span>
                  <span className="home-new-news-cta">
                    {language === 'en' ? 'Read' : 'Voir'} <ChevronDown size={13} />
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={scrollToNews}
                  className="home-scroll-hint-btn"
                >
                  <span>{t.latest_news}</span>
                  <ChevronDown size={14} />
                </button>
              )}
            </div>
          )}
        </section>

        {/* ── BELOW FOLD: NEWS SECTION (HIDDEN UNTIL SCROLL) ── */}
        <section id="home-news-section" ref={newsSectionRef} className="home-news-section">
          <div className="home-news-header">
            <div>
              <span className="spatial-eyebrow">
                <Newspaper size={12} />
                <span>{language === 'en' ? 'Updates & Announcements' : 'Journal & Annonces'}</span>
              </span>
              <h2 className="home-news-h2">{t.latest_news}</h2>
            </div>
            {newsList.length > 0 && (
              <span className="spatial-version-pill font-mono-tech" style={{ fontSize: '11.5px', padding: '4px 12px' }}>
                {newsList.length} {newsList.length > 1 ? 'articles' : 'article'}
              </span>
            )}
          </div>

          {newsList.length === 0 ? (
            <div className="smoked-glass-panel" style={{ padding: '40px 24px', textAlign: 'center', color: 'rgba(255,255,255,0.52)', fontSize: '13.5px' }}>
              {language === 'en' ? 'No news published yet.' : 'Aucune actualité pour le moment.'}
            </div>
          ) : (
            <div className="home-news-grid stagger-grid">
              {newsList.map((item, i) => {
                const excerpt = stripHtmlTags(item.content);
                const coverUrl = normalizeNewsImage(item.image);
                return (
                  <article
                    key={item.id || i}
                    className="smoked-glass-panel smoked-glass-card-interactive home-news-card"
                    onClick={() => {
                      markNewsSeen();
                      setSelectedNews(item);
                    }}
                  >
                    {coverUrl && (
                      <div className="home-news-cover">
                        <img
                          src={coverUrl}
                          alt={item.title || 'Actualité'}
                          onError={(e) => {
                            const wrap = e.currentTarget.closest('.home-news-cover');
                            if (wrap) wrap.style.display = 'none';
                          }}
                        />
                      </div>
                    )}
                    <div className="home-news-body">
                      <div className="home-news-meta">
                        <span className="home-news-tag">{item.tag || 'Info'}</span>
                        {item.date && (
                          <span className="home-news-date">
                            <Calendar size={12} />
                            {new Date(item.date).toLocaleDateString(
                              language === 'en' ? 'en-US' : 'fr-FR'
                            )}
                          </span>
                        )}
                      </div>
                      <h3 className="home-news-title">{item.title || 'Nouvelle'}</h3>
                      <p className="home-news-excerpt">
                        {excerpt.length > 125 ? `${excerpt.slice(0, 125)}…` : excerpt}
                      </p>
                      <div className="home-news-footer">
                        <span className="home-news-read">
                          <BookOpen size={13} />
                          <span>{language === 'en' ? 'Read article' : 'Lire la suite'}</span>
                        </span>
                        <ArrowRight size={14} style={{ opacity: 0.6 }} />
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>

      <style dangerouslySetInnerHTML={{ __html: `
        .home-view {
          --hero-p: 0;
          --news-p: 0;
          width: 100%;
          padding: 0 clamp(22px, 4vw, 48px) 52px;
        }

        .home-inner {
          max-width: 1220px;
          margin: 0 auto;
          display: flex;
          flex-direction: column;
        }

        .home-hero-stage {
          min-height: calc(100vh - 66px);
          display: flex;
          flex-direction: column;
          justify-content: center;
          position: relative;
          padding: 18px 0 64px;
        }

        .home-hero-grid {
          display: grid;
          grid-template-columns: 0.96fr 1.04fr;
          align-items: center;
          gap: clamp(20px, 4vw, 48px);
          width: 100%;
        }

        .home-scroll-bar {
          position: absolute;
          left: 0;
          right: 0;
          bottom: 18px;
          display: flex;
          justify-content: center;
          pointer-events: none;
          transform: translate3d(0, calc(var(--hero-p, 0) * 14px), 0) scale(calc(1 - var(--hero-p, 0) * 0.22));
          opacity: max(0, calc(1 - var(--hero-p, 0) * 3.2));
          transition: transform 0.14s var(--ease-spatial), opacity 0.14s ease-out;
          will-change: transform, opacity;
        }

        .home-new-news-alert {
          pointer-events: auto;
          display: inline-flex;
          align-items: center;
          gap: 9px;
          padding: 8px 14px 8px 12px;
          border-radius: 999px;
          background: rgba(20, 22, 28, 0.88);
          border: 1px solid rgba(52, 211, 153, 0.35);
          backdrop-filter: blur(18px);
          color: #ffffff;
          font-size: 12.5px;
          cursor: pointer;
          box-shadow: 0 12px 32px rgba(0, 0, 0, 0.45);
          transition: transform 0.28s var(--ease-spring), border-color 0.2s ease, background 0.2s ease;
          max-width: 90%;
        }

        .home-new-news-alert:hover {
          transform: translateY(-3px) scale(1.03);
          border-color: rgba(52, 211, 153, 0.68);
          background: rgba(26, 29, 36, 0.96);
        }

        .home-new-news-cta svg,
        .home-scroll-hint-btn svg {
          animation: bobCue 1.8s ease-in-out infinite;
        }

        .home-new-news-text {
          color: rgba(255, 255, 255, 0.78);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          max-width: 440px;
        }

        .home-new-news-text strong {
          color: #ffffff;
          font-weight: 600;
        }

        .home-new-news-cta {
          display: inline-flex;
          align-items: center;
          gap: 3px;
          padding: 3px 9px;
          border-radius: 999px;
          background: #eceeef;
          color: #111317;
          font-size: 11px;
          font-weight: 600;
          flex-shrink: 0;
        }

        .home-scroll-hint-btn {
          pointer-events: auto;
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 6px 14px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.1);
          background: rgba(255, 255, 255, 0.04);
          color: rgba(255, 255, 255, 0.56);
          font-size: 11.5px;
          font-weight: 500;
          cursor: pointer;
          transition: all 0.2s var(--ease-spatial);
        }

        .home-scroll-hint-btn:hover {
          color: #ffffff;
          border-color: rgba(255, 255, 255, 0.28);
          background: rgba(255, 255, 255, 0.09);
          transform: translateY(-2px) scale(1.04);
        }

        .home-hero-left {
          display: flex;
          flex-direction: column;
          gap: 16px;
          min-width: 0;
          transform-origin: left center;
          transform: translate3d(0, calc(var(--hero-p, 0) * -28px), 0) scale(calc(1 - var(--hero-p, 0) * 0.16));
          opacity: max(0.02, calc(1 - var(--hero-p, 0) * 1.15));
          filter: blur(calc(var(--hero-p, 0) * 4px));
          transition: transform 0.14s var(--ease-spatial), opacity 0.14s ease-out;
          will-change: transform, opacity;
        }

        .home-editorial-h1 {
          margin: 0;
          font-size: clamp(30px, 3.6vw, 44px);
          font-weight: 500;
          line-height: 1.08;
          letter-spacing: -0.03em;
          color: #ffffff;
          transform-origin: left center;
          transform: scale(calc(1 - var(--hero-p, 0) * 0.06));
          transition: transform 0.14s var(--ease-spatial);
        }

        .home-micro-copy {
          margin: 0;
          font-size: 13.5px;
          color: rgba(255, 255, 255, 0.66);
          line-height: 1.55;
          max-width: 42ch;
          transform-origin: left center;
          transform: scale(calc(1 - var(--hero-p, 0) * 0.08));
          transition: transform 0.14s var(--ease-spatial);
        }

        .home-action-row {
          display: flex;
          align-items: center;
          flex-wrap: wrap;
          gap: 10px;
          margin-top: 4px;
          transform-origin: left center;
          transform: scale(calc(1 - var(--hero-p, 0) * 0.1));
          transition: transform 0.14s var(--ease-spatial);
        }

        .home-play-cta {
          padding: 13px 28px;
          font-size: 14px;
          font-weight: 700;
        }

        .frosted-secondary-pill-cfg {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          padding: 12px 18px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.14);
          background: rgba(255, 255, 255, 0.06);
          color: rgba(255, 255, 255, 0.88);
          font-size: 12px;
          cursor: pointer;
          transition: all 0.3s var(--ease-spring);
        }

        .frosted-secondary-pill-cfg:hover {
          background: rgba(255, 255, 255, 0.14);
          border-color: rgba(255, 255, 255, 0.34);
          color: #ffffff;
          transform: translateY(-2px) scale(1.04);
        }

        .frosted-secondary-pill-cfg:active {
          transform: scale(0.93, 0.89);
        }

        /* Mini Strip directly inspired by Flores Studio */
        .hero-mini-strip {
          display: inline-flex;
          align-items: center;
          gap: 12px;
          padding: 6px 14px 6px 6px;
          border-radius: 16px;
          background: rgba(255, 255, 255, 0.065);
          backdrop-filter: blur(18px);
          border: 1px solid rgba(255, 255, 255, 0.12);
          width: fit-content;
          max-width: 100%;
          margin-top: 4px;
          transform-origin: left center;
          transform: scale(calc(1 - var(--hero-p, 0) * 0.14));
          opacity: max(0.05, calc(1 - var(--hero-p, 0) * 1.15));
          transition: transform 0.14s var(--ease-spatial), opacity 0.14s ease-out;
        }

        .mini-strip-thumbs {
          display: flex;
          align-items: center;
          gap: 6px;
        }

        .mini-thumb-tile {
          position: relative;
          width: 36px;
          height: 36px;
          border-radius: 10px;
          border: 1px solid rgba(255, 255, 255, 0.16);
          background: rgba(255, 255, 255, 0.05);
          padding: 3px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          transition: all 0.32s var(--ease-spring);
        }

        .mini-thumb-tile:hover {
          transform: translateY(-5px) scale(1.16) rotate(-6deg);
          border-color: rgba(255, 255, 255, 0.52);
          background: rgba(255, 255, 255, 0.16);
        }

        .mini-thumb-tile:nth-child(even):hover {
          transform: translateY(-5px) scale(1.16) rotate(6deg);
        }

        .mini-thumb-tile:active {
          transform: scale(0.86);
        }

        .mini-friend-avatar {
          width: 100%;
          height: 100%;
          border-radius: 7px;
          image-rendering: pixelated;
        }

        .mini-friend-dot {
          position: absolute;
          bottom: -2px;
          right: -2px;
          width: 9px;
          height: 9px;
          border-radius: 50%;
          background: #525866;
          border: 2px solid #0e1015;
        }

        .mini-friend-dot.is-online {
          background: #34d399;
          box-shadow: 0 0 6px rgba(52, 211, 153, 0.7);
        }

        .mini-strip-empty {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          padding: 6px 8px;
          font-size: 12px;
          color: rgba(255, 255, 255, 0.66);
        }

        .mini-strip-more {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          border: none;
          background: transparent;
          color: rgba(255, 255, 255, 0.9);
          font-size: 12px;
          font-weight: 600;
          cursor: pointer;
          white-space: nowrap;
          transition: transform 0.2s ease, color 0.2s ease;
        }

        .mini-strip-more:hover {
          color: #ffffff;
          transform: translateX(2px);
        }

        .home-hero-right {
          display: flex;
          align-items: center;
          justify-content: center;
          min-width: 0;
          transform-origin: center center;
          transform: translate3d(0, calc(var(--hero-p, 0) * -38px), 0) scale(calc(1 - var(--hero-p, 0) * 0.28));
          opacity: max(0.02, calc(1 - var(--hero-p, 0) * 1.15));
          filter: blur(calc(var(--hero-p, 0) * 5px));
          transition: transform 0.14s var(--ease-spatial), opacity 0.14s ease-out;
          will-change: transform, opacity;
        }

        .home-floating-logo {
          width: min(100%, 540px);
          max-height: min(60vh, 430px);
          object-fit: contain;
          filter: drop-shadow(0 28px 48px rgba(0, 0, 0, 0.65));
          animation: gentleFloat 6.5s ease-in-out infinite;
          cursor: pointer;
          transition: transform 0.36s var(--ease-spring), filter 0.3s ease;
        }

        .home-floating-logo:hover {
          filter: drop-shadow(0 32px 58px rgba(255, 255, 255, 0.12));
        }

        .home-floating-logo.is-boinging {
          animation: goofyBoing 0.68s var(--ease-spring);
        }

        /* Below-fold News */
        .home-news-section {
          border-top: 1px solid rgba(255, 255, 255, 0.1);
          padding-top: 36px;
          margin-top: 8px;
          display: flex;
          flex-direction: column;
          gap: 20px;
          transform-origin: top center;
          transform: translate3d(0, calc((1 - var(--news-p, 0)) * 24px), 0) scale(calc(0.95 + var(--news-p, 0) * 0.05));
          opacity: calc(0.18 + var(--news-p, 0) * 0.82);
          transition: transform 0.16s var(--ease-spatial), opacity 0.16s ease-out;
          will-change: transform, opacity;
        }

        @media (prefers-reduced-motion: reduce) {
          .home-hero-left,
          .home-hero-right,
          .home-scroll-bar,
          .home-editorial-h1,
          .home-micro-copy,
          .home-action-row,
          .hero-mini-strip,
          .home-news-section {
            transform: none !important;
            filter: none !important;
            opacity: 1 !important;
          }
        }

        .home-news-header {
          display: flex;
          align-items: flex-end;
          justify-content: space-between;
          gap: 16px;
        }

        .home-news-h2 {
          margin: 10px 0 0;
          font-size: 24px;
          font-weight: 600;
          letter-spacing: -0.025em;
          color: #ffffff;
        }

        .home-news-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
          gap: 18px;
          padding: 6px 4px 10px;
          margin: -6px -4px 0;
        }

        .home-news-card {
          display: flex;
          flex-direction: column;
          overflow: hidden;
          cursor: pointer;
          padding: 0;
        }

        .home-news-cover {
          width: 100%;
          height: 160px;
          overflow: hidden;
          background: #060709;
          border-bottom: 1px solid rgba(255, 255, 255, 0.08);
        }

        .home-news-cover img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          display: block;
          transition: transform 0.35s var(--ease-spatial);
        }

        .home-news-card:hover .home-news-cover img {
          transform: scale(1.06) rotate(-0.8deg);
        }

        .home-news-footer svg {
          transition: transform 0.28s var(--ease-spring);
        }

        .home-news-card:hover .home-news-footer svg {
          transform: translateX(4px);
        }

        .home-news-body {
          padding: 20px;
          display: flex;
          flex-direction: column;
          gap: 10px;
          flex: 1;
        }

        .home-news-meta {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
        }

        .home-news-tag {
          padding: 3px 10px;
          border-radius: 999px;
          background: rgba(255, 255, 255, 0.1);
          border: 1px solid rgba(255, 255, 255, 0.14);
          font-size: 11px;
          font-weight: 600;
          color: #ffffff;
        }

        .home-news-date {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          font-size: 11.5px;
          color: rgba(255, 255, 255, 0.48);
        }

        .home-news-title {
          margin: 0;
          font-size: 17px;
          font-weight: 600;
          letter-spacing: -0.02em;
          color: #ffffff;
          line-height: 1.3;
        }

        .home-news-excerpt {
          margin: 0;
          font-size: 13px;
          color: rgba(255, 255, 255, 0.62);
          line-height: 1.55;
          flex: 1;
        }

        .home-news-footer {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding-top: 10px;
          border-top: 1px solid rgba(255, 255, 255, 0.08);
          color: rgba(255, 255, 255, 0.85);
          font-size: 12.5px;
          font-weight: 500;
        }

        .home-news-read {
          display: inline-flex;
          align-items: center;
          gap: 6px;
        }

        @media (max-width: 860px) {
          .home-hero-grid {
            grid-template-columns: 1fr;
            min-height: auto;
            gap: 24px;
          }
          .home-hero-right {
            order: -1;
          }
          .home-floating-logo {
            max-height: 200px;
          }
        }
      `}} />
    </div>
  );
};

export default HomeView;
