import { useEffect, useState, useCallback } from 'react';
import { useSettingsStore } from '../store/useStore';
import { translations } from '../translations';
import { Package, RefreshCw, FolderOpen, Search } from 'lucide-react';

const ModsView = () => {
  const { language } = useSettingsStore();
  const t = translations[language] || translations['fr'];
  const [mods, setMods] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const fetchMods = useCallback(async () => {
    if (window.ipcRenderer) {
      try {
        const list = await window.ipcRenderer.invoke('get-mods');
        setMods(Array.isArray(list) ? list : []);
      } catch {
        setMods([]);
      }
    }
    setLoading(false);
    setRefreshing(false);
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchMods();
    }, 0);

    if (window.ipcRenderer) {
      window.ipcRenderer.on('mods-updated', fetchMods);
      return () => {
        clearTimeout(timer);
        window.ipcRenderer.removeAllListeners('mods-updated');
      };
    }
    return () => clearTimeout(timer);
  }, [fetchMods]);

  const openModsFolder = () => {
    window.ipcRenderer?.send('open-folder', 'mods');
  };

  const filteredMods = mods.filter((mod) =>
    !searchQuery.trim()
      ? true
      : mod.name.toLowerCase().includes(searchQuery.trim().toLowerCase())
  );

  if (loading) {
    return (
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%' }}>
        <RefreshCw size={32} className="spin" color="#ffffff" />
      </div>
    );
  }

  return (
    <div style={{ padding: '26px clamp(20px, 4vw, 44px)', height: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      <div style={{ maxWidth: '1200px', width: '100%', margin: '0 auto', display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, gap: '20px' }}>
        <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '14px', flexShrink: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <h2 style={{ fontSize: '24px', fontWeight: 600, letterSpacing: '-0.025em', color: '#ffffff' }}>
              {t.mods}
            </h2>
            <span className="spatial-version-pill font-mono-tech" style={{ fontSize: '11.5px', padding: '4px 10px' }}>
              {mods.length} {t.mods_installed}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
            <div className="spatial-capsule-bar" style={{ padding: '4px 12px', width: '220px', height: '36px' }}>
              <Search size={14} color="rgba(255,255,255,0.48)" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t.search_mods}
                style={{ border: 'none', background: 'transparent', color: '#ffffff', fontSize: '12.5px', outline: 'none', width: '100%' }}
              />
            </div>

            <button
              type="button"
              onClick={openModsFolder}
              className="frosted-secondary-btn"
              style={{ padding: '9px 16px', fontSize: '12.5px' }}
            >
              <FolderOpen size={15} />
              <span>{t.open_folder}</span>
            </button>

            <button
              type="button"
              onClick={fetchMods}
              disabled={refreshing}
              className="frosted-primary-btn"
              style={{ padding: '9px 18px', fontSize: '12.5px' }}
            >
              <RefreshCw size={14} className={refreshing ? 'spin' : ''} />
              <span>{language === 'en' ? 'Refresh' : 'Actualiser'}</span>
            </button>
          </div>
        </header>

        {filteredMods.length === 0 ? (
          <div className="smoked-glass-panel" style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '12px', padding: '40px', textAlign: 'center' }}>
            <div style={{ width: '54px', height: '54px', borderRadius: '16px', background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.14)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Package size={24} color="rgba(255,255,255,0.75)" />
            </div>
            <p style={{ fontSize: '15px', fontWeight: 500, color: '#ffffff' }}>
              {mods.length === 0 ? t.no_mods : language === 'en' ? 'No matching mods' : 'Aucun mod correspondant'}
            </p>
            {mods.length === 0 && (
              <p style={{ fontSize: '13px', color: 'rgba(255,255,255,0.52)', maxWidth: '36ch', lineHeight: 1.5 }}>
                Les mods apparaîtront ici après la première synchronisation du jeu.
              </p>
            )}
          </div>
        ) : (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
              gridAutoRows: 'max-content',
              gap: '12px',
              overflowY: 'auto',
              paddingBottom: '20px',
              paddingRight: '4px',
              flex: 1,
              minHeight: 0
            }}
          >
            {filteredMods.map((mod, i) => (
              <div
                key={mod.name || i}
                className="smoked-glass-panel smoked-glass-card-interactive"
                style={{
                  padding: '14px 16px',
                  borderRadius: '16px',
                  display: 'flex',
                  gap: '12px',
                  alignItems: 'center'
                }}
              >
                <div
                  style={{
                    width: '36px',
                    height: '36px',
                    borderRadius: '11px',
                    background: 'rgba(255,255,255,0.07)',
                    border: '1px solid rgba(255,255,255,0.12)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0
                  }}
                >
                  <Package size={16} color="#ffffff" />
                </div>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div
                    style={{
                      fontSize: '13px',
                      fontWeight: 600,
                      color: '#ffffff',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis'
                    }}
                    title={mod.name}
                  >
                    {mod.name.replace(/\.jar$/i, '')}
                  </div>
                  <div className="font-mono-tech" style={{ fontSize: '10.5px', color: 'rgba(255,255,255,0.42)', marginTop: '2px' }}>
                    .jar
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default ModsView;
