import React, { useState, useEffect, useMemo } from 'react';
import {
  ShoppingBag,
  Sparkles,
  Search,
  RefreshCw,
  Trash2,
  X,
  Check,
  ExternalLink,
  Plus
} from 'lucide-react';
import { useAuthStore, useSettingsStore } from '../store/useStore';
import { firebaseService, API_BASE } from '../services/firebase';
import CustomDropdown from '../components/CustomDropdown';

const SHOP_CATEGORIES = ['Tous', 'Rangs', 'Cosmétiques', 'Ressources', 'Boosts'];

const ShopView = ({ onOpenAuth }) => {
  const { user, isLoggedIn, updateUser } = useAuthStore();
  const { language } = useSettingsStore();

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeCategory, setActiveCategory] = useState('Tous');
  const [currencyFilter, setCurrencyFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [cart, setCart] = useState(() => {
    try {
      const saved = localStorage.getItem('eldersea-cart');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [showCartModal, setShowCartModal] = useState(false);
  const [selectedItem, setSelectedItem] = useState(null);
  const [showBuyThallisModal, setShowBuyThallisModal] = useState(false);
  const [checkoutLoading, setCheckoutLoading] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem('eldersea-cart', JSON.stringify(cart));
    } catch {
      /* ignore */
    }
  }, [cart]);

  const userPseudo = user?.pseudo || '';

  const loadShopData = React.useCallback(async () => {
    setLoading(true);
    const data = await firebaseService.getShopItems();
    setItems(Array.isArray(data) ? data : []);
    if (isLoggedIn && userPseudo) {
      const liveUser = await firebaseService.syncAndFetchLiveUser(userPseudo);
      if (liveUser) {
        updateUser({
          id: liveUser.id,
          rank: liveUser.rank,
          thallis: liveUser.thallis ?? 0,
          balance: liveUser.balance ?? 0,
          isPremium: liveUser.isPremium,
          isAdmin: liveUser.isAdmin
        });
      }
    }
    setLoading(false);
  }, [isLoggedIn, userPseudo, updateUser]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadShopData();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadShopData]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (activeCategory !== 'Tous' && item.category !== activeCategory) return false;
      const itemCurrency = item.paymentType || 'Thallis';
      if (currencyFilter !== 'all' && itemCurrency !== currencyFilter) return false;
      if (!q) return true;
      return (
        (item.name || '').toLowerCase().includes(q) ||
        (item.desc || '').toLowerCase().includes(q) ||
        (item.category || '').toLowerCase().includes(q)
      );
    });
  }, [items, activeCategory, currencyFilter, searchQuery]);

  const cartCount = cart.reduce((sum, entry) => sum + entry.quantity, 0);

  const calculateTotal = (paymentType) =>
    cart
      .filter((entry) => (entry.item.paymentType || 'Thallis') === paymentType)
      .reduce((sum, entry) => sum + Number(entry.item.price || 0) * entry.quantity, 0);

  const handleAddToCart = (item) => {
    setCart((prev) => {
      const existing = prev.find((i) => i.item.id === item.id);
      if (existing) {
        return prev.map((i) =>
          i.item.id === item.id ? { ...i, quantity: i.quantity + 1 } : i
        );
      }
      return [...prev, { item, quantity: 1 }];
    });
    window.showElderAlert?.(
      `${item.name} ajouté au panier.`,
      'success',
      'Boutique ElderSea'
    );
  };

  const handleCheckout = async () => {
    if (!isLoggedIn || !user) {
      setShowCartModal(false);
      onOpenAuth?.();
      return;
    }

    let resolvedId = user.id;
    let thallisBalance = Number(user.thallis ?? 0);
    let amesBalance = Number(user.balance ?? 0);

    if (!resolvedId) {
      const liveUser = await firebaseService.syncAndFetchLiveUser(user.pseudo);
      if (liveUser) {
        resolvedId = liveUser.id;
        thallisBalance = Number(liveUser.thallis ?? 0);
        amesBalance = Number(liveUser.balance ?? 0);
        updateUser({
          id: liveUser.id,
          rank: liveUser.rank,
          thallis: thallisBalance,
          balance: amesBalance
        });
      }
    }

    if (!resolvedId) {
      window.showElderAlert?.(
        'Impossible de vérifier votre compte auprès du serveur. Réessayez.',
        'error',
        'Erreur compte'
      );
      return;
    }

    const totalThallis = calculateTotal('Thallis');
    const totalAmes = calculateTotal('Âmes');

    if (totalThallis > thallisBalance) {
      window.showElderAlert?.(
        `Solde de Thallis insuffisant (${thallisBalance} disponibles).`,
        'error',
        'Solde insuffisant'
      );
      return;
    }
    if (totalAmes > amesBalance) {
      window.showElderAlert?.(
        `Solde d'Âmes insuffisant (${amesBalance} disponibles).`,
        'error',
        'Solde insuffisant'
      );
      return;
    }

    setCheckoutLoading(true);
    try {
      const data = await firebaseService.checkoutShop(
        resolvedId,
        cart.map((entry) => ({ id: entry.item.id, quantity: entry.quantity }))
      );
      setCart([]);
      setShowCartModal(false);
      updateUser({
        balance: data.balance,
        thallis: data.thallis
      });
      window.showElderAlert?.(
        'Commande validée ! Vos articles vous seront livrés automatiquement en jeu.',
        'success',
        'Achat confirmé'
      );
    } catch (err) {
      window.showElderAlert?.(
        err.message || 'Erreur lors de la validation de la commande.',
        'error',
        'Erreur de paiement'
      );
    }
    setCheckoutLoading(false);
  };

  const openWebShop = () => {
    const url = 'https://eldersea.tekao.fr/boutique';
    if (window.ipcRenderer) {
      window.ipcRenderer.send('open-external-url', url);
    } else {
      window.open(url, '_blank');
    }
  };

  const normalizeItemImg = (img) => {
    if (!img || typeof img !== 'string') return 'logoapp.png';
    const trimmed = img.trim();
    if (!trimmed) return 'logoapp.png';
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.startsWith('data:')) {
      return trimmed.replace(/^https?:\/\/eldersea\.tekao\.fr\/uploads\//i, 'https://eldersea.tekao.fr/api/uploads/');
    }
    return `${API_BASE}${trimmed.startsWith('/') ? trimmed : `/${trimmed}`}`;
  };

  return (
    <div style={{ padding: '26px clamp(20px, 4vw, 44px)', height: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      <div style={{ maxWidth: '1240px', width: '100%', margin: '0 auto', display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, gap: '18px' }}>
        {/* Header */}
        <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '14px', flexShrink: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <h2 style={{ fontSize: '24px', fontWeight: 600, letterSpacing: '-0.025em', color: '#ffffff' }}>
              Boutique
            </h2>
            {isLoggedIn && user && (
              <div className="smoked-glass-panel" style={{ borderRadius: '999px', padding: '5px 8px 5px 14px', display: 'inline-flex', alignItems: 'center', gap: '10px', fontSize: '12.5px' }}>
                <span style={{ color: '#ffffff', fontWeight: 600 }} className="font-mono-tech">
                  {Number(user.thallis ?? 0).toLocaleString()} Thallis
                </span>
                <span style={{ color: 'rgba(255,255,255,0.28)' }}>•</span>
                <span style={{ color: 'rgba(255,255,255,0.78)', fontWeight: 500 }} className="font-mono-tech">
                  {Number(user.balance ?? 0).toLocaleString()} Âmes
                </span>
                <button
                  type="button"
                  onClick={() => setShowBuyThallisModal(true)}
                  className="frosted-primary-btn"
                  style={{ padding: '4px 10px', fontSize: '11px', gap: '4px' }}
                >
                  <Plus size={12} />
                  <span>Recharger</span>
                </button>
              </div>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={loadShopData}
              className="icon-pill-btn"
              title="Actualiser la boutique"
            >
              <RefreshCw size={15} className={loading ? 'spin' : ''} />
            </button>

            <button
              type="button"
              onClick={openWebShop}
              className="frosted-secondary-btn"
              style={{ padding: '9px 15px', fontSize: '12.5px' }}
            >
              <ExternalLink size={14} />
              <span>Site web</span>
            </button>

            <button
              type="button"
              onClick={() => setShowCartModal(true)}
              className={cartCount > 0 ? 'frosted-primary-btn' : 'frosted-secondary-btn'}
              style={{ padding: '9px 16px', fontSize: '12.5px' }}
            >
              <ShoppingBag size={14} />
              <span>Panier ({cartCount})</span>
            </button>
          </div>
        </header>

        {/* Controls Bar */}
        <div className="smoked-glass-panel" style={{ padding: '12px 16px', borderRadius: '20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px', flexShrink: 0 }}>
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            {SHOP_CATEGORIES.map((cat) => {
              const active = activeCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setActiveCategory(cat)}
                  style={{
                    padding: '7px 14px',
                    borderRadius: '999px',
                    border: 'none',
                    background: active ? '#eceeef' : 'rgba(255,255,255,0.04)',
                    color: active ? '#111317' : 'rgba(255,255,255,0.75)',
                    fontSize: '12.5px',
                    fontWeight: active ? 600 : 500,
                    cursor: 'pointer',
                    transition: 'all 0.16s ease'
                  }}
                >
                  {cat}
                </button>
              );
            })}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <div className="spatial-capsule-bar" style={{ padding: '4px 12px', width: '210px', height: '36px' }}>
              <Search size={14} color="rgba(255,255,255,0.48)" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={language === 'en' ? 'Search item...' : 'Rechercher un article...'}
                style={{ border: 'none', background: 'transparent', color: '#ffffff', fontSize: '12.5px', outline: 'none', width: '100%' }}
              />
            </div>

            <div style={{ width: '155px' }}>
              <CustomDropdown
                value={currencyFilter}
                onChange={setCurrencyFilter}
                options={[
                  { value: 'all', label: 'Toutes devises' },
                  { value: 'Thallis', label: 'Thallis' },
                  { value: 'Âmes', label: 'Âmes' }
                ]}
              />
            </div>
          </div>
        </div>

        {/* Content */}
        {loading ? (
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <RefreshCw size={32} className="spin" color="#ffffff" />
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="smoked-glass-panel" style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '14px', padding: '40px', textAlign: 'center' }}>
            <div style={{ width: '58px', height: '58px', borderRadius: '18px', background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.16)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <ShoppingBag size={26} color="#ffffff" />
            </div>
            <h3 style={{ fontSize: '18px', fontWeight: 600, color: '#ffffff' }}>
              {items.length === 0 ? 'Catalogue en cours de préparation' : 'Aucun article trouvé'}
            </h3>
            <p style={{ fontSize: '13px', color: 'rgba(255,255,255,0.58)', maxWidth: '42ch', lineHeight: 1.55 }}>
              {items.length === 0
                ? 'Les articles publiés sur la boutique ElderSea apparaîtront automatiquement ici dès leur mise en ligne.'
                : 'Essayez de modifier vos filtres ou votre recherche.'}
            </p>
            {(activeCategory !== 'Tous' || currencyFilter !== 'all' || searchQuery) && (
              <button
                type="button"
                className="frosted-secondary-btn"
                onClick={() => {
                  setActiveCategory('Tous');
                  setCurrencyFilter('all');
                  setSearchQuery('');
                }}
              >
                Réinitialiser les filtres
              </button>
            )}
          </div>
        ) : (
          <div
            className="stagger-grid"
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))',
              gap: '16px',
              overflowY: 'auto',
              padding: '8px 10px 20px',
              margin: '-4px -6px 0'
            }}
          >
            {filteredItems.map((item) => (
              <div
                key={item.id}
                onClick={() => setSelectedItem(item)}
                className="smoked-glass-panel smoked-glass-card-interactive"
                style={{ overflow: 'hidden', cursor: 'pointer', display: 'flex', flexDirection: 'column', borderRadius: '20px' }}
              >
                <div style={{ height: '150px', position: 'relative', background: '#050608', borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
                  <img
                    src={normalizeItemImg(item.image)}
                    alt={item.name}
                    onError={(e) => {
                      e.currentTarget.src = 'logoapp.png';
                    }}
                    style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                  />
                  {item.badge && (
                    <span style={{ position: 'absolute', top: '10px', left: '10px', padding: '3px 10px', borderRadius: '999px', background: 'rgba(15,17,22,0.86)', border: '1px solid rgba(255,255,255,0.2)', fontSize: '10.5px', fontWeight: 600, color: '#ffffff' }}>
                      {item.badge}
                    </span>
                  )}
                </div>

                <div style={{ padding: '16px', flex: 1, display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <span style={{ fontSize: '11px', color: 'rgba(255,255,255,0.52)', fontWeight: 600 }}>
                    {item.category}
                  </span>
                  <h4 style={{ fontSize: '16px', fontWeight: 600, color: '#ffffff', lineHeight: 1.25 }}>
                    {item.name}
                  </h4>
                  {item.desc && (
                    <p style={{ fontSize: '12.5px', color: 'rgba(255,255,255,0.6)', lineHeight: 1.48, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                      {item.desc}
                    </p>
                  )}

                  <div style={{ marginTop: 'auto', paddingTop: '12px', borderTop: '1px solid rgba(255,255,255,0.08)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
                    <span className="font-mono-tech" style={{ fontSize: '15px', fontWeight: 700, color: '#ffffff' }}>
                      {Number(item.price || 0).toFixed(2).replace(/\.00$/, '')}{' '}
                      <span style={{ fontSize: '11.5px', fontWeight: 500, color: 'rgba(255,255,255,0.65)' }}>
                        {item.paymentType === 'Âmes' ? 'Âmes' : 'Thallis'}
                      </span>
                    </span>
                    <button
                      type="button"
                      className="frosted-primary-btn"
                      style={{ padding: '7px 14px', fontSize: '12px' }}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleAddToCart(item);
                      }}
                    >
                      Ajouter
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Item Details Modal */}
      {selectedItem && (
        <div className="modal-overlay" onClick={() => setSelectedItem(null)}>
          <div
            className="spatial-modal-shell"
            style={{ width: '520px', maxWidth: '94vw', overflow: 'hidden' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ position: 'relative', height: '190px', background: '#050608' }}>
              <img
                src={normalizeItemImg(selectedItem.image)}
                alt={selectedItem.name}
                onError={(e) => {
                  e.currentTarget.src = 'logoapp.png';
                }}
                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
              />
              <button
                type="button"
                onClick={() => setSelectedItem(null)}
                className="icon-pill-btn"
                style={{ position: 'absolute', top: '12px', right: '12px', background: 'rgba(10,12,16,0.8)' }}
              >
                <X size={15} />
              </button>
            </div>
            <div style={{ padding: '22px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <span className="spatial-eyebrow">{selectedItem.category}</span>
                <h3 style={{ fontSize: '20px', fontWeight: 600, color: '#ffffff', marginTop: '8px' }}>
                  {selectedItem.name}
                </h3>
              </div>
              {selectedItem.desc && (
                <p style={{ fontSize: '13.5px', color: 'rgba(255,255,255,0.74)', lineHeight: 1.6, whiteSpace: 'pre-line' }}>
                  {selectedItem.desc}
                </p>
              )}
              {Array.isArray(selectedItem.features) && selectedItem.features.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {selectedItem.features.map((feat) => (
                    <div key={feat} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12.5px', color: 'rgba(255,255,255,0.82)' }}>
                      <Check size={14} color="#34d399" />
                      <span>{feat}</span>
                    </div>
                  ))}
                </div>
              )}
              <div style={{ paddingTop: '14px', borderTop: '1px solid rgba(255,255,255,0.1)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="font-mono-tech" style={{ fontSize: '18px', fontWeight: 700, color: '#ffffff' }}>
                  {Number(selectedItem.price || 0).toFixed(2).replace(/\.00$/, '')}{' '}
                  {selectedItem.paymentType === 'Âmes' ? 'Âmes' : 'Thallis'}
                </span>
                <button
                  type="button"
                  className="frosted-primary-btn"
                  onClick={() => {
                    handleAddToCart(selectedItem);
                    setSelectedItem(null);
                  }}
                >
                  Ajouter au panier
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Cart Modal */}
      {showCartModal && (
        <div className="modal-overlay" onClick={() => setShowCartModal(false)}>
          <div
            className="spatial-modal-shell"
            style={{ width: '500px', maxWidth: '94vw', padding: '24px', display: 'flex', flexDirection: 'column', gap: '16px' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingBottom: '12px', borderBottom: '1px solid rgba(255,255,255,0.1)' }}>
              <h3 style={{ fontSize: '18px', fontWeight: 600, color: '#ffffff', display: 'flex', alignItems: 'center', gap: '9px' }}>
                <ShoppingBag size={18} /> Votre panier
              </h3>
              <button type="button" onClick={() => setShowCartModal(false)} className="icon-pill-btn">
                <X size={15} />
              </button>
            </div>

            {cart.length === 0 ? (
              <div style={{ padding: '34px 14px', textAlign: 'center', color: 'rgba(255,255,255,0.56)', fontSize: '13.5px' }}>
                Votre panier est vide.
              </div>
            ) : (
              <>
                <div style={{ maxHeight: '280px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {cart.map(({ item, quantity }) => (
                    <div
                      key={item.id}
                      style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '14px', padding: '10px 12px' }}
                    >
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontSize: '13.5px', fontWeight: 600, color: '#ffffff' }}>{item.name}</div>
                        <div className="font-mono-tech" style={{ fontSize: '11.5px', color: 'rgba(255,255,255,0.6)' }}>
                          {Number(item.price || 0).toFixed(2).replace(/\.00$/, '')}{' '}
                          {item.paymentType === 'Âmes' ? 'Âmes' : 'Thallis'}
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <button
                          type="button"
                          onClick={() =>
                            setCart((prev) =>
                              prev.map((i) =>
                                i.item.id === item.id
                                  ? { ...i, quantity: Math.max(1, i.quantity - 1) }
                                  : i
                              )
                            )
                          }
                          className="icon-pill-btn"
                          style={{ width: '28px', height: '28px' }}
                        >
                          -
                        </button>
                        <span className="font-mono-tech" style={{ fontSize: '13px', minWidth: '20px', textAlign: 'center' }}>
                          {quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setCart((prev) =>
                              prev.map((i) =>
                                i.item.id === item.id ? { ...i, quantity: i.quantity + 1 } : i
                              )
                            )
                          }
                          className="icon-pill-btn"
                          style={{ width: '28px', height: '28px' }}
                        >
                          +
                        </button>
                        <button
                          type="button"
                          onClick={() => setCart((prev) => prev.filter((i) => i.item.id !== item.id))}
                          className="icon-pill-btn"
                          style={{ width: '28px', height: '28px', color: '#fca5a5' }}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <div style={{ paddingTop: '12px', borderTop: '1px solid rgba(255,255,255,0.1)', display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '13px' }}>
                  {calculateTotal('Thallis') > 0 && (
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: 'rgba(255,255,255,0.65)' }}>Total Thallis :</span>
                      <span className="font-mono-tech" style={{ fontWeight: 700, color: '#ffffff' }}>
                        {calculateTotal('Thallis').toFixed(2).replace(/\.00$/, '')} Thallis
                      </span>
                    </div>
                  )}
                  {calculateTotal('Âmes') > 0 && (
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: 'rgba(255,255,255,0.65)' }}>Total Âmes :</span>
                      <span className="font-mono-tech" style={{ fontWeight: 700, color: '#ffffff' }}>
                        {calculateTotal('Âmes').toFixed(2).replace(/\.00$/, '')} Âmes
                      </span>
                    </div>
                  )}
                  <div style={{ fontSize: '12px', color: '#6ee7b7' }}>
                    Bonus : +{cartCount * 15} Âmes offertes
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '10px' }}>
                  <button
                    type="button"
                    className="frosted-secondary-btn"
                    style={{ flex: 1 }}
                    onClick={() => setCart([])}
                  >
                    Vider
                  </button>
                  <button
                    type="button"
                    className="frosted-primary-btn"
                    style={{ flex: 2 }}
                    disabled={checkoutLoading}
                    onClick={handleCheckout}
                  >
                    {checkoutLoading ? 'Traitement...' : 'Valider la commande'}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Buy Thallis Modal */}
      {showBuyThallisModal && (
        <div className="modal-overlay" onClick={() => setShowBuyThallisModal(false)}>
          <div
            className="spatial-modal-shell"
            style={{ width: '640px', maxWidth: '94vw', padding: '24px', display: 'flex', flexDirection: 'column', gap: '16px' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <h3 style={{ fontSize: '18px', fontWeight: 600, color: '#ffffff', display: 'flex', alignItems: 'center', gap: '9px' }}>
                <Sparkles size={18} /> Recharger des Thallis
              </h3>
              <button type="button" onClick={() => setShowBuyThallisModal(false)} className="icon-pill-btn">
                <X size={15} />
              </button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '12px' }}>
              {[
                { name: 'Mousse', thallis: 500, price: '4.99€' },
                { name: 'Corsaire', thallis: 1200, price: '9.99€' },
                { name: 'Flibustier', thallis: 2500, price: '19.99€' },
                { name: 'Amiral', thallis: 6500, price: '49.99€' }
              ].map((pkg) => (
                <div
                  key={pkg.name}
                  style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.12)', borderRadius: '16px', padding: '14px', textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '8px' }}
                >
                  <div style={{ fontSize: '12px', color: 'rgba(255,255,255,0.6)' }}>{pkg.name}</div>
                  <div className="font-mono-tech" style={{ fontSize: '20px', fontWeight: 700, color: '#ffffff' }}>
                    {pkg.thallis.toLocaleString()}
                  </div>
                  <div style={{ fontSize: '13px', fontWeight: 600, color: 'rgba(255,255,255,0.85)' }}>{pkg.price}</div>
                  <button
                    type="button"
                    className="frosted-primary-btn"
                    style={{ width: '100%', padding: '8px 0', fontSize: '12px' }}
                    onClick={openWebShop}
                  >
                    Acheter
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ShopView;
