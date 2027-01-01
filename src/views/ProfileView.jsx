import React, { useState } from 'react';
import { useAuthStore, useSettingsStore } from '../store/useStore';
import { translations } from '../translations';
import { firebaseService } from '../services/firebase';
import {
  User,
  ShieldCheck,
  Mail,
  Calendar,
  Lock,
  Eye,
  EyeOff,
  Key,
  Users,
  UserPlus,
  LogOut,
  Check,
  RefreshCw,
  Sparkles
} from 'lucide-react';

const ProfileView = ({ onOpenAuth }) => {
  const { user, logout, accounts, switchAccount, updateUser } = useAuthStore();
  const { language } = useSettingsStore();
  const t = translations[language] || translations['fr'];

  const [showPwd, setShowPwd] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [status, setStatus] = useState({ type: '', msg: '' });
  const [isPremium, setIsPremium] = useState(Boolean(user?.isPremium));
  const [liveRank, setLiveRank] = useState(user?.rank || '');
  const [syncingProfile, setSyncingProfile] = useState(false);

  const effectiveAccounts = React.useMemo(() => {
    if (!user) return [];
    const list = Array.isArray(accounts) ? [...accounts] : [];
    if (!list.some((a) => (a.pseudo || '').toLowerCase() === (user.pseudo || '').toLowerCase())) {
      list.unshift(user);
    }
    return list;
  }, [accounts, user]);

  const userPseudo = user?.pseudo || '';

  const refreshLiveProfile = React.useCallback(async () => {
    if (!userPseudo) return;
    setSyncingProfile(true);
    if (window.ipcRenderer) {
      try {
        const result = await window.ipcRenderer.invoke('check-mojang', userPseudo);
        setIsPremium(!!result);
      } catch {
        /* ignore mojang check */
      }
    }
    try {
      const found = await firebaseService.syncAndFetchLiveUser(userPseudo);
      if (found) {
        const resolvedRank = found.rank || 'Pirate';
        setLiveRank(resolvedRank);
        if (typeof found.isPremium === 'boolean') {
          setIsPremium(found.isPremium);
        }
        const cur = useAuthStore.getState().user;
        updateUser({
          id: found.id,
          rank: resolvedRank,
          email: found.email || cur?.email,
          createdAt: found.createdAt || cur?.createdAt,
          thallis: found.thallis ?? 0,
          balance: found.balance ?? 0,
          isPremium: found.isPremium,
          isAdmin: found.isAdmin
        });
      }
    } catch {
      /* ignore */
    }
    setSyncingProfile(false);
  }, [userPseudo, updateUser]);

  React.useEffect(() => {
    const initTimer = setTimeout(() => {
      refreshLiveProfile();
    }, 0);
    const interval = setInterval(refreshLiveProfile, 15000);
    return () => {
      clearTimeout(initTimer);
      clearInterval(interval);
    };
  }, [refreshLiveProfile]);

  const formatDate = (dateStr) => {
    if (!dateStr) return '—';
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return dateStr;
      return d.toLocaleDateString(language === 'en' ? 'en-US' : 'fr-FR', {
        day: 'numeric',
        month: 'long',
        year: 'numeric'
      });
    } catch {
      return dateStr;
    }
  };

  if (!user) return null;

  const handleUpdatePassword = async () => {
    if (!currentPassword) {
      setStatus({ type: 'error', msg: 'Veuillez saisir votre mot de passe actuel.' });
      return;
    }
    if (!newPassword || newPassword !== confirmPassword) {
      setStatus({ type: 'error', msg: 'Les nouveaux mots de passe ne correspondent pas.' });
      return;
    }

    try {
      setStatus({ type: '', msg: 'Vérification...' });
      try {
        await firebaseService.login(user.pseudo, currentPassword);
      } catch {
        setStatus({ type: 'error', msg: 'Mot de passe actuel incorrect.' });
        return;
      }

      const success = await firebaseService.updatePassword(user.pseudo, newPassword);
      if (success) {
        setStatus({ type: 'success', msg: 'Mot de passe mis à jour !' });
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
      } else {
        throw new Error('Erreur de mise à jour');
      }
    } catch {
      setStatus({ type: 'error', msg: 'Erreur lors de la mise à jour.' });
    }
  };

  return (
    <div style={{ padding: '26px clamp(20px, 4vw, 44px) 44px', height: '100%', overflowY: 'auto' }}>
      <div style={{ maxWidth: '1040px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '22px' }}>
        <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <h2 style={{ fontSize: '24px', fontWeight: 600, letterSpacing: '-0.025em', color: '#ffffff' }}>
              {t.profile}
            </h2>
            <p style={{ fontSize: '13px', color: 'rgba(255,255,255,0.52)', marginTop: '3px' }}>
              {language === 'en' ? 'Account details, security and saved sessions' : 'Identité du compte, sécurité et gestion des sessions'}
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button
              type="button"
              onClick={refreshLiveProfile}
              className="icon-pill-btn"
              title="Actualiser le grade et le profil"
            >
              <RefreshCw size={15} className={syncingProfile ? 'spin' : ''} />
            </button>
            {onOpenAuth && (
              <button
                type="button"
                onClick={onOpenAuth}
                className="frosted-secondary-btn"
                style={{ padding: '9px 16px', fontSize: '12.5px' }}
              >
                <UserPlus size={15} />
                <span>{t.add_account}</span>
              </button>
            )}
          </div>
        </header>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.15fr', gap: '22px', alignItems: 'start' }}>
          {/* LEFT: IDENTITY + MULTI-ACCOUNT */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
            <div className="smoked-glass-panel" style={{ padding: '28px', display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: '14px' }}>
              <img
                src={`https://minotar.net/avatar/${user.pseudo}/128`}
                alt={user.pseudo}
                style={{
                  width: '104px',
                  height: '104px',
                  borderRadius: '22px',
                  imageRendering: 'pixelated',
                  background: '#050608',
                  border: '1px solid rgba(255,255,255,0.18)',
                  boxShadow: '0 18px 40px rgba(0,0,0,0.55)',
                  transition: 'transform 0.34s var(--ease-spring)'
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.transform = 'scale(1.09) rotate(-5deg)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.transform = 'scale(1) rotate(0deg)';
                }}
              />

              <div>
                <h3 style={{ fontSize: '22px', fontWeight: 700, color: '#ffffff', letterSpacing: '-0.02em' }}>
                  {user.pseudo}
                </h3>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'center', marginTop: '8px' }}>
                  <span className="spatial-eyebrow" style={{ color: '#ffffff', fontWeight: 600 }}>
                    <ShieldCheck size={13} color="#34d399" />
                    <span>{liveRank || user.rank || 'Pirate'}</span>
                  </span>
                  <span
                    className="spatial-eyebrow"
                    style={{
                      background: isPremium ? 'rgba(52,211,153,0.12)' : 'rgba(248,113,113,0.12)',
                      borderColor: isPremium ? 'rgba(52,211,153,0.28)' : 'rgba(248,113,113,0.28)',
                      color: isPremium ? '#6ee7b7' : '#fca5a5'
                    }}
                  >
                    {isPremium ? 'Compte Premium' : 'Compte Crack'}
                  </span>
                </div>
              </div>

              <div style={{ width: '100%', height: '1px', background: 'rgba(255,255,255,0.08)', margin: '6px 0' }} />

              <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '12px', textAlign: 'left' }}>
                <div style={infoCardStyle}>
                  <div style={infoLabelStyle}><Mail size={13} /> {t.email}</div>
                  <div className="selectable-text" style={infoValueStyle}>{user.email}</div>
                </div>
                <div style={infoCardStyle}>
                  <div style={infoLabelStyle}><Calendar size={13} /> {t.created_at}</div>
                  <div style={infoValueStyle}>{formatDate(user.createdAt)}</div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                  <div style={infoCardStyle}>
                    <div style={infoLabelStyle}><Sparkles size={13} /> Thallis</div>
                    <div className="font-mono-tech" style={infoValueStyle}>
                      {Number(user.thallis ?? 0).toLocaleString()}
                    </div>
                  </div>
                  <div style={infoCardStyle}>
                    <div style={infoLabelStyle}>Âmes</div>
                    <div className="font-mono-tech" style={infoValueStyle}>
                      {Number(user.balance ?? 0).toLocaleString()}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {effectiveAccounts.length > 1 && (
              <div className="smoked-glass-panel" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div style={{ fontSize: '13.5px', fontWeight: 600, color: '#ffffff', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Users size={15} />
                  <span>{t.accounts_list}</span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {effectiveAccounts.map((acc) => {
                    const isCurrent =
                      (acc.pseudo || '').toLowerCase() === (user?.pseudo || '').toLowerCase();
                    return (
                      <button
                        key={acc.pseudo}
                        type="button"
                        onClick={() => !isCurrent && switchAccount(acc.pseudo)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '10px',
                          padding: '9px 12px',
                          borderRadius: '12px',
                          border: isCurrent
                            ? '1px solid rgba(255,255,255,0.24)'
                            : '1px solid rgba(255,255,255,0.08)',
                          background: isCurrent
                            ? 'rgba(255,255,255,0.1)'
                            : 'rgba(255,255,255,0.03)',
                          color: '#ffffff',
                          cursor: isCurrent ? 'default' : 'pointer',
                          transition: 'all 0.16s ease'
                        }}
                      >
                        <img
                          src={`https://minotar.net/avatar/${acc.pseudo}/32`}
                          alt={acc.pseudo}
                          style={{ width: '24px', height: '24px', borderRadius: '6px', imageRendering: 'pixelated' }}
                        />
                        <span style={{ flex: 1, textAlign: 'left', fontSize: '13px', fontWeight: 600 }}>
                          {acc.pseudo}
                        </span>
                        {isCurrent ? (
                          <span style={{ fontSize: '11px', color: '#34d399', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                            <Check size={13} /> {t.active}
                          </span>
                        ) : (
                          <span style={{ fontSize: '11.5px', color: 'rgba(255,255,255,0.55)' }}>
                            {t.switch}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* RIGHT: PASSWORD + LOGOUT */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
            <div className="smoked-glass-panel" style={{ padding: '26px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <h4 style={{ fontSize: '16px', fontWeight: 600, color: '#ffffff' }}>
                {t.change_password}
              </h4>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div style={{ position: 'relative' }}>
                  <Key size={15} style={iconLeftStyle} />
                  <input
                    type={showPwd ? 'text' : 'password'}
                    placeholder="Mot de passe actuel (ou code 2FA)"
                    className="frosted-field-input"
                    style={{ paddingLeft: '42px' }}
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                  />
                </div>

                <div style={{ position: 'relative' }}>
                  <Lock size={15} style={iconLeftStyle} />
                  <input
                    type={showPwd ? 'text' : 'password'}
                    placeholder={t.new_password}
                    className="frosted-field-input"
                    style={{ paddingLeft: '42px', paddingRight: '42px' }}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPwd(!showPwd)}
                    style={{
                      position: 'absolute',
                      right: '14px',
                      top: '50%',
                      transform: 'translateY(-50%)',
                      background: 'none',
                      border: 'none',
                      color: 'rgba(255,255,255,0.52)',
                      cursor: 'pointer'
                    }}
                  >
                    {showPwd ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>

                <div style={{ position: 'relative' }}>
                  <Lock size={15} style={iconLeftStyle} />
                  <input
                    type={showPwd ? 'text' : 'password'}
                    placeholder={t.confirm_password}
                    className="frosted-field-input"
                    style={{ paddingLeft: '42px' }}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                  />
                </div>

                {status.msg && (
                  <div
                    style={{
                      padding: '11px 14px',
                      borderRadius: '12px',
                      fontSize: '12.5px',
                      background:
                        status.type === 'error'
                          ? 'rgba(248,113,113,0.12)'
                          : 'rgba(52,211,153,0.12)',
                      color: status.type === 'error' ? '#fca5a5' : '#6ee7b7',
                      border: `1px solid ${
                        status.type === 'error'
                          ? 'rgba(248,113,113,0.3)'
                          : 'rgba(52,211,153,0.3)'
                      }`
                    }}
                  >
                    {status.msg}
                  </div>
                )}

                <button
                  type="button"
                  className="frosted-primary-btn"
                  onClick={handleUpdatePassword}
                  style={{ width: '100%', marginTop: '4px' }}
                >
                  {t.save}
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={logout}
              className="smoked-glass-panel"
              style={{
                padding: '18px 22px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                border: '1px solid rgba(248, 113, 113, 0.25)',
                background: 'rgba(248, 113, 113, 0.06)',
                cursor: 'pointer',
                textAlign: 'left',
                width: '100%'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{ width: '38px', height: '38px', borderRadius: '12px', background: 'rgba(248,113,113,0.14)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#f87171' }}>
                  <LogOut size={18} />
                </div>
                <div>
                  <div style={{ fontSize: '14px', fontWeight: 600, color: '#fecaca' }}>{t.logout}</div>
                  <div style={{ fontSize: '12px', color: 'rgba(254,202,202,0.6)' }}>
                    Fermer la session pour {user.pseudo}
                  </div>
                </div>
              </div>
              <User size={16} color="rgba(254,202,202,0.55)" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

const infoCardStyle = {
  background: 'rgba(255, 255, 255, 0.04)',
  border: '1px solid rgba(255, 255, 255, 0.09)',
  borderRadius: '14px',
  padding: '11px 14px'
};

const infoLabelStyle = {
  fontSize: '11px',
  color: 'rgba(255, 255, 255, 0.48)',
  display: 'flex',
  alignItems: 'center',
  gap: '6px',
  marginBottom: '4px'
};

const infoValueStyle = {
  fontSize: '13.5px',
  fontWeight: 500,
  color: '#ffffff'
};

const iconLeftStyle = {
  position: 'absolute',
  left: '14px',
  top: '50%',
  transform: 'translateY(-50%)',
  color: 'rgba(255, 255, 255, 0.45)'
};

export default ProfileView;
