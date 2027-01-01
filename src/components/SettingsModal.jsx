import React from 'react';
import { useSettingsStore } from '../store/useStore';
import { translations } from '../translations';
import { X, Cpu, Globe, Monitor, ShieldCheck, RefreshCw, Sparkles } from 'lucide-react';
import CustomDropdown from './CustomDropdown';
import { getActiveSeasonalEvent } from '../utils/seasonalEvents';
import packageJson from '../../package.json';

const RAM_PRESETS = [4, 6, 8, 12, 16];

const SettingsModal = ({ onClose }) => {
  const {
    ram,
    setRam,
    language,
    setLanguage,
    launchOnStartup,
    setLaunchOnStartup,
    backgroundMode,
    setBackgroundMode,
    showConsole,
    setShowConsole,
    resolution,
    setResolution,
    seasonalMode,
    setSeasonalMode
  } = useSettingsStore();
  const t = translations[language] || translations['fr'];

  const [verifying, setVerifying] = React.useState(false);
  const [progress, setProgress] = React.useState(0);
  const [statusText, setStatusText] = React.useState('');
  const [checkingUpdate, setCheckingUpdate] = React.useState(false);
  const [updateStatusText, setUpdateStatusText] = React.useState('');
  const [todaySeasonalLabel] = React.useState(() => getActiveSeasonalEvent().label);

  React.useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleCheckUpdates = async () => {
    if (checkingUpdate) return;
    setCheckingUpdate(true);
    setUpdateStatusText('Recherche en cours...');
    if (window.ipcRenderer) {
      try {
        const res = await window.ipcRenderer.invoke('check-for-updates-manual');
        if (res && res.status === 'available') {
          setUpdateStatusText(`Nouvelle version v${res.version} disponible !`);
        } else if (res && res.version) {
          setUpdateStatusText(`À jour (v${res.version})`);
        } else {
          setUpdateStatusText('À jour !');
        }
      } catch (err) {
        setUpdateStatusText(`Erreur : ${err.message}`);
      }
    } else {
      setUpdateStatusText('À jour !');
    }
    setCheckingUpdate(false);
  };

  React.useEffect(() => {
    if (window.ipcRenderer) {
      const handleProgress = (_, data) => {
        const pct = Math.round((data.completed / data.total) * 100);
        setProgress(pct);
        setStatusText((prev) => {
          const successMsg = t.integrity_success || 'Tous les fichiers sont valides !';
          const errorPrefix = t.integrity_error || 'Échec de la vérification : ';
          if (prev === successMsg || prev.startsWith(errorPrefix)) return prev;
          return `${t.integrity_verifying || 'Vérification en cours...'} (${pct}%)`;
        });
      };

      window.ipcRenderer.on('verify-progress', handleProgress);
      return () => {
        window.ipcRenderer.removeListener('verify-progress', handleProgress);
      };
    }
  }, [t.integrity_verifying, t.integrity_success, t.integrity_error]);

  const handleVerifyIntegrity = async () => {
    if (verifying) return;
    setVerifying(true);
    setProgress(0);
    setStatusText(t.integrity_init || 'Initialisation...');
    try {
      const result = await window.ipcRenderer.invoke('verify-files');
      if (result.success) {
        setStatusText(t.integrity_success || 'Tous les fichiers sont valides !');
      } else {
        setStatusText(`${t.integrity_error || 'Échec : '}${result.error}`);
      }
    } catch {
      setStatusText('Erreur de communication avec le launcher.');
    }
    setVerifying(false);
  };

  const resOptions = [
    {
      value: 'auto',
      label:
        language === 'en'
          ? 'Default (Resizable window)'
          : 'Par défaut (Fenêtré libre modulable)'
    },
    { value: '1280x720', label: '1280 × 720 (HD - Fenêtré)' },
    { value: '1600x900', label: '1600 × 900 (Fenêtré)' },
    { value: '1920x1080', label: '1920 × 1080 (Full HD)' },
    { value: '2560x1440', label: '2560 × 1440 (2K QHD)' },
    { value: '3840x2160', label: '3840 × 2160 (4K UHD)' },
    {
      value: 'fullscreen',
      label:
        language === 'en'
          ? 'Maximized (Resizable window)'
          : 'Plein écran modulable (Agrandie)'
    }
  ];

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="spatial-modal-shell"
        style={{
          width: '680px',
          maxWidth: '94vw',
          maxHeight: '90vh',
          display: 'flex',
          flexDirection: 'column',
          padding: '20px 24px'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingBottom: '12px', borderBottom: '1px solid rgba(255,255,255,0.09)' }}>
          <div>
            <h2 style={{ fontSize: '19px', fontWeight: 600, color: '#ffffff', letterSpacing: '-0.02em' }}>
              {t.settings}
            </h2>
            <p className="font-mono-tech" style={{ fontSize: '11px', color: 'rgba(255,255,255,0.46)', marginTop: '2px' }}>
              ElderSea Launcher v{packageJson.version}
            </p>
          </div>

          <button type="button" onClick={onClose} className="icon-pill-btn" aria-label="Fermer">
            <X size={16} />
          </button>
        </div>

        <div style={{ flex: 1, overflowY: 'auto', padding: '14px 10px 12px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {/* Row: Language & Resolution */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.35fr', gap: '12px' }}>
            <div style={cardSectionStyle}>
              <label style={cardLabelStyle}>
                <Globe size={14} /> <span>{t.language}</span>
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px', background: 'rgba(0,0,0,0.35)', padding: '4px', borderRadius: '999px', border: '1px solid rgba(255,255,255,0.1)' }}>
                {[
                  { value: 'fr', label: 'Français' },
                  { value: 'en', label: 'English' }
                ].map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setLanguage(opt.value)}
                    style={{
                      padding: '8px 10px',
                      borderRadius: '999px',
                      border: 'none',
                      background: language === opt.value ? '#eceeef' : 'transparent',
                      color: language === opt.value ? '#111317' : 'rgba(255,255,255,0.72)',
                      fontSize: '12.5px',
                      fontWeight: language === opt.value ? 600 : 500,
                      cursor: 'pointer',
                      transition: 'all 0.2s ease'
                    }}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div style={cardSectionStyle}>
              <label style={cardLabelStyle}>
                <Monitor size={14} /> <span>{t.game_resolution}</span>
              </label>
              <CustomDropdown
                value={resolution || '1280x720'}
                onChange={setResolution}
                options={resOptions}
              />
            </div>
          </div>

          {/* RAM Slider + Presets */}
          <div style={cardSectionStyle}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <label style={cardLabelStyle}>
                <Cpu size={14} /> <span>{t.ram}</span>
              </label>
              <span className="font-mono-tech" style={{ fontSize: '14px', fontWeight: 700, color: '#ffffff' }}>
                {ram} Go
              </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
              <input
                type="range"
                min="2"
                max="16"
                step="1"
                value={ram}
                onChange={(e) => setRam(parseInt(e.target.value, 10))}
                style={{ flex: 1, minWidth: '180px', accentColor: '#eceeef', cursor: 'pointer' }}
              />
              <div style={{ display: 'flex', gap: '6px' }}>
                {RAM_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setRam(preset)}
                    style={{
                      padding: '5px 10px',
                      borderRadius: '999px',
                      border:
                        ram === preset
                          ? '1px solid #eceeef'
                          : '1px solid rgba(255,255,255,0.12)',
                      background:
                        ram === preset ? '#eceeef' : 'rgba(255,255,255,0.04)',
                      color: ram === preset ? '#111317' : 'rgba(255,255,255,0.72)',
                      fontSize: '11.5px',
                      fontWeight: 600,
                      cursor: 'pointer'
                    }}
                  >
                    {preset} Go
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Behavior Toggles */}
          <div style={{ ...cardSectionStyle, gap: '8px' }}>
            {[
              {
                label: t.startup,
                checked: launchOnStartup,
                onToggle: (val) => {
                  setLaunchOnStartup(val);
                  window.ipcRenderer?.send('set-launch-on-startup', val);
                }
              },
              {
                label: t.bg_mode,
                checked: backgroundMode,
                onToggle: (val) => {
                  setBackgroundMode(val);
                  window.ipcRenderer?.send('set-background-mode', val);
                }
              },
              {
                label: t.show_console,
                checked: showConsole,
                onToggle: (val) => {
                  setShowConsole(val);
                  window.ipcRenderer?.send('set-show-console', val);
                }
              }
            ].map((item) => (
              <div
                key={item.label}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '14px',
                  padding: '2px 0'
                }}
              >
                <span style={{ fontSize: '13px', color: 'rgba(255,255,255,0.88)', fontWeight: 500 }}>
                  {item.label}
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={item.checked}
                  onClick={() => item.onToggle(!item.checked)}
                  className={`spatial-switch ${item.checked ? 'is-on' : ''}`}
                >
                  <span className="spatial-switch-thumb" />
                </button>
              </div>
            ))}
          </div>

          {/* Seasonal Events Selector */}
          <div style={{ ...cardSectionStyle, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: '14px' }}>
            <div>
              <label style={cardLabelStyle}>
                <Sparkles size={14} /> <span>{language === 'en' ? 'Seasonal events' : 'Événements saisonniers'}</span>
              </label>
              <span style={{ fontSize: '11.5px', color: 'rgba(255,255,255,0.48)', marginTop: '2px', display: 'block' }}>
                {language === 'en' ? 'Auto: ' : 'Aujourd’hui : '}
                {todaySeasonalLabel}
              </span>
            </div>
            <div style={{ width: '245px', flexShrink: 0 }}>
              <CustomDropdown
                direction="up"
                value={seasonalMode || 'auto'}
                onChange={setSeasonalMode}
                options={[
                  { value: 'auto', label: language === 'en' ? 'Automatic (Calendar)' : 'Automatique (Calendrier)' },
                  { value: 'christmas', label: 'Décembre — Flocons' },
                  { value: 'halloween', label: 'Octobre — Toiles & Araignée' },
                  { value: 'easter', label: 'Pâques — Œufs & Lapin' },
                  { value: 'valentine', label: 'Saint-Valentin — Cœurs' },
                  { value: 'newyear', label: 'Nouvel An — Feux & Étoiles' },
                  { value: 'spring', label: 'Printemps — Cerisiers' },
                  { value: 'music', label: 'Fête de la Musique' },
                  { value: 'bastille', label: '14 Juillet — Feux d’artifice' },
                  { value: 'summer', label: 'Été — Lucioles' },
                  { value: 'autumn', label: 'Automne — Feuilles' },
                  { value: 'carnival', label: 'Carnaval — Confettis' },
                  { value: 'off', label: language === 'en' ? 'Disabled' : 'Désactivé' }
                ]}
              />
            </div>
          </div>

          {/* Maintenance Row */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            <div style={cardSectionStyle}>
              <label style={cardLabelStyle}>
                <ShieldCheck size={14} /> <span>{t.integrity_label}</span>
              </label>
              <p style={{ fontSize: '12px', color: 'rgba(255,255,255,0.52)', lineHeight: 1.45 }}>
                {t.integrity_desc}
              </p>
              <button
                type="button"
                onClick={handleVerifyIntegrity}
                disabled={verifying}
                className="frosted-secondary-btn"
                style={{ padding: '9px 14px', fontSize: '12px', width: '100%' }}
              >
                <ShieldCheck size={14} />
                <span>{verifying ? 'Vérification...' : t.integrity_btn}</span>
              </button>
              {verifying && (
                <div style={{ width: '100%', height: '4px', background: 'rgba(255,255,255,0.1)', borderRadius: '999px', overflow: 'hidden' }}>
                  <div style={{ width: `${progress}%`, height: '100%', background: '#eceeef', transition: 'width 0.2s ease' }} />
                </div>
              )}
              {statusText && (
                <div style={{ fontSize: '11.5px', color: 'rgba(255,255,255,0.8)', fontWeight: 500 }}>
                  {statusText}
                </div>
              )}
            </div>

            <div style={cardSectionStyle}>
              <label style={cardLabelStyle}>
                <RefreshCw size={14} /> <span>{t.updates_label}</span>
              </label>
              <p style={{ fontSize: '12px', color: 'rgba(255,255,255,0.52)', lineHeight: 1.45 }}>
                {t.updates_desc}
              </p>
              <button
                type="button"
                onClick={handleCheckUpdates}
                disabled={checkingUpdate}
                className="frosted-secondary-btn"
                style={{ padding: '9px 14px', fontSize: '12px', width: '100%' }}
              >
                <RefreshCw size={14} className={checkingUpdate ? 'spin' : ''} />
                <span>{checkingUpdate ? 'Recherche...' : t.updates_btn}</span>
              </button>
              {updateStatusText && (
                <div style={{ fontSize: '11.5px', color: 'rgba(255,255,255,0.8)', fontWeight: 500 }}>
                  {updateStatusText}
                </div>
              )}
            </div>
          </div>
        </div>

        <div style={{ paddingTop: '12px', borderTop: '1px solid rgba(255,255,255,0.09)', display: 'flex', justifyContent: 'flex-end' }}>
          <button
            type="button"
            className="frosted-primary-btn"
            onClick={onClose}
            style={{ padding: '10px 26px' }}
          >
            {t.save}
          </button>
        </div>
      </div>
    </div>
  );
};

const cardSectionStyle = {
  background: 'rgba(255, 255, 255, 0.04)',
  border: '1px solid rgba(255, 255, 255, 0.1)',
  borderRadius: '16px',
  padding: '12px 14px',
  display: 'flex',
  flexDirection: 'column',
  gap: '8px'
};

const cardLabelStyle = {
  fontSize: '12px',
  color: 'rgba(255, 255, 255, 0.72)',
  display: 'flex',
  alignItems: 'center',
  gap: '7px',
  fontWeight: 600
};

export default SettingsModal;
