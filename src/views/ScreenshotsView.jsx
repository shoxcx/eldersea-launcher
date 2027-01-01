import { useEffect, useState, useCallback } from 'react';
import { useSettingsStore } from '../store/useStore';
import { translations } from '../translations';
import { Camera, RefreshCw, FolderOpen, ExternalLink, Trash2, UploadCloud, Check, Search } from 'lucide-react';

const ScreenshotsView = ({ setFullscreen, setActiveTab }) => {
  const { language } = useSettingsStore();
  const t = translations[language] || translations['fr'];
  const [screenshots, setScreenshots] = useState([]);
  const [loading, setLoading] = useState(true);
  const [uploadStatusMap, setUploadStatusMap] = useState({});
  const [filterText, setFilterText] = useState('');

  const fetchScreenshots = useCallback(async () => {
    if (window.ipcRenderer) {
      try {
        const list = await window.ipcRenderer.invoke('get-screenshots');
        setScreenshots(Array.isArray(list) ? list : []);
      } catch (err) {
        console.error('Fetch error:', err);
      }
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchScreenshots();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchScreenshots]);

  const openFolder = () => {
    window.ipcRenderer?.send('open-folder', 'screenshots');
  };

  const showItem = (e, fullPath) => {
    e.stopPropagation();
    window.ipcRenderer?.send('show-item', fullPath);
  };

  const deleteImg = async (e, fullPath) => {
    e.stopPropagation();
    try {
      const success = await window.ipcRenderer.invoke('delete-screenshot', fullPath);
      if (success) {
        setScreenshots((prev) => prev.filter((s) => s.fullPath !== fullPath));
      } else {
        window.showElderAlert
          ? window.showElderAlert(
              "Impossible de supprimer le fichier. Vérifiez qu'il n'est pas utilisé par un autre programme.",
              'error',
              'Suppression impossible'
            )
          : alert('Impossible de supprimer le fichier.');
      }
    } catch (err) {
      console.error('Delete error:', err);
      window.showElderAlert
        ? window.showElderAlert('Erreur lors de la suppression de la capture.', 'error', 'Erreur')
        : alert('Erreur lors de la suppression.');
    }
  };

  const handleHostScreenshot = async (e, s) => {
    e.stopPropagation();
    if (!window.ipcRenderer) return;

    setUploadStatusMap((prev) => ({ ...prev, [s.fullPath]: 'loading' }));
    try {
      const res = await window.ipcRenderer.invoke('upload-image-to-web', {
        filePath: s.fullPath,
        filename: s.name
      });

      if (res && res.success && res.url) {
        const finalUrl = res.url.replace(
          /^https?:\/\/eldersea\.tekao\.fr\/uploads\//i,
          'https://eldersea.tekao.fr/api/uploads/'
        );
        navigator.clipboard.writeText(finalUrl);

        try {
          const saved = localStorage.getItem('eldersea-hosted-images');
          const list = saved ? JSON.parse(saved) : [];
          const newItem = {
            id: Date.now() + Math.random().toString(36).slice(2, 11),
            url: finalUrl,
            name: s.name.replace(/\.[^/.]+$/, ''),
            timestamp: new Date().toLocaleDateString()
          };
          localStorage.setItem('eldersea-hosted-images', JSON.stringify([newItem, ...list]));
        } catch {
          /* ignore storage error */
        }

        setUploadStatusMap((prev) => ({ ...prev, [s.fullPath]: 'copied' }));
        setTimeout(() => {
          setUploadStatusMap((prev) => ({ ...prev, [s.fullPath]: null }));
        }, 3000);

        if (window.showElderAlert) {
          window.showElderAlert(
            'Votre capture a été hébergée avec succès !\nLe lien direct a été copié dans votre presse-papiers.',
            'success',
            'Capture hébergée'
          );
        }
      } else {
        if (window.showElderAlert) {
          window.showElderAlert(
            "Impossible d'héberger la capture : " + (res.error || 'Erreur de connexion'),
            'error',
            "Échec de l'hébergement"
          );
        } else {
          alert("Échec de l'hébergement : " + (res.error || 'Erreur inconnue'));
        }
        setUploadStatusMap((prev) => ({ ...prev, [s.fullPath]: null }));
      }
    } catch (err) {
      console.error('Upload screenshot error:', err);
      if (window.showElderAlert) {
        window.showElderAlert("Erreur lors de l'envoi de l'image vers le cloud.", 'error', 'Erreur réseau');
      } else {
        alert("Erreur lors de l'envoi vers le cloud.");
      }
      setUploadStatusMap((prev) => ({ ...prev, [s.fullPath]: null }));
    }
  };

  const filtered = screenshots.filter((s) =>
    !filterText.trim() ? true : s.name.toLowerCase().includes(filterText.trim().toLowerCase())
  );

  return (
    <div style={{ padding: '26px clamp(20px, 4vw, 44px)', height: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      <div style={{ maxWidth: '1200px', width: '100%', margin: '0 auto', display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, gap: '20px' }}>
        <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '14px', flexShrink: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <h2 style={{ fontSize: '24px', fontWeight: 600, letterSpacing: '-0.025em', color: '#ffffff' }}>
              {t.captures}
            </h2>
            <span className="spatial-version-pill font-mono-tech" style={{ fontSize: '11.5px', padding: '4px 10px' }}>
              {screenshots.length}
            </span>
            <button
              type="button"
              className="icon-pill-btn"
              onClick={fetchScreenshots}
              title={language === 'en' ? 'Refresh' : 'Rafraîchir'}
            >
              <RefreshCw size={15} className={loading ? 'spin' : ''} />
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
            <div className="spatial-capsule-bar" style={{ padding: '4px 12px', width: '210px', height: '36px' }}>
              <Search size={14} color="rgba(255,255,255,0.48)" />
              <input
                type="text"
                value={filterText}
                onChange={(e) => setFilterText(e.target.value)}
                placeholder={language === 'en' ? 'Filter captures...' : 'Filtrer...'}
                style={{
                  border: 'none',
                  background: 'transparent',
                  color: '#ffffff',
                  fontSize: '12.5px',
                  outline: 'none',
                  width: '100%'
                }}
              />
            </div>

            <button
              type="button"
              className="frosted-primary-btn"
              style={{ padding: '9px 18px', fontSize: '12.5px' }}
              onClick={() => setActiveTab('image-hosting')}
            >
              <UploadCloud size={15} />
              <span>{t.host_images}</span>
            </button>

            <button
              type="button"
              className="frosted-secondary-btn"
              style={{ padding: '9px 18px', fontSize: '12.5px' }}
              onClick={openFolder}
            >
              <FolderOpen size={15} />
              <span>{t.open_folder}</span>
            </button>
          </div>
        </header>

        {loading && screenshots.length === 0 ? (
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <RefreshCw size={34} className="spin" color="#ffffff" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="smoked-glass-panel" style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '14px', padding: '40px' }}>
            <div style={{ width: '54px', height: '54px', borderRadius: '16px', background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.14)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Camera size={24} color="rgba(255,255,255,0.75)" />
            </div>
            <p style={{ fontSize: '15px', fontWeight: 500, color: 'rgba(255,255,255,0.78)' }}>
              {t.no_screenshots}
            </p>
          </div>
        ) : (
          <div
            className="stagger-grid"
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
              gridAutoRows: 'max-content',
              gap: '18px',
              overflowY: 'auto',
              padding: '8px 10px 24px',
              margin: '-4px -6px 0',
              flex: 1,
              minHeight: 0
            }}
          >
            {filtered.map((s, i) => (
              <div
                key={s.fullPath || i}
                className="smoked-glass-panel smoked-glass-card-interactive"
                style={{ overflow: 'hidden', borderRadius: '18px', padding: 0 }}
              >
                <div style={{ height: '165px', background: '#050608', position: 'relative', overflow: 'hidden' }}>
                  <img
                    src={s.url}
                    alt={s.name}
                    onClick={() => setFullscreen(s.url)}
                    style={{ width: '100%', height: '100%', objectFit: 'cover', cursor: 'zoom-in', display: 'block' }}
                  />

                  <div style={{ position: 'absolute', top: '10px', right: '10px', display: 'flex', gap: '6px', zIndex: 10 }}>
                    <button
                      type="button"
                      onClick={(e) => handleHostScreenshot(e, s)}
                      className="shot-action-pill"
                      title={
                        uploadStatusMap[s.fullPath] === 'copied'
                          ? 'Lien hébergé copié !'
                          : 'Héberger et copier le lien'
                      }
                      disabled={uploadStatusMap[s.fullPath] === 'loading'}
                      style={{
                        background:
                          uploadStatusMap[s.fullPath] === 'copied'
                            ? '#10b981'
                            : 'rgba(12, 14, 18, 0.78)',
                        color: '#ffffff',
                        borderColor:
                          uploadStatusMap[s.fullPath] === 'copied'
                            ? '#10b981'
                            : 'rgba(255,255,255,0.2)'
                      }}
                    >
                      {uploadStatusMap[s.fullPath] === 'loading' ? (
                        <RefreshCw size={14} className="spin" />
                      ) : uploadStatusMap[s.fullPath] === 'copied' ? (
                        <Check size={14} />
                      ) : (
                        <UploadCloud size={14} />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={(e) => showItem(e, s.fullPath)}
                      className="shot-action-pill"
                      title="Voir dans le dossier"
                    >
                      <ExternalLink size={14} />
                    </button>

                    <button
                      type="button"
                      onClick={(e) => deleteImg(e, s.fullPath)}
                      className="shot-action-pill is-delete"
                      title="Supprimer"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>

                <div
                  style={{
                    padding: '12px 14px',
                    fontSize: '12px',
                    color: 'rgba(255,255,255,0.72)',
                    background: 'rgba(0,0,0,0.25)',
                    borderTop: '1px solid rgba(255,255,255,0.08)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '8px'
                  }}
                >
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {s.name}
                  </span>
                  {uploadStatusMap[s.fullPath] === 'copied' && (
                    <span
                      style={{
                        color: '#34d399',
                        fontWeight: 600,
                        fontSize: '11px',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        flexShrink: 0
                      }}
                    >
                      <Check size={12} /> {t.host_copied}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <style dangerouslySetInnerHTML={{ __html: `
        .shot-action-pill {
          width: 32px;
          height: 32px;
          border-radius: 999px;
          background: rgba(12, 14, 18, 0.78);
          border: 1px solid rgba(255, 255, 255, 0.2);
          color: #ffffff;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          backdrop-filter: blur(12px);
          transition: all 0.28s var(--ease-spring);
        }
        .shot-action-pill:hover {
          background: #eceeef;
          color: #111317;
          border-color: #ffffff;
          transform: scale(1.14) rotate(-8deg);
        }
        .shot-action-pill:active {
          transform: scale(0.86);
        }
        .shot-action-pill.is-delete:hover {
          background: #ef4444;
          border-color: #ef4444;
          color: #ffffff;
          transform: scale(1.14) rotate(8deg);
        }
      `}} />
    </div>
  );
};

export default ScreenshotsView;
