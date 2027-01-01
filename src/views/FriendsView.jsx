import { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useAuthStore, useSettingsStore } from '../store/useStore';
import { translations } from '../translations';
import {
  UserPlus,
  Inbox,
  MessageSquare,
  Send,
  Trash2,
  Check,
  X,
  Smile,
  Image as ImageIcon,
  Search,
  Eye
} from 'lucide-react';
import popularGifs from '../data/popularGifs.json';

const EMOJIS = [
  '😄', '😂', '😭', '😡', '😱', '👍', '🔥', '🎉', '❤️', '🤔',
  '👑', '🏴‍☠️', '⚓', '🌊', '⚔️', '💎', '🗺️', '☠️', '🦜', '🪙'
];

const cleanGiphyUrl = (url) => {
  if (typeof url !== 'string') return url;
  const trimmed = url.trim();

  if (trimmed.includes('giphy.com')) {
    if (trimmed.includes('/media/')) {
      const parts = trimmed.split('/media/');
      if (parts[1]) {
        const id = parts[1].split('/')[0];
        return `https://media.giphy.com/media/${id}/giphy.gif`;
      }
    }
    if (trimmed.includes('/gifs/')) {
      const parts = trimmed.split('/gifs/');
      if (parts[1]) {
        const firstSegment = parts[1].split('?')[0].split('/')[0];
        const subParts = firstSegment.split('-');
        const id = subParts[subParts.length - 1];
        return `https://media.giphy.com/media/${id}/giphy.gif`;
      }
    }
    if (trimmed.includes('i.giphy.com/')) {
      const id = trimmed.split('i.giphy.com/')[1].split('.')[0];
      return `https://media.giphy.com/media/${id}/giphy.gif`;
    }
    const match = trimmed.match(/\/([a-zA-Z0-9]{10,25})\b/);
    if (match && match[1]) {
      return `https://media.giphy.com/media/${match[1]}/giphy.gif`;
    }
  }
  return trimmed;
};

const isMediaOnly = (text) => {
  if (typeof text !== 'string') return false;
  const cleaned = cleanGiphyUrl(text);
  const t = cleaned.trim();

  if (t.startsWith('http')) {
    const lower = t.toLowerCase();
    return (
      lower.includes('.gif') ||
      lower.includes('.png') ||
      lower.includes('.jpg') ||
      lower.includes('.jpeg') ||
      lower.includes('.webp') ||
      lower.includes('giphy.com') ||
      lower.includes('tenor.co') ||
      lower.includes('tenor.com') ||
      lower.includes('emoji.gg')
    );
  }

  const emojiRegex = /^[\s\p{Emoji_Presentation}\p{Extended_Pictographic}]+$/u;
  return emojiRegex.test(t);
};

const renderMessageContent = (text, onImageClick) => {
  const cleaned = cleanGiphyUrl(text);
  const t = cleaned.trim();
  if (t.startsWith('http')) {
    const isCustomEmoji = t.includes('emoji.gg') || t.includes('/emojis/');
    if (isCustomEmoji) {
      return (
        <img
          src={t}
          alt="custom emoji"
          referrerPolicy="no-referrer"
          onClick={() => onImageClick && onImageClick(t)}
          style={{
            width: '76px',
            height: '76px',
            objectFit: 'contain',
            display: 'block',
            cursor: onImageClick ? 'zoom-in' : 'default',
            transition: 'transform 0.15s ease'
          }}
        />
      );
    }
    return (
      <img
        src={t}
        alt="media"
        referrerPolicy="no-referrer"
        onClick={() => onImageClick && onImageClick(t)}
        style={{
          maxWidth: '100%',
          borderRadius: '14px',
          maxHeight: '190px',
          display: 'block',
          cursor: onImageClick ? 'zoom-in' : 'default',
          border: '1px solid rgba(255,255,255,0.12)',
          transition: 'transform 0.2s ease'
        }}
      />
    );
  }

  const emojiRegex = /^[\s\p{Emoji_Presentation}\p{Extended_Pictographic}]+$/u;
  if (emojiRegex.test(t)) {
    return (
      <span style={{ fontSize: '30px', lineHeight: '1.2', display: 'block' }}>
        {t}
      </span>
    );
  }

  return text;
};

function getNowTimestamp() {
  return Date.now();
}

function sanitizeFriendsDbClient(db) {
  const result = {
    requests: [],
    friends: [],
    messages: Array.isArray(db?.messages) ? db.messages : []
  };
  const friendPairs = new Set();
  (Array.isArray(db?.friends) ? db.friends : []).forEach((f) => {
    if (!f || !f.user1 || !f.user2) return;
    const pair = [f.user1.trim().toLowerCase(), f.user2.trim().toLowerCase()].sort().join('<->');
    if (!friendPairs.has(pair)) {
      friendPairs.add(pair);
      result.friends.push(f);
    }
  });
  const reqKeys = new Set();
  (Array.isArray(db?.requests) ? db.requests : []).forEach((r) => {
    if (!r || !r.from || !r.to) return;
    const fromL = r.from.trim().toLowerCase();
    const toL = r.to.trim().toLowerCase();
    const pair = [fromL, toL].sort().join('<->');
    if (friendPairs.has(pair)) return;
    const dirKey = `${fromL}->${toL}`;
    if (!reqKeys.has(dirKey)) {
      reqKeys.add(dirKey);
      result.requests.push(r);
    }
  });
  return result;
}

const performWebAction = async (currentPseudo, actionType, targetUser, text = '') => {
  try {
    let db = null;
    try {
      const sysRes = await fetch(`https://eldersea.tekao.fr/api/users/12?t=${getNowTimestamp()}`, {
        cache: 'no-store'
      });
      if (sysRes.ok) {
        const u = await sysRes.json();
        if (u && u.bio) db = JSON.parse(u.bio);
      }
    } catch {
      /* ignore */
    }

    if (!db || typeof db !== 'object') db = { requests: [], friends: [], messages: [] };
    if (!Array.isArray(db.requests)) db.requests = [];
    if (!Array.isArray(db.friends)) db.friends = [];
    if (!Array.isArray(db.messages)) db.messages = [];

    const fromL = (currentPseudo || '').toLowerCase().trim();
    const toL = (targetUser || '').toLowerCase().trim();

    if (actionType === 'send-request') {
      const isFriend = db.friends.some(
        (f) =>
          (f.user1.toLowerCase() === fromL && f.user2.toLowerCase() === toL) ||
          (f.user1.toLowerCase() === toL && f.user2.toLowerCase() === fromL)
      );
      if (!isFriend) {
        const hasReverse = db.requests.some(
          (r) => r.from.toLowerCase() === toL && r.to.toLowerCase() === fromL
        );
        if (hasReverse) {
          db.requests = db.requests.filter((r) => {
            const rf = r.from.toLowerCase();
            const rt = r.to.toLowerCase();
            return !((rf === fromL && rt === toL) || (rf === toL && rt === fromL));
          });
          db.friends.push({ user1: currentPseudo, user2: targetUser, timestamp: getNowTimestamp() });
        } else {
          const exists = db.requests.some(
            (r) => r.from.toLowerCase() === fromL && r.to.toLowerCase() === toL
          );
          if (!exists) {
            db.requests.push({ from: currentPseudo, to: targetUser, timestamp: getNowTimestamp() });
          }
        }
      }
    }

    if (actionType === 'accept-request') {
      const matched = db.requests.find((r) => {
        const rf = r.from.toLowerCase();
        const rt = r.to.toLowerCase();
        return (rf === fromL && rt === toL) || (rf === toL && rt === fromL);
      });
      db.requests = db.requests.filter((r) => {
        const rf = r.from.toLowerCase();
        const rt = r.to.toLowerCase();
        return !((rf === fromL && rt === toL) || (rf === toL && rt === fromL));
      });
      const exists = db.friends.some(
        (f) =>
          (f.user1.toLowerCase() === fromL && f.user2.toLowerCase() === toL) ||
          (f.user1.toLowerCase() === toL && f.user2.toLowerCase() === fromL)
      );
      if (!exists && (matched || (currentPseudo && targetUser))) {
        db.friends.push({
          user1: matched ? matched.to : currentPseudo,
          user2: matched ? matched.from : targetUser,
          timestamp: getNowTimestamp()
        });
      }
    }

    if (actionType === 'decline-request' || actionType === 'cancel-request') {
      db.requests = db.requests.filter((r) => {
        const rf = r.from.toLowerCase();
        const rt = r.to.toLowerCase();
        return !((rf === fromL && rt === toL) || (rf === toL && rt === fromL));
      });
    }

    if (actionType === 'delete-friend') {
      db.friends = db.friends.filter((f) => {
        const u1L = f.user1.toLowerCase();
        const u2L = f.user2.toLowerCase();
        return !((u1L === fromL && u2L === toL) || (u1L === toL && u2L === fromL));
      });
    }

    if (actionType === 'send-message') {
      db.messages.push({
        from: currentPseudo,
        to: targetUser,
        message: text,
        timestamp: getNowTimestamp()
      });
      if (db.messages.length > 1000) db.messages = db.messages.slice(db.messages.length - 1000);
    }

    db = sanitizeFriendsDbClient(db);

    try {
      await fetch('https://eldersea.tekao.fr/api/users/12', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bio: JSON.stringify(db) })
      });
    } catch {
      /* ignore */
    }

    return db;
  } catch (err) {
    console.error('Web action failed:', err);
    return null;
  }
};

