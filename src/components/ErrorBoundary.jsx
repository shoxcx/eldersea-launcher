import React from 'react';
import { X, Copy, AlertTriangle } from 'lucide-react';

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, errorInfo: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    this.setState({ errorInfo });
    console.error('ErrorBoundary caught an error', error, errorInfo);
  }

  handleCopy = () => {
    const errText = `${this.state.error}\n\n${this.state.errorInfo?.componentStack}`;
    navigator.clipboard.writeText(errText);
    if (window.showElderAlert) {
      window.showElderAlert(
        "Les informations d'erreur ont été copiées dans le presse-papiers.",
        'success',
        'Copié'
      );
    } else {
      alert('Erreur copiée dans le presse-papier !');
    }
  };

  handleClose = () => {
    this.setState({ hasError: false, error: null, errorInfo: null });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 99999,
            background: 'rgba(5, 6, 8, 0.9)',
            backdropFilter: 'blur(18px)',
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            padding: '20px',
            fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif"
          }}
        >
          <div
            className="spatial-modal-shell"
            style={{
              width: '100%',
              maxWidth: '580px',
              borderColor: 'rgba(248, 113, 113, 0.36)',
              padding: '28px',
              display: 'flex',
              flexDirection: 'column',
              gap: '18px',
              color: '#ffffff'
            }}
          >
            <button
              type="button"
              onClick={this.handleClose}
              className="icon-pill-btn"
              style={{ position: 'absolute', top: '16px', right: '16px' }}
            >
              <X size={16} />
            </button>

            <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
              <div
                style={{
                  background: 'rgba(248, 113, 113, 0.14)',
                  border: '1px solid rgba(248, 113, 113, 0.32)',
                  width: '46px',
                  height: '46px',
                  borderRadius: '14px',
                  color: '#f87171',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0
                }}
              >
                <AlertTriangle size={24} />
              </div>
              <div>
                <h2 style={{ margin: 0, fontSize: '19px', fontWeight: 600, color: '#ffffff' }}>
                  Erreur inattendue
                </h2>
                <div style={{ fontSize: '12.5px', color: 'rgba(255,255,255,0.6)', marginTop: '3px' }}>
                  L'interface a rencontré un problème lors de l'affichage.
                </div>
              </div>
            </div>

            <div
              className="selectable-text font-mono-tech"
              style={{
                background: '#050608',
                border: '1px solid rgba(248, 113, 113, 0.22)',
                borderRadius: '14px',
                padding: '14px',
                fontSize: '12px',
                color: '#fecaca',
                maxHeight: '200px',
                overflowY: 'auto',
                wordBreak: 'break-all'
              }}
            >
              <div style={{ fontWeight: 700, marginBottom: '8px' }}>
                {this.state.error && this.state.error.toString()}
              </div>
              <div style={{ opacity: 0.78, whiteSpace: 'pre-wrap' }}>
                {this.state.errorInfo && this.state.errorInfo.componentStack}
              </div>
            </div>

            <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
              <button
                type="button"
                onClick={this.handleCopy}
                className="frosted-secondary-btn"
                style={{ flex: 1 }}
              >
                <Copy size={15} /> Copier l'erreur
              </button>
              <button
                type="button"
                onClick={this.handleClose}
                className="frosted-primary-btn"
                style={{ flex: 1 }}
              >
                Continuer
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
