import { useState } from 'react';
import { AlertTriangle, Copy, Check, X, ExternalLink, FileText, Terminal } from 'lucide-react';

export default function CrashModal({ isOpen, data, onClose }) {
  const [copied, setCopied] = useState(false);
  const [activeTab, setActiveTab] = useState('logs');

  if (!isOpen || !data) return null;

  const rawLogs = typeof data === 'string' ? data : data.logs || data.message || '';
  const crashReport = typeof data === 'object' ? data.crashReport : null;
  const exitCode = typeof data === 'object' ? data.code : null;

  const displayText = activeTab === 'crashReport' && crashReport ? crashReport : rawLogs;

  const handleCopy = () => {
    const textToCopy = `=== RAPPORT DE CRASH ELDERSEA ===\nDate : ${new Date().toLocaleString()}\nCode de sortie : ${exitCode ?? 'Non spécifié'}\n\n${displayText}`;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(textToCopy);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  };

  const openDiscord = () => {
    if (window.ipcRenderer) {
      window.ipcRenderer.send('open-external-url', 'https://discord.gg/xABVSPdDk5');
    } else {
      window.open('https://discord.gg/xABVSPdDk5', '_blank');
    }
  };

  const renderLogLines = (text) => {
    if (!text) return <span style={{ color: 'rgba(255,255,255,0.5)' }}>Aucune ligne de log disponible.</span>;
    const lines = text.split('\n');
    return lines.map((line, idx) => {
      let color = 'rgba(255,255,255,0.78)';
      const lower = line.toLowerCase();
      if (
        lower.includes('error') ||
        lower.includes('fatal') ||
        lower.includes('exception') ||
        lower.includes('crash') ||
        lower.includes('caused by')
      ) {
        color = '#f87171';
      } else if (lower.includes('warn')) {
        color = '#fbbf24';
      } else if (lower.includes('[mclc]') || lower.includes('[forge]') || lower.includes('[jvm]')) {
        color = '#c4b5fd';
      } else if (lower.includes('[debug]')) {
        color = '#7dd3fc';
      }

      return (
        <div key={idx} style={{ color, display: 'flex', gap: '12px' }}>
          <span
            style={{
              color: 'rgba(255,255,255,0.22)',
              userSelect: 'none',
              width: '36px',
              textAlign: 'right',
              flexShrink: 0
            }}
          >
            {idx + 1}
          </span>
          <span style={{ flex: 1, whiteSpace: 'pre-wrap', wordBreak: 'break-all' }}>{line}</span>
        </div>
      );
    });
  };

  return (
    <div
      className="modal-overlay"
      style={{ zIndex: 12000 }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="spatial-modal-shell"
        style={{
          width: '840px',
          maxWidth: '94vw',
          maxHeight: '90vh',
          display: 'flex',
          flexDirection: 'column',
          borderColor: 'rgba(248, 113, 113, 0.35)'
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '22px 26px 16px',
            borderBottom: '1px solid rgba(255, 255, 255, 0.09)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '16px'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            <div
              style={{
                width: '44px',
                height: '44px',
                borderRadius: '14px',
                background: 'rgba(248, 113, 113, 0.14)',
                border: '1px solid rgba(248, 113, 113, 0.35)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0
              }}
            >
              <AlertTriangle size={22} color="#f87171" />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <h2 style={{ fontSize: '18px', fontWeight: 600, color: '#ffffff', letterSpacing: '-0.02em' }}>
                  Arrêt inattendu du jeu
                </h2>
                {exitCode !== null && exitCode !== undefined && (
                  <span
                    className="font-mono-tech"
                    style={{
                      background: 'rgba(248, 113, 113, 0.16)',
                      border: '1px solid rgba(248, 113, 113, 0.38)',
                      color: '#fecaca',
                      fontSize: '11px',
                      fontWeight: 600,
                      padding: '2px 9px',
                      borderRadius: '999px'
                    }}
                  >
                    Code {exitCode}
                  </span>
                )}
              </div>
              <p style={{ marginTop: '4px', fontSize: '12.5px', color: 'rgba(255,255,255,0.58)' }}>
                Consultez les journaux ci-dessous ou copiez le rapport pour le support Discord.
              </p>
            </div>
          </div>

          <button type="button" onClick={onClose} className="icon-pill-btn">
            <X size={16} />
          </button>
        </div>

        {/* Tabs */}
        {crashReport && (
          <div style={{ display: 'flex', gap: '8px', padding: '12px 26px 0' }}>
            <button
              type="button"
              onClick={() => setActiveTab('logs')}
              className={activeTab === 'logs' ? 'frosted-primary-btn' : 'frosted-secondary-btn'}
              style={{ padding: '7px 14px', fontSize: '12px' }}
            >
              <Terminal size={13} /> <span>Console JVM</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('crashReport')}
              className={activeTab === 'crashReport' ? 'frosted-primary-btn' : 'frosted-secondary-btn'}
              style={{ padding: '7px 14px', fontSize: '12px' }}
            >
              <FileText size={13} /> <span>Rapport de crash</span>
            </button>
          </div>
        )}

        {/* Logs */}
        <div style={{ padding: '16px 26px', flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
          <div
            className="selectable-text font-mono-tech"
            style={{
              flex: 1,
              maxHeight: '380px',
              minHeight: '200px',
              overflowY: 'auto',
              background: '#050608',
              border: '1px solid rgba(255, 255, 255, 0.1)',
              borderRadius: '16px',
              padding: '16px',
              fontSize: '12px',
              lineHeight: 1.6
            }}
          >
            {renderLogLines(displayText)}
          </div>
        </div>

        {/* Footer */}
        <div
          style={{
            padding: '16px 26px 22px',
            borderTop: '1px solid rgba(255, 255, 255, 0.09)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            flexWrap: 'wrap'
          }}
        >
          <button
            type="button"
            onClick={openDiscord}
            className="frosted-secondary-btn"
            style={{ padding: '9px 16px', fontSize: '12.5px' }}
          >
            <ExternalLink size={14} />
            <span>Support Discord</span>
          </button>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <button
              type="button"
              onClick={handleCopy}
              className="frosted-secondary-btn"
              style={{
                padding: '9px 16px',
                fontSize: '12.5px',
                color: copied ? '#34d399' : '#ffffff',
                borderColor: copied ? 'rgba(52,211,153,0.45)' : undefined
              }}
            >
              {copied ? <Check size={14} /> : <Copy size={14} />}
              <span>{copied ? 'Rapport copié !' : 'Copier le rapport'}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="frosted-primary-btn"
              style={{ padding: '9px 22px', fontSize: '12.5px' }}
            >
              Fermer
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