const FriendsView = ({ setFullscreen, activeChatFriend, setActiveChatFriend, onInspectUser }) => {
  const { user } = useAuthStore();
  const { language } = useSettingsStore();
  const t = translations[language] || translations['fr'];

  const getPseudo = () => {
    if (typeof user === 'string') return user;
    return user?.pseudo || '';
  };
  const currentPseudo = getPseudo();

  const [isRequestsModalOpen, setIsRequestsModalOpen] = useState(false);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [deleteConfirmUser, setDeleteConfirmUser] = useState(null);
  const [friendsFilter, setFriendsFilter] = useState('');

  const [searchPseudo, setSearchPseudo] = useState('');
  const [searchStatus, setSearchStatus] = useState({ type: '', msg: '' });

  const [friendsData, setFriendsData] = useState({ requests: [], friends: [], messages: [] });
  const updateFriendsData = (newData) => {
    if (newData && typeof newData === 'object') {
      setFriendsData(newData);
      window.dispatchEvent(new CustomEvent('friends-data-updated', { detail: newData }));
    }
  };

  const [allApiUsers, setAllApiUsers] = useState([]);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 5000);
    return () => clearInterval(timer);
  }, []);

  const fetchApiUsers = useCallback(async () => {
    try {
      const res = await fetch(`https://eldersea.tekao.fr/api/users?t=${getNowTimestamp()}`, {
        cache: 'no-store'
      });
      if (res.ok) {
        const users = await res.json();
        if (Array.isArray(users)) {
          setAllApiUsers(users.filter((u) => u && u.pseudo && u.pseudo !== 'ElderSea_System'));
        }
      }
    } catch (err) {
      console.error('Failed to fetch API users:', err);
    }
  }, []);

  const [messageText, setMessageText] = useState('');

  const lastSentTimeRef = useRef(0);
  const lastSentTextRef = useRef('');
  const [spamError, setSpamError] = useState('');
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [showGifPicker, setShowGifPicker] = useState(false);
  const [gifSearchQuery, setGifSearchQuery] = useState('');
  const [activeGifCategory, setActiveGifCategory] = useState('Populaire');
  const [customGifUrl, setCustomGifUrl] = useState('');
  const [customGifError, setCustomGifError] = useState('');
  const [gifDisplayLimit, setGifDisplayLimit] = useState(40);
  const [liveGifs, setLiveGifs] = useState([]);
  const [isSearchingLive, setIsSearchingLive] = useState(false);

  useEffect(() => {
    const q = (gifSearchQuery || '').trim();
    if (!q || q.length < 2) {
      return undefined;
    }
    const timer = setTimeout(async () => {
      if (window.ipcRenderer) {
        setIsSearchingLive(true);
        try {
          const results = await window.ipcRenderer.invoke('search-gifs', q);
          if (Array.isArray(results) && results.length > 0) {
            setLiveGifs(results);
          }
        } catch (e) {
          console.error('Live gif search failed:', e);
        } finally {
          setIsSearchingLive(false);
        }
      }
    }, 400);
    return () => clearTimeout(timer);
  }, [gifSearchQuery]);

  const getFilteredGifs = () => {
    const q = (gifSearchQuery || '').toLowerCase().trim();
    const source = liveGifs.length > 0 && q.length >= 2 ? [...liveGifs, ...popularGifs] : popularGifs;
    const seen = new Set();
    return source.filter((gif) => {
      if (!gif || !gif.url || seen.has(gif.url)) return false;
      seen.add(gif.url);
      let matchesCat = true;
      if (activeGifCategory !== 'Tous') {
        matchesCat = (gif.category || '').toLowerCase() === activeGifCategory.toLowerCase();
      }
      if (!matchesCat) return false;
      if (!q) return true;
      return (
        (gif.category || '').toLowerCase().includes(q) ||
        (Array.isArray(gif.tags) && gif.tags.some((tag) => tag.toLowerCase().includes(q)))
      );
    });
  };

  const handleSendCustomGif = (e) => {
    if (e) e.preventDefault();
    const url = customGifUrl.trim();
    if (!url) return;

    const blocked = [
      'nsfw', 'porn', 'xxx', 'hentai', 'nude', 'sexy', 'boobs',
      'penis', 'erotic', 'r18', 'gore', 'blood', 'lewd', 'rule34', 'ecchi', 'sex'
    ];
    const lower = url.toLowerCase();
    if (blocked.some((b) => lower.includes(b))) {
      setCustomGifError('Contenu inapproprié ou non sécurisé interdit.');
      setTimeout(() => setCustomGifError(''), 4000);
      return;
    }

    if (!url.startsWith('http://') && !url.startsWith('https://')) {
      setCustomGifError('Le lien doit débuter par http:// ou https://');
      setTimeout(() => setCustomGifError(''), 4000);
      return;
    }

    if (!isMediaOnly(url)) {
      setCustomGifError('Le lien doit être une image ou un GIF (.gif, .webp, giphy...)');
      setTimeout(() => setCustomGifError(''), 4000);
      return;
    }

    setCustomGifError('');
    setCustomGifUrl('');
    setShowGifPicker(false);
    sendDirectMessage(url);
  };

  const [customEmojis, setCustomEmojis] = useState([]);
  const [loadingEmojis, setLoadingEmojis] = useState(true);
  const [activeEmojiCategory, setActiveEmojiCategory] = useState('Unicode');
  const [emojiSearchQuery, setEmojiSearchQuery] = useState('');

  const chatEndRef = useRef(null);
  const emojiPickerRef = useRef(null);
  const gifPickerRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (
        emojiPickerRef.current &&
        !emojiPickerRef.current.contains(event.target) &&
        !event.target.closest('.emoji-toggle-btn')
      ) {
        setShowEmojiPicker(false);
      }
      if (
        gifPickerRef.current &&
        !gifPickerRef.current.contains(event.target) &&
        !event.target.closest('.gif-toggle-btn')
      ) {
        setShowGifPicker(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    let isMounted = true;
    fetch('https://emoji.gg/api')
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data) && isMounted) {
          setCustomEmojis(data.filter((e) => String(e.category) !== '9'));
        }
        if (isMounted) setLoadingEmojis(false);
      })
      .catch(() => {
        if (isMounted) setLoadingEmojis(false);
      });
    return () => {
      isMounted = false;
    };
  }, []);

    const loadData = useCallback(async () => {
    if (window.ipcRenderer) {
      try {
        const data = await window.ipcRenderer.invoke('friends-get-data');
        if (data && typeof data === 'object') {
          updateFriendsData(sanitizeFriendsDbClient(data));
        }
      } catch (err) {
        console.error('Failed to load friends data:', err);
      }
    } else {
      try {
        const sysRes = await fetch(`https://eldersea.tekao.fr/api/users/12?t=${getNowTimestamp()}`, {
          cache: 'no-store'
        });
        if (sysRes.ok) {
          const userObj = await sysRes.json();
          if (userObj && userObj.bio) {
            const data = JSON.parse(userObj.bio);
            if (data && typeof data === 'object') {
              if (!Array.isArray(data.requests)) data.requests = [];
              if (!Array.isArray(data.friends)) data.friends = [];
              if (!Array.isArray(data.messages)) data.messages = [];
              updateFriendsData(sanitizeFriendsDbClient(data));
            }
          }
        }
      } catch (err) {
        console.error('Failed to load web friends data:', err);
      }
    }
    fetchApiUsers();
  }, [fetchApiUsers]);

  useEffect(() => {
    const initialTimer = setTimeout(() => {
      loadData();
    }, 0);
    const friendsInterval = setInterval(loadData, 4000);
    const usersInterval = setInterval(fetchApiUsers, 2500);
    const onIpcUpdated = (_, data) => {
      if (data && typeof data === 'object') {
        updateFriendsData(sanitizeFriendsDbClient(data));
      }
    };
    if (window.ipcRenderer) {
      window.ipcRenderer.on('friends-data-updated', onIpcUpdated);
    }
    return () => {
      clearTimeout(initialTimer);
      clearInterval(friendsInterval);
      clearInterval(usersInterval);
      if (window.ipcRenderer) {
        window.ipcRenderer.removeListener('friends-data-updated', onIpcUpdated);
      }
    };
  }, [loadData, fetchApiUsers]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [friendsData.messages, activeChatFriend]);

  const handleCloseAddModal = () => {
    setIsAddModalOpen(false);
    setSearchPseudo('');
    setSearchStatus({ type: '', msg: '' });
  };

  const getFriendsList = () => {
    const list = [];
    const curL = (currentPseudo || '').toLowerCase().trim();
    if (!curL || !Array.isArray(friendsData?.friends)) return list;
    friendsData.friends.forEach((f) => {
      if (!f) return;
      const u1 = (f.user1 || '').toLowerCase().trim();
      const u2 = (f.user2 || '').toLowerCase().trim();
      if (u1 === curL && f.user2 && !list.some((p) => p.toLowerCase() === u2)) {
        list.push(f.user2);
      } else if (u2 === curL && f.user1 && !list.some((p) => p.toLowerCase() === u1)) {
        list.push(f.user1);
      }
    });
    return list;
  };

  const getIncomingRequests = () => {
    const curL = (currentPseudo || '').toLowerCase().trim();
    if (!curL || !Array.isArray(friendsData?.requests)) return [];
    const friendSet = new Set(getFriendsList().map((f) => f.toLowerCase().trim()));
    return friendsData.requests.filter(
      (r) =>
        r &&
        r.to &&
        r.from &&
        r.to.toLowerCase().trim() === curL &&
        !friendSet.has(r.from.toLowerCase().trim())
    );
  };

  const getOutgoingRequests = () => {
    const curL = (currentPseudo || '').toLowerCase().trim();
    if (!curL || !Array.isArray(friendsData?.requests)) return [];
    const friendSet = new Set(getFriendsList().map((f) => f.toLowerCase().trim()));
    return friendsData.requests.filter(
      (r) =>
        r &&
        r.from &&
        r.to &&
        r.from.toLowerCase().trim() === curL &&
        !friendSet.has(r.to.toLowerCase().trim())
    );
  };

  const getUserDetails = (pseudo) => {
    const defaultAvatar = `https://minotar.net/avatar/${pseudo || 'steve'}/64`;
    const fallback = {
      online: false,
      lastActive: null,
      rank: 'Joueur',
      balance: 0,
      avatar: defaultAvatar,
      email: '',
      thallis: 0
    };
    if (!pseudo) return fallback;
    const cleanPseudo = String(pseudo).trim().toLowerCase();
    const found = allApiUsers.find(
      (u) => u && u.pseudo && u.pseudo.toLowerCase().trim() === cleanPseudo
    );
    let avatarUrl = defaultAvatar;
    if (
      found &&
      found.avatar &&
      typeof found.avatar === 'string' &&
      (found.avatar.startsWith('http://') || found.avatar.startsWith('https://'))
    ) {
      avatarUrl = found.avatar;
    }

    if (found) {
      const lastActive = found.lastActive || null;
      const isRecent = lastActive
        ? Math.abs(nowMs - new Date(lastActive).getTime()) < 65000
        : false;
      const isOnline = Boolean(
        (found.isOnline === true || found.isOnline === 1 || found.isOnline === '1') && isRecent
      );
      return {
        online: isOnline,
        lastActive,
        rank: found.rank || 'Joueur',
        balance: found.balance || 0,
        avatar: avatarUrl,
        email: found.email || '',
        thallis: found.thallis || 0
      };
    }
    return fallback;
  };

  const getRankColor = (rank) => {
    if (!rank) return 'rgba(255,255,255,0.65)';
    const r = String(rank).toLowerCase();
    if (r.includes('seigneur') || r.includes('admin')) return '#93c5fd';
    if (r.includes('corsaire')) return '#fca5a5';
    if (r.includes('empereur')) return '#fcd34d';
    if (r.includes('guide') || r.includes('builder')) return '#f9a8d4';
    if (r.includes('juge')) return '#6ee7b7';
    if (r.includes('pirate') || r.includes('matelot')) return '#e2e8f0';
    return 'rgba(255,255,255,0.62)';
  };

  const handleAddFriend = async (e) => {
    e.preventDefault();
    if (!searchPseudo.trim()) return;

    if (!currentPseudo) {
      setSearchStatus({ type: 'error', msg: "Veuillez vous connecter avant d'ajouter un ami." });
      return;
    }

    const targetPseudo = searchPseudo.trim();
    const targetL = targetPseudo.toLowerCase();
    const curL = currentPseudo.toLowerCase();

    if (targetL === curL) {
      setSearchStatus({ type: 'error', msg: t.cant_add_self });
      return;
    }

    if (allApiUsers.length > 0) {
      const userExists = allApiUsers.some((u) => u.pseudo && u.pseudo.toLowerCase() === targetL);
      if (!userExists) {
        setSearchStatus({ type: 'error', msg: t.user_not_found });
        return;
      }
    }

    if (getFriendsList().some((f) => f.toLowerCase() === targetL)) {
      setSearchStatus({ type: 'error', msg: t.friend_already });
      return;
    }

    if (getOutgoingRequests().some((r) => r.to.toLowerCase() === targetL)) {
      setSearchStatus({ type: 'error', msg: t.friend_request_sent });
      return;
    }

    setSearchStatus({ type: 'info', msg: 'Envoi...' });

    try {
      let updated = null;
      if (window.ipcRenderer) {
        updated = await window.ipcRenderer.invoke('friends-action', {
          action: 'send-request',
          fromUser: currentPseudo,
          toUser: targetPseudo
        });
      } else {
        updated = await performWebAction(currentPseudo, 'send-request', targetPseudo);
      }
      if (updated) updateFriendsData(updated);
      setSearchStatus({ type: 'success', msg: t.friend_request_sent });
      setSearchPseudo('');
    } catch {
      setSearchStatus({ type: 'error', msg: "Erreur lors de l'ajout." });
    }
  };

  const handleAcceptRequest = async (targetUser) => {
    try {
      const updated = window.ipcRenderer
        ? await window.ipcRenderer.invoke('friends-action', {
            action: 'accept-request',
            fromUser: currentPseudo,
            toUser: targetUser
          })
        : await performWebAction(currentPseudo, 'accept-request', targetUser);
      if (updated) updateFriendsData(updated);
    } catch (err) {
      console.error('Accept request failed:', err);
    }
  };

  const handleDeclineRequest = async (targetUser) => {
    try {
      const updated = window.ipcRenderer
        ? await window.ipcRenderer.invoke('friends-action', {
            action: 'decline-request',
            fromUser: currentPseudo,
            toUser: targetUser
          })
        : await performWebAction(currentPseudo, 'decline-request', targetUser);
      if (updated) updateFriendsData(updated);
    } catch (err) {
      console.error('Decline request failed:', err);
    }
  };

  const handleCancelRequest = async (targetUser) => {
    try {
      const updated = window.ipcRenderer
        ? await window.ipcRenderer.invoke('friends-action', {
            action: 'cancel-request',
            fromUser: currentPseudo,
            toUser: targetUser
          })
        : await performWebAction(currentPseudo, 'cancel-request', targetUser);
      if (updated) updateFriendsData(updated);
    } catch (err) {
      console.error('Cancel request failed:', err);
    }
  };

  const getUnreadCount = (friendPseudo) => {
    const curL = currentPseudo.toLowerCase();
    const sender = friendPseudo.toLowerCase();
    const lastRead = parseInt(localStorage.getItem(`chat_last_read_${curL}_${sender}`) || '0', 10);
    return friendsData.messages.filter(
      (m) =>
        m.to.toLowerCase() === curL && m.from.toLowerCase() === sender && m.timestamp > lastRead
    ).length;
  };

  useEffect(() => {
    if (activeChatFriend && currentPseudo) {
      localStorage.setItem(
        `chat_last_read_${currentPseudo.toLowerCase()}_${activeChatFriend.toLowerCase()}`,
        getNowTimestamp().toString()
      );
    }
  }, [activeChatFriend, currentPseudo, friendsData.messages]);

  const handleConfirmDelete = async () => {
    if (!deleteConfirmUser) return;
    const targetUser = deleteConfirmUser;
    setDeleteConfirmUser(null);
    try {
      const updated = window.ipcRenderer
        ? await window.ipcRenderer.invoke('friends-action', {
            action: 'delete-friend',
            fromUser: currentPseudo,
            toUser: targetUser
          })
        : await performWebAction(currentPseudo, 'delete-friend', targetUser);
      if (updated) updateFriendsData(updated);
      if (activeChatFriend === targetUser) setActiveChatFriend(null);
    } catch (err) {
      console.error('Delete friend failed:', err);
    }
  };

  const sendDirectMessage = async (text) => {
    if (!activeChatFriend || !text.trim()) return;
    try {
      const updated = window.ipcRenderer
        ? await window.ipcRenderer.invoke('friends-send-message', {
            fromUser: currentPseudo,
            toUser: activeChatFriend,
            text: text.trim()
          })
        : await performWebAction(currentPseudo, 'send-message', activeChatFriend, text.trim());
      if (updated) updateFriendsData(updated);
    } catch (err) {
      console.error('Failed to send message:', err);
    }
  };

  const handleSendMessage = async (e) => {
    if (e) e.preventDefault();
    if (!messageText.trim() || !activeChatFriend) return;

    const text = messageText.trim();
    const now = getNowTimestamp();

    if (now - lastSentTimeRef.current < 1500) {
      setSpamError('Veuillez patienter entre chaque message.');
      setTimeout(() => setSpamError(''), 3000);
      return;
    }

    if (
      text.toLowerCase() === lastSentTextRef.current.toLowerCase() &&
      now - lastSentTimeRef.current < 4000
    ) {
      setSpamError('Vous ne pouvez pas envoyer le même message deux fois de suite si vite.');
      setTimeout(() => setSpamError(''), 3000);
      return;
    }

    lastSentTimeRef.current = now;
    lastSentTextRef.current = text;
    setSpamError('');
    setMessageText('');
    await sendDirectMessage(text);
  };

  const getFilteredEmojis = () => {
    const query = emojiSearchQuery.toLowerCase().trim();
    return customEmojis.filter((emoji) => {
      let matchesCategory = false;
      if (activeEmojiCategory === 'Pepe' && String(emoji.category) === '13') matchesCategory = true;
      else if (activeEmojiCategory === 'Animés' && String(emoji.category) === '8') matchesCategory = true;
      else if (activeEmojiCategory === 'Memes' && String(emoji.category) === '3') matchesCategory = true;
      else if (activeEmojiCategory === 'Jeux' && String(emoji.category) === '10') matchesCategory = true;
      else if (activeEmojiCategory === 'Cute' && String(emoji.category) === '15') matchesCategory = true;
      else if (activeEmojiCategory === 'Coeurs' && String(emoji.category) === '20') matchesCategory = true;

      const matchesSearch = !query || emoji.title.toLowerCase().includes(query);
      return matchesCategory && matchesSearch;
    });
  };

  const getChatHistory = () => {
    if (!activeChatFriend) return [];
    const curL = currentPseudo.toLowerCase();
    const chatL = activeChatFriend.toLowerCase();
    return friendsData.messages.filter((m) => {
      const fromL = m.from.toLowerCase();
      const toL = m.to.toLowerCase();
      return (fromL === curL && toL === chatL) || (fromL === chatL && toL === curL);
    });
  };

  const allFriends = getFriendsList();
  const visibleFriends = allFriends
    .filter((f) => (!friendsFilter.trim() ? true : f.toLowerCase().includes(friendsFilter.trim().toLowerCase())))
    .sort((a, b) => Number(getUserDetails(b).online) - Number(getUserDetails(a).online));

  const incoming = getIncomingRequests();
  const outgoing = getOutgoingRequests();
  const activeChatHistory = getChatHistory();
  const activeDetails = getUserDetails(activeChatFriend);
  const onlineCount = allFriends.filter((f) => getUserDetails(f).online).length;

  return (
    <div style={{ padding: '24px clamp(20px, 4vw, 44px)', height: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      <div style={{ maxWidth: '1200px', width: '100%', margin: '0 auto', display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, gap: '18px' }}>
        <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px', flexShrink: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <h2 style={{ fontSize: '24px', fontWeight: 600, letterSpacing: '-0.025em', color: '#ffffff' }}>
              {t.friends_chat}
            </h2>
            <span className="spatial-version-pill font-mono-tech" style={{ fontSize: '11.5px', padding: '4px 10px' }}>
              {onlineCount} / {allFriends.length} {language === 'en' ? 'online' : 'en ligne'}
            </span>
          </div>

          <div style={{ display: 'flex', gap: '10px' }}>
            <button
              type="button"
              onClick={() => setIsRequestsModalOpen(true)}
              className="frosted-secondary-btn"
              style={{ padding: '9px 16px', fontSize: '12.5px' }}
            >
              <Inbox size={15} />
              <span>{t.requests}</span>
              {incoming.length > 0 && (
                <span className="nav-pill-badge">{incoming.length}</span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setIsAddModalOpen(true)}
              className="frosted-primary-btn"
              style={{ padding: '9px 18px', fontSize: '12.5px' }}
            >
              <UserPlus size={15} />
              <span>{t.add_friend}</span>
            </button>
          </div>
        </header>

        <div style={{ display: 'grid', gridTemplateColumns: '300px 1fr', gap: '18px', flex: 1, minHeight: 0 }}>
          {/* ── LEFT COLUMN: FRIENDS LIST ── */}
          <div className="smoked-glass-panel" style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden', padding: '16px', gap: '12px' }}>
            <div className="spatial-capsule-bar" style={{ padding: '4px 12px', height: '38px', flexShrink: 0 }}>
              <Search size={14} color="rgba(255,255,255,0.48)" />
              <input
                type="text"
                value={friendsFilter}
                onChange={(e) => setFriendsFilter(e.target.value)}
                placeholder={t.filter_friends}
                style={{ border: 'none', background: 'transparent', color: '#ffffff', fontSize: '12.5px', outline: 'none', width: '100%' }}
              />
            </div>

            <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '6px', padding: '6px 8px 10px', margin: '-4px -6px 0' }}>
              {incoming.length > 0 && (
                <div style={{ marginBottom: '8px', padding: '12px', background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.16)', borderRadius: '16px' }}>
                  <div style={{ fontSize: '11px', fontWeight: 600, color: '#ffffff', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Inbox size={13} /> {incoming.length} {language === 'en' ? 'pending request(s)' : 'demande(s) en attente'}
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {incoming.map((req) => (
                      <div key={req.from} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: 'rgba(0,0,0,0.35)', padding: '6px 10px', borderRadius: '10px' }}>
                        <span style={{ fontSize: '12px', fontWeight: 600, color: '#ffffff' }}>{req.from}</span>
                        <div style={{ display: 'flex', gap: '4px' }}>
                          <button
                            type="button"
                            onClick={() => handleAcceptRequest(req.from)}
                            style={{ background: '#eceeef', border: 'none', color: '#111317', borderRadius: '999px', padding: '4px 10px', fontSize: '11px', cursor: 'pointer', fontWeight: 600 }}
                          >
                            Accepter
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeclineRequest(req.from)}
                            style={{ background: 'rgba(248,113,113,0.14)', border: '1px solid rgba(248,113,113,0.3)', color: '#fecaca', borderRadius: '999px', padding: '4px 9px', fontSize: '11px', cursor: 'pointer', fontWeight: 500 }}
                          >
                            Refuser
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {visibleFriends.length === 0 ? (
                <div style={{ padding: '48px 14px', textAlign: 'center', color: 'rgba(255,255,255,0.45)', fontSize: '12.5px' }}>
                  {t.no_friends}
                </div>
              ) : (
                visibleFriends.map((pseudo) => {
                  const details = getUserDetails(pseudo);
                  const isActive = activeChatFriend === pseudo;
                  const unreadCount = getUnreadCount(pseudo);
                  return (
                    <div
                      key={pseudo}
                      onClick={() => setActiveChatFriend(pseudo)}
                      className={`friend-list-row ${isActive ? 'is-active' : ''}`}
                    >
                      <div style={{ position: 'relative', flexShrink: 0 }}>
                        <img
                          src={details.avatar}
                          alt={pseudo}
                          onError={(e) => {
                            e.target.onerror = null;
                            e.target.src = `https://minotar.net/avatar/${pseudo}/64`;
                          }}
                          onClick={(e) => {
                            e.stopPropagation();
                            onInspectUser(pseudo);
                          }}
                          style={{ width: '36px', height: '36px', borderRadius: '10px', imageRendering: 'pixelated', background: '#050608', border: '1px solid rgba(255,255,255,0.12)', cursor: 'zoom-in', display: 'block' }}
                          title="Afficher profil"
                        />
                        {unreadCount > 0 && (
                          <span className="friend-unread-pill">+{unreadCount}</span>
                        )}
                      </div>

                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
                          <span style={{ fontWeight: 600, color: '#ffffff', fontSize: '13.5px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {pseudo}
                          </span>
                          <span className={`status-dot ${details.online ? 'online' : 'offline'}`} />
                        </div>
                        <div style={{ fontSize: '11px', color: getRankColor(details.rank), fontWeight: 500, marginTop: '1px' }}>
                          {details.rank}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setDeleteConfirmUser(pseudo);
                        }}
                        className="friend-delete-btn"
                        title="Retirer l'ami"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* ── RIGHT COLUMN: CHAT ── */}
          <div className="smoked-glass-panel" style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden', padding: 0 }}>
            {activeChatFriend ? (
              <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
                {/* Chat Header */}
                <div style={{ padding: '14px 22px', borderBottom: '1px solid rgba(255,255,255,0.09)', background: 'rgba(255,255,255,0.025)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <img
                      src={activeDetails.avatar}
                      alt={activeChatFriend}
                      onClick={() => onInspectUser(activeChatFriend)}
                      style={{ width: '40px', height: '40px', borderRadius: '11px', imageRendering: 'pixelated', border: '1px solid rgba(255,255,255,0.16)', cursor: 'zoom-in' }}
                      title="Inspecter le profil"
                    />
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span style={{ fontWeight: 600, fontSize: '15px', color: '#ffffff' }}>
                          {activeChatFriend}
                        </span>
                        <span className={`status-dot ${activeDetails.online ? 'online' : 'offline'}`} />
                      </div>
                      <div style={{ fontSize: '12px', color: 'rgba(255,255,255,0.52)', display: 'flex', gap: '8px', alignItems: 'center' }}>
                        <span style={{ color: getRankColor(activeDetails.rank), fontWeight: 500 }}>
                          {activeDetails.rank}
                        </span>
                        <span>•</span>
                        <span>{activeDetails.online ? t.online : t.offline}</span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onInspectUser(activeChatFriend)}
                    className="frosted-secondary-btn"
                    style={{ padding: '7px 14px', fontSize: '12px' }}
                  >
                    <Eye size={14} />
                    <span>{language === 'en' ? 'View profile' : 'Afficher profil'}</span>
                  </button>
                </div>

                {/* Messages Area */}
                <div style={{ flex: 1, overflowY: 'auto', padding: '20px 22px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {activeChatHistory.length === 0 ? (
                    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', opacity: 0.45, gap: '8px', fontSize: '13px', color: 'rgba(255,255,255,0.65)' }}>
                      <MessageSquare size={26} />
                      <span>
                        {language === 'en' ? 'Start of conversation' : 'Début de la conversation'}
                      </span>
                    </div>
                  ) : (
                    activeChatHistory.map((m, i) => {
                      const isMe = m.from.toLowerCase() === currentPseudo.toLowerCase();
                      const mediaOnly = isMediaOnly(m.message);
                      return (
                        <div
                          key={i}
                          style={{
                            alignSelf: isMe ? 'flex-end' : 'flex-start',
                            maxWidth: '72%'
                          }}
                        >
                          <div
                            className="selectable-text"
                            style={{
                              background: mediaOnly
                                ? 'transparent'
                                : isMe
                                  ? 'rgba(255, 255, 255, 0.14)'
                                  : 'rgba(255, 255, 255, 0.055)',
                              border: mediaOnly
                                ? 'none'
                                : isMe
                                  ? '1px solid rgba(255, 255, 255, 0.22)'
                                  : '1px solid rgba(255, 255, 255, 0.1)',
                              borderRadius: '16px',
                              borderBottomRightRadius: isMe ? '4px' : '16px',
                              borderBottomLeftRadius: isMe ? '16px' : '4px',
                              padding: mediaOnly ? 0 : '10px 14px',
                              fontSize: '13.5px',
                              color: '#ffffff',
                              lineHeight: 1.48,
                              wordBreak: 'break-word'
                            }}
                          >
                            {renderMessageContent(m.message, setFullscreen)}
                          </div>
                          <div
                            style={{
                              fontSize: '10.5px',
                              color: 'rgba(255,255,255,0.42)',
                              textAlign: isMe ? 'right' : 'left',
                              marginTop: '4px',
                              padding: '0 4px'
                            }}
                          >
                            {new Date(m.timestamp).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit'
                            })}
                          </div>
                        </div>
                      );
                    })
                  )}
                  <div ref={chatEndRef} />
                </div>

                {/* Chat Composer */}
                <form
                  onSubmit={handleSendMessage}
                  style={{
                    position: 'relative',
                    padding: '14px 20px',
                    borderTop: '1px solid rgba(255,255,255,0.09)',
                    display: 'flex',
                    gap: '10px',
                    alignItems: 'center',
                    background: 'rgba(255,255,255,0.025)',
                    flexShrink: 0
                  }}
                >
                  {spamError && (
                    <div
                      style={{
                        position: 'absolute',
                        top: '-42px',
                        left: '20px',
                        right: '20px',
                        background: 'rgba(239, 68, 68, 0.92)',
                        color: '#ffffff',
                        fontSize: '12px',
                        padding: '8px 14px',
                        borderRadius: '12px',
                        zIndex: 10,
                        textAlign: 'center'
                      }}
                    >
                      {spamError}
                    </div>
                  )}

                  {/* Emoji Picker */}
                  {showEmojiPicker && (
                    <div ref={emojiPickerRef} className="chat-picker-popover" style={{ right: '100px', width: '320px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid rgba(255,255,255,0.1)', paddingBottom: '8px' }}>
                        <span style={{ fontSize: '13px', fontWeight: 600, color: '#ffffff' }}>Emojis & Émotes</span>
                        <button type="button" onClick={() => setShowEmojiPicker(false)} className="icon-pill-btn" style={{ width: '26px', height: '26px' }}>
                          <X size={13} />
                        </button>
                      </div>

                      <div style={{ display: 'flex', gap: '5px', overflowX: 'auto', paddingBottom: '4px' }}>
                        {['Unicode', 'Pepe', 'Animés', 'Memes', 'Jeux', 'Cute', 'Coeurs'].map((tab) => (
                          <button
                            key={tab}
                            type="button"
                            onClick={() => {
                              setActiveEmojiCategory(tab);
                              setEmojiSearchQuery('');
                            }}
                            className={`picker-cat-pill ${activeEmojiCategory === tab ? 'is-active' : ''}`}
                          >
                            {tab}
                          </button>
                        ))}
                      </div>

                      {activeEmojiCategory !== 'Unicode' && (
                        <input
                          type="text"
                          placeholder="Rechercher un émote..."
                          value={emojiSearchQuery}
                          onChange={(e) => setEmojiSearchQuery(e.target.value)}
                          className="frosted-field-input"
                          style={{ padding: '7px 11px', fontSize: '12px', borderRadius: '10px' }}
                        />
                      )}

                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '6px', maxHeight: '185px', overflowY: 'auto', paddingRight: '2px' }}>
                        {activeEmojiCategory === 'Unicode' ? (
                          EMOJIS.map((emoji) => (
                            <button
                              key={emoji}
                              type="button"
                              onClick={() => setMessageText((prev) => prev + emoji)}
                              className="emoji-tile-btn"
                            >
                              {emoji}
                            </button>
                          ))
                        ) : loadingEmojis ? (
                          <div style={{ gridColumn: 'span 5', textAlign: 'center', padding: '26px 0', fontSize: '12px', color: 'rgba(255,255,255,0.55)' }}>
                            Chargement des émotes...
                          </div>
                        ) : getFilteredEmojis().length === 0 ? (
                          <div style={{ gridColumn: 'span 5', textAlign: 'center', padding: '26px 0', fontSize: '12px', color: 'rgba(255,255,255,0.55)' }}>
                            Aucun émote trouvé
                          </div>
                        ) : (
                          getFilteredEmojis()
                            .slice(0, 120)
                            .map((emoji) => (
                              <button
                                key={emoji.id}
                                type="button"
                                onClick={() => {
                                  sendDirectMessage(emoji.image);
                                  setShowEmojiPicker(false);
                                }}
                                className="emoji-tile-btn"
                                title={emoji.title}
                              >
                                <img
                                  src={emoji.image}
                                  alt={emoji.title}
                                  referrerPolicy="no-referrer"
                                  style={{ width: '24px', height: '24px', objectFit: 'contain' }}
                                />
                              </button>
                            ))
                        )}
                      </div>
                    </div>
                  )}

                  {/* GIF Picker */}
                  {showGifPicker && (
                    <div ref={gifPickerRef} className="chat-picker-popover" style={{ right: '20px', width: '375px', maxHeight: '440px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid rgba(255,255,255,0.1)', paddingBottom: '8px' }}>
                        <span style={{ fontSize: '13px', fontWeight: 600, color: '#ffffff', display: 'inline-flex', alignItems: 'center', gap: '7px' }}>
                          <ImageIcon size={14} /> GIFs ({popularGifs.length}+)
                        </span>
                        <button type="button" onClick={() => setShowGifPicker(false)} className="icon-pill-btn" style={{ width: '26px', height: '26px' }}>
                          <X size={13} />
                        </button>
                      </div>

                      <div style={{ position: 'relative' }}>
                        <input
                          type="text"
                          placeholder="Rechercher un GIF (chat, danse, gg...)"
                          value={gifSearchQuery}
                          onChange={(e) => {
                            setGifSearchQuery(e.target.value);
                            setGifDisplayLimit(40);
                          }}
                          className="frosted-field-input"
                          style={{ padding: '7px 11px', fontSize: '12px', borderRadius: '10px' }}
                        />
                        {isSearchingLive && (
                          <span style={{ position: 'absolute', right: '10px', top: '8px', fontSize: '10.5px', color: 'rgba(255,255,255,0.65)' }}>
                            Recherche...
                          </span>
                        )}
                      </div>

                      <div style={{ display: 'flex', gap: '5px', overflowX: 'auto', paddingBottom: '4px' }}>
                        {['Populaire', 'Tous', 'Minecraft', 'Pirates', 'Gaming', 'Réactions', 'Fun'].map((tab) => (
                          <button
                            key={tab}
                            type="button"
                            onClick={() => {
                              setActiveGifCategory(tab);
                              setGifSearchQuery('');
                              setGifDisplayLimit(40);
                            }}
                            className={`picker-cat-pill ${activeGifCategory === tab ? 'is-active' : ''}`}
                          >
                            {tab}
                          </button>
                        ))}
                      </div>

                      {(() => {
                        const allMatches = getFilteredGifs();
                        const displayed = allMatches.slice(0, gifDisplayLimit);
                        return (
                          <div
                            onScroll={(e) => {
                              const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
                              if (scrollTop + clientHeight >= scrollHeight - 80) {
                                setGifDisplayLimit((prev) => Math.min(prev + 30, allMatches.length));
                              }
                            }}
                            style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '8px', maxHeight: '225px', overflowY: 'auto', paddingRight: '2px' }}
                          >
                            {displayed.length === 0 ? (
                              <div style={{ gridColumn: 'span 2', textAlign: 'center', padding: '28px 0', fontSize: '12px', color: 'rgba(255,255,255,0.55)' }}>
                                {isSearchingLive ? 'Recherche sur le web...' : 'Aucun GIF trouvé'}
                              </div>
                            ) : (
                              displayed.map((gif, idx) => (
                                <button
                                  key={`${gif.url}-${idx}`}
                                  type="button"
                                  onClick={() => {
                                    sendDirectMessage(gif.url);
                                    setShowGifPicker(false);
                                  }}
                                  className="gif-tile-btn"
                                >
                                  <img
                                    src={gif.url}
                                    alt="gif"
                                    loading="lazy"
                                    onError={(e) => {
                                      if (e.currentTarget.parentElement) {
                                        e.currentTarget.parentElement.style.display = 'none';
                                      }
                                    }}
                                    style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                                  />
                                </button>
                              ))
                            )}
                          </div>
                        );
                      })()}

                      <div style={{ borderTop: '1px solid rgba(255,255,255,0.09)', paddingTop: '8px' }}>
                        <div style={{ display: 'flex', gap: '6px' }}>
                          <input
                            type="text"
                            placeholder="Ou coller un lien direct GIF..."
                            value={customGifUrl}
                            onChange={(e) => {
                              setCustomGifUrl(e.target.value);
                              setCustomGifError('');
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleSendCustomGif(e);
                              }
                            }}
                            className="frosted-field-input"
                            style={{ padding: '7px 10px', fontSize: '11.5px', borderRadius: '10px', borderColor: customGifError ? '#f87171' : undefined }}
                          />
                          <button
                            type="button"
                            onClick={handleSendCustomGif}
                            className="frosted-primary-btn"
                            style={{ padding: '7px 14px', fontSize: '11.5px' }}
                          >
                            Envoyer
                          </button>
                        </div>
                        {customGifError && (
                          <div style={{ color: '#f87171', fontSize: '11px', marginTop: '4px' }}>{customGifError}</div>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="spatial-capsule-bar" style={{ flex: 1, height: '42px', padding: '4px 6px 4px 16px' }}>
                    <input
                      type="text"
                      placeholder={t.chat_placeholder}
                      value={messageText}
                      onChange={(e) => setMessageText(e.target.value)}
                      style={{ border: 'none', background: 'transparent', color: '#ffffff', fontSize: '13.5px', outline: 'none', flex: 1, minWidth: 0 }}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setShowEmojiPicker(!showEmojiPicker);
                        setShowGifPicker(false);
                      }}
                      className="emoji-toggle-btn icon-pill-btn"
                      style={{ width: '32px', height: '32px', border: 'none', background: showEmojiPicker ? 'rgba(255,255,255,0.2)' : 'transparent' }}
                      title="Emojis & Émotes"
                    >
                      <Smile size={16} />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setShowGifPicker(!showGifPicker);
                        setShowEmojiPicker(false);
                      }}
                      className="gif-toggle-btn icon-pill-btn"
                      style={{ width: '36px', height: '32px', border: 'none', fontSize: '11px', fontWeight: 700, background: showGifPicker ? 'rgba(255,255,255,0.2)' : 'transparent' }}
                      title="GIFs"
                    >
                      GIF
                    </button>

                    <button
                      type="submit"
                      className="frosted-primary-btn"
                      style={{ width: '34px', height: '34px', padding: 0 }}
                      title="Envoyer"
                    >
                      <Send size={14} />
                    </button>
                  </div>
                </form>
              </div>
            ) : (
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '12px', color: 'rgba(255,255,255,0.48)', padding: '30px', textAlign: 'center' }}>
                <div style={{ width: '54px', height: '54px', borderRadius: '16px', background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <MessageSquare size={24} color="#ffffff" />
                </div>
                <div style={{ fontSize: '15px', fontWeight: 500, color: '#ffffff' }}>
                  {language === 'en' ? 'Select a friend' : 'Sélectionnez une conversation'}
                </div>
                <div style={{ fontSize: '13px', maxWidth: '34ch' }}>
                  {language === 'en'
                    ? 'Choose a friend on the left to start chatting or inspect their 3D skin.'
                    : 'Choisissez un ami dans la liste à gauche pour discuter en temps réel.'}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ── MODAL: REQUESTS ── */}
      {isRequestsModalOpen &&
        createPortal(
          <div className="modal-overlay" onClick={() => setIsRequestsModalOpen(false)}>
            <div
              className="spatial-modal-shell"
              style={{ width: '430px', maxWidth: '94vw', padding: '26px', display: 'flex', flexDirection: 'column', gap: '18px' }}
              onClick={(e) => e.stopPropagation()}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <h3 style={{ fontSize: '17px', fontWeight: 600, color: '#ffffff', display: 'flex', alignItems: 'center', gap: '9px' }}>
                  <Inbox size={18} /> {t.requests}
                </h3>
                <button type="button" onClick={() => setIsRequestsModalOpen(false)} className="icon-pill-btn">
                  <X size={16} />
                </button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '18px', maxHeight: '360px', overflowY: 'auto', paddingRight: '4px' }}>
                <div>
                  <div style={{ fontSize: '11px', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'rgba(255,255,255,0.48)', marginBottom: '8px' }}>
                    Reçues ({incoming.length})
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {incoming.length === 0 ? (
                      <div style={{ padding: '14px', fontSize: '12.5px', color: 'rgba(255,255,255,0.48)', textAlign: 'center', background: 'rgba(255,255,255,0.03)', borderRadius: '12px' }}>
                        Aucune demande en attente
                      </div>
                    ) : (
                      incoming.map((req) => (
                        <div key={req.from} style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '12px', padding: '10px 12px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                          <span style={{ fontSize: '13px', fontWeight: 600, color: '#ffffff' }}>{req.from}</span>
                          <div style={{ display: 'flex', gap: '6px' }}>
                            <button type="button" onClick={() => handleAcceptRequest(req.from)} className="icon-pill-btn" style={{ width: '30px', height: '30px', background: '#eceeef', color: '#111317', border: 'none' }}>
                              <Check size={14} />
                            </button>
                            <button type="button" onClick={() => handleDeclineRequest(req.from)} className="icon-pill-btn" style={{ width: '30px', height: '30px', color: '#fca5a5' }}>
                              <X size={14} />
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: '11px', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'rgba(255,255,255,0.48)', marginBottom: '8px' }}>
                    Envoyées ({outgoing.length})
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {outgoing.length === 0 ? (
                      <div style={{ padding: '14px', fontSize: '12.5px', color: 'rgba(255,255,255,0.48)', textAlign: 'center', background: 'rgba(255,255,255,0.03)', borderRadius: '12px' }}>
                        Aucune demande envoyée
                      </div>
                    ) : (
                      outgoing.map((req) => (
                        <div key={req.to} style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '12px', padding: '10px 12px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                          <span style={{ fontSize: '13px', fontWeight: 500, color: 'rgba(255,255,255,0.75)' }}>{req.to}</span>
                          <button type="button" onClick={() => handleCancelRequest(req.to)} className="frosted-danger-btn" style={{ padding: '5px 12px', fontSize: '11.5px' }}>
                            {language === 'en' ? 'Cancel' : 'Annuler'}
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* ── MODAL: ADD FRIEND ── */}
      {isAddModalOpen &&
        createPortal(
          <div className="modal-overlay" onClick={handleCloseAddModal}>
            <div
              className="spatial-modal-shell"
              style={{ width: '410px', maxWidth: '94vw', padding: '26px', display: 'flex', flexDirection: 'column', gap: '16px' }}
              onClick={(e) => e.stopPropagation()}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <h3 style={{ fontSize: '17px', fontWeight: 600, color: '#ffffff', display: 'flex', alignItems: 'center', gap: '9px' }}>
                  <UserPlus size={18} /> {t.add_friend}
                </h3>
                <button type="button" onClick={handleCloseAddModal} className="icon-pill-btn">
                  <X size={16} />
                </button>
              </div>

              <form onSubmit={handleAddFriend} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <p style={{ fontSize: '13px', color: 'rgba(255,255,255,0.62)', lineHeight: 1.5 }}>
                  Entrez le pseudo exact du joueur (il doit posséder un compte ElderSea).
                </p>

                <div className="spatial-capsule-bar" style={{ padding: '4px 5px 4px 14px', height: '44px' }}>
                  <input
                    type="text"
                    placeholder={t.add_friend_placeholder}
                    value={searchPseudo}
                    onChange={(e) => setSearchPseudo(e.target.value)}
                    style={{ border: 'none', background: 'transparent', color: '#ffffff', fontSize: '13px', outline: 'none', flex: 1 }}
                    required
                    autoFocus
                  />
                  <button type="submit" className="frosted-primary-btn" style={{ padding: '8px 18px', fontSize: '12.5px' }}>
                    {t.add_friend_search}
                  </button>
                </div>

                {searchStatus.msg && (
                  <div
                    style={{
                      fontSize: '12.5px',
                      color:
                        searchStatus.type === 'success'
                          ? '#34d399'
                          : searchStatus.type === 'error'
                            ? '#fca5a5'
                            : '#ffffff',
                      fontWeight: 500,
                      padding: '10px 12px',
                      background:
                        searchStatus.type === 'success'
                          ? 'rgba(52,211,153,0.1)'
                          : searchStatus.type === 'error'
                            ? 'rgba(248,113,113,0.1)'
                            : 'rgba(255,255,255,0.06)',
                      borderRadius: '12px',
                      border: `1px solid ${
                        searchStatus.type === 'success'
                          ? 'rgba(52,211,153,0.28)'
                          : searchStatus.type === 'error'
                            ? 'rgba(248,113,113,0.28)'
                            : 'rgba(255,255,255,0.14)'
                      }`,
                      textAlign: 'center'
                    }}
                  >
                    {searchStatus.msg}
                  </div>
                )}
              </form>
            </div>
          </div>,
          document.body
        )}

      {/* ── MODAL: CONFIRM DELETE FRIEND ── */}
      {deleteConfirmUser &&
        createPortal(
          <div className="modal-overlay" onClick={() => setDeleteConfirmUser(null)}>
            <div
              className="spatial-modal-shell"
              style={{ width: '400px', maxWidth: '94vw', padding: '26px', display: 'flex', flexDirection: 'column', gap: '16px', textAlign: 'center', alignItems: 'center' }}
              onClick={(e) => e.stopPropagation()}
            >
              <div style={{ width: '48px', height: '48px', borderRadius: '14px', background: 'rgba(248,113,113,0.12)', border: '1px solid rgba(248,113,113,0.3)', color: '#f87171', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Trash2 size={22} />
              </div>

              <h3 style={{ fontSize: '17px', fontWeight: 600, color: '#ffffff' }}>Retirer un ami</h3>

              <p style={{ fontSize: '13.5px', color: 'rgba(255,255,255,0.68)', lineHeight: 1.55 }}>
                Voulez-vous vraiment retirer <strong style={{ color: '#ffffff' }}>{deleteConfirmUser}</strong> de votre liste d'amis ?
              </p>

              <div style={{ display: 'flex', gap: '10px', width: '100%', marginTop: '4px' }}>
                <button
                  type="button"
                  onClick={() => setDeleteConfirmUser(null)}
                  className="frosted-secondary-btn"
                  style={{ flex: 1 }}
                >
                  Annuler
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDelete}
                  className="frosted-danger-btn"
                  style={{ flex: 1 }}
                >
                  Retirer
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      <style dangerouslySetInnerHTML={{ __html: `
        .friend-list-row {
          display: flex;
          align-items: center;
          gap: 11px;
          padding: 9px 10px;
          border-radius: 14px;
          background: rgba(255, 255, 255, 0.025);
          border: 1px solid transparent;
          cursor: pointer;
          transition: all 0.3s var(--ease-spring);
        }

        .friend-list-row img {
          transition: transform 0.34s var(--ease-spring);
        }

        .friend-list-row:hover {
          background: rgba(255, 255, 255, 0.08);
          border-color: rgba(255, 255, 255, 0.16);
          transform: translateX(2px) scale(1.008);
        }

        .friend-list-row:hover img {
          transform: scale(1.12) rotate(-6deg);
        }

        .friend-list-row.is-active {
          background: rgba(255, 255, 255, 0.12);
          border-color: rgba(255, 255, 255, 0.24);
        }

        .friend-unread-pill {
          position: absolute;
          top: -5px;
          left: -5px;
          background: #ef4444;
          color: #ffffff;
          border-radius: 999px;
          padding: 1px 6px;
          font-size: 9.5px;
          font-weight: 700;
          border: 2px solid #12141a;
          animation: wiggleBadge 3.6s ease-in-out infinite;
        }

        .friend-delete-btn {
          background: transparent;
          border: none;
          color: rgba(255, 255, 255, 0.35);
          cursor: pointer;
          padding: 6px;
          border-radius: 8px;
          display: inline-flex;
          opacity: 0;
          transition: all 0.18s ease;
        }

        .friend-list-row:hover .friend-delete-btn {
          opacity: 1;
        }

        .friend-delete-btn:hover {
          color: #f87171;
          background: rgba(248, 113, 113, 0.12);
        }

        .chat-picker-popover {
          position: absolute;
          bottom: 72px;
          background: rgba(18, 20, 26, 0.96);
          backdrop-filter: blur(24px);
          border: 1px solid rgba(255, 255, 255, 0.18);
          border-radius: 20px;
          padding: 14px;
          box-shadow: 0 24px 60px rgba(0, 0, 0, 0.72);
          z-index: 120;
          display: flex;
          flex-direction: column;
          gap: 10px;
          transform-origin: bottom right;
          animation: jellyModalPop 0.28s var(--ease-spring);
        }

        .picker-cat-pill {
          background: rgba(255, 255, 255, 0.05);
          border: 1px solid rgba(255, 255, 255, 0.12);
          border-radius: 999px;
          padding: 4px 10px;
          font-size: 11px;
          font-weight: 500;
          color: rgba(255, 255, 255, 0.7);
          cursor: pointer;
          white-space: nowrap;
          transition: all 0.24s var(--ease-spring);
        }

        .picker-cat-pill:hover {
          transform: scale(1.06);
        }

        .picker-cat-pill.is-active {
          background: #eceeef;
          border-color: #eceeef;
          color: #111317;
          font-weight: 600;
        }

        .emoji-tile-btn {
          background: rgba(255, 255, 255, 0.04);
          border: 1px solid rgba(255, 255, 255, 0.08);
          border-radius: 10px;
          font-size: 20px;
          cursor: pointer;
          padding: 6px;
          display: flex;
          align-items: center;
          justify-content: center;
          transition: all 0.28s var(--ease-spring);
        }

        .emoji-tile-btn:hover {
          background: rgba(255, 255, 255, 0.16);
          border-color: rgba(255, 255, 255, 0.34);
          transform: scale(1.22) rotate(-8deg);
        }

        .emoji-tile-btn:active {
          transform: scale(0.84) rotate(8deg);
        }

        .gif-tile-btn {
          background: rgba(0, 0, 0, 0.45);
          border: 1px solid rgba(255, 255, 255, 0.1);
          border-radius: 12px;
          padding: 0;
          cursor: pointer;
          overflow: hidden;
          height: 100px;
          transition: transform 0.28s var(--ease-spring), border-color 0.2s ease;
        }

        .gif-tile-btn:hover {
          transform: scale(1.06) rotate(-1.5deg);
          border-color: rgba(255, 255, 255, 0.46);
        }
      `}} />
    </div>
  );
};

export default FriendsView;
