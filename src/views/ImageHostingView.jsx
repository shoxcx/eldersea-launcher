import { useState, useEffect } from 'react';
import { useSettingsStore } from '../store/useStore';
import { translations } from '../translations';
import {
  UploadCloud,
  Copy,
  Check,
  Trash2,
  ArrowLeft,
  Edit2,
  Search,
  Image as ImageIcon,
  X
} from 'lucide-react';

function fixLegacyUploadUrl(url) {
  if (!url || typeof url !== 'string') return url;
  return url.replace(/^https?:\/\/eldersea\.tekao\.fr\/uploads\//i, 'https://eldersea.tekao.fr/api/uploads/');
}

const ImageHostingView = ({ setActiveTab, setFullscreen }) => {
  const { language } = useSettingsStore();
  const t = translations[language] || translations['fr'];
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const [history, setHistory] = useState(() => {
    try {
      const saved = localStorage.getItem('eldersea-hosted-images');
      const list = saved ? JSON.parse(saved) : [];
      return Array.isArray(list)
        ? list.map((item) => ({ ...item, url: fixLegacyUploadUrl(item.url) }))
        : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    localStorage.setItem('eldersea-hosted-images', JSON.stringify(history));
  }, [history]);

  const [copiedId, setCopiedId] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [editingName, setEditingName] = useState('');

  const fileToBase64 = (file) =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => resolve(reader.result.split(',')[1]);
      reader.onerror = (error) => reject(error);
    });

  const addFiles = (files) => {
    const pendingFiles = selectedFiles.filter((f) => f.status !== 'success');

    if (pendingFiles.length + files.length > 10) {
      const msg =
        language === 'en'
          ? 'You can upload up to 10 images at once.'
          : 'Vous ne pouvez pas héberger plus de 10 images à la fois.';
      window.showElderAlert ? window.showElderAlert(msg, 'error', 'Limite atteinte') : alert(msg);
      return;
    }

    selectedFiles.forEach((f) => {
      if (f.status === 'success' && f.localUrl) URL.revokeObjectURL(f.localUrl);
    });

    const validated = [];
    for (const file of files) {
      if (file.size > 10 * 1024 * 1024) {
        const msg =
          language === 'en'
            ? `File ${file.name} is larger than 10MB.`
            : `Le fichier ${file.name} dépasse la limite de 10 Mo.`;
        window.showElderAlert
          ? window.showElderAlert(msg, 'error', 'Fichier trop volumineux')
          : alert(msg);
        continue;
      }
      if (!['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif'].includes(file.type)) {
        const msg =
          language === 'en'
            ? `File ${file.name} is not a valid image (PNG, JPG, WEBP, GIF only).`
            : `Le fichier ${file.name} n'est pas une image valide (PNG, JPG, WEBP, GIF acceptés).`;
        window.showElderAlert ? window.showElderAlert(msg, 'error', 'Format non reconnu') : alert(msg);
        continue;
      }

      const defaultName = file.name.substring(0, file.name.lastIndexOf('.')) || file.name;
      validated.push({
        file,
        name: file.name,
        customName: defaultName,
        size: (file.size / (1024 * 1024)).toFixed(2) + ' Mo',
        localUrl: URL.createObjectURL(file),
        status: 'pending',
        progress: 0,
        url: ''
      });
    }

    setSelectedFiles([...pendingFiles, ...validated]);
  };

  const handleFileChange = (e) => {
    const files = Array.from(e.target.files);
    if (files.length > 0) {
      addFiles(files);
      e.target.value = '';
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    addFiles(Array.from(e.dataTransfer.files));
  };

  const removeFile = (idx) => {
    if (uploading) return;
    const file = selectedFiles[idx];
    if (file.localUrl) URL.revokeObjectURL(file.localUrl);
    setSelectedFiles((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleUpload = async () => {
    if (uploading || selectedFiles.length === 0) return;
    setUploading(true);

    setSelectedFiles((prev) =>
      prev.map((f) =>
        f.status === 'pending' || f.status === 'error'
          ? { ...f, status: 'uploading', progress: 20 }
          : f
      )
    );

    for (let i = 0; i < selectedFiles.length; i++) {
      const item = selectedFiles[i];
      if (item.status !== 'pending' && item.status !== 'error') continue;

      setSelectedFiles((prev) => prev.map((f, idx) => (idx === i ? { ...f, progress: 45 } : f)));

      try {
        const base64Data = await fileToBase64(item.file);
        setSelectedFiles((prev) => prev.map((f, idx) => (idx === i ? { ...f, progress: 75 } : f)));

        const res = await window.ipcRenderer.invoke('upload-image-to-web', {
          base64Data,
          filename: item.name,
          mimeType: item.file.type
        });

        if (res && res.success) {
          const finalUrl = fixLegacyUploadUrl(res.url);
          const newItem = {
            id: Date.now() + Math.random().toString(36).slice(2, 11),
            url: finalUrl,
            name: item.customName || item.name.split('.')[0],
            timestamp: new Date().toLocaleDateString()
          };
          setHistory((prev) => [newItem, ...prev]);
          setSelectedFiles((prev) =>
            prev.map((f, idx) =>
              idx === i ? { ...f, status: 'success', url: finalUrl, progress: 100, errorMsg: '' } : f
            )
          );
        } else {
          setSelectedFiles((prev) =>
            prev.map((f, idx) =>
              idx === i
                ? { ...f, status: 'error', progress: 0, errorMsg: res?.error || "Échec de l'envoi" }
                : f
            )
          );
        }
      } catch (err) {
        setSelectedFiles((prev) =>
          prev.map((f, idx) =>
            idx === i
              ? { ...f, status: 'error', progress: 0, errorMsg: err?.message || "Échec de l'envoi" }
              : f
          )
        );
      }
    }

    setUploading(false);
  };

  const copyToClipboard = (url, id) => {
    navigator.clipboard.writeText(url);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const deleteFromHistory = (id) => {
    setHistory((prev) => prev.filter((item) => item.id !== id));
  };

  const saveEdit = (id) => {
    setHistory((prev) =>
      prev.map((item) => (item.id === id ? { ...item, name: editingName } : item))
    );
    setEditingId(null);
  };

  const clearList = () => {
    selectedFiles.forEach((f) => {
      if (f.localUrl) URL.revokeObjectURL(f.localUrl);
    });
    setSelectedFiles([]);
  };

  const filteredHistory = history.filter(
    (item) =>
      item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.url.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div style={{ padding: '26px clamp(20px, 4vw, 44px)', height: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      <div style={{ maxWidth: '1200px', width: '100%', margin: '0 auto', display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, gap: '20px' }}>
        <header style={{ display: 'flex', alignItems: 'center', gap: '14px', flexShrink: 0 }}>
          <button
            type="button"
            className="frosted-secondary-btn"
            onClick={() => setActiveTab('screenshots')}
            style={{ padding: '8px 15px', fontSize: '12.5px' }}
          >
            <ArrowLeft size={14} />
            <span>{t.captures}</span>
          </button>
          <h2 style={{ fontSize: '23px', fontWeight: 600, letterSpacing: '-0.025em', color: '#ffffff' }}>
            {t.host_title}
          </h2>
        </header>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.1fr', gap: '22px', flex: 1, minHeight: 0 }}>
          {/* LEFT: UPLOAD ZONE */}
          <div className="smoked-glass-panel" style={{ padding: '24px', display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
            <h3 style={{ fontSize: '15px', fontWeight: 600, color: '#ffffff', marginBottom: '14px' }}>
              {language === 'en' ? 'New upload' : 'Nouvel envoi'}
            </h3>

            {selectedFiles.length < 10 && (
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={handleDrop}
                onClick={() => document.getElementById('full-page-upload-input').click()}
                className="spatial-dropzone"
              >
                <input
                  type="file"
                  id="full-page-upload-input"
                  multiple
                  accept="image/png, image/jpeg, image/jpg, image/webp"
                  onChange={handleFileChange}
                  style={{ display: 'none' }}
                />
                <div style={{ width: '44px', height: '44px', borderRadius: '14px', background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.14)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', marginBottom: '12px' }}>
                  <UploadCloud size={22} color="#ffffff" />
                </div>
                <div style={{ fontSize: '12.5px', color: 'rgba(255,255,255,0.78)', lineHeight: 1.55, maxWidth: '34ch', margin: '0 auto' }}>
                  {t.host_desc}
                </div>
              </div>
            )}

            <div style={{ flex: 1, overflowY: 'auto', margin: '10px -6px', display: 'flex', flexDirection: 'column', gap: '10px', padding: '6px 8px' }}>
              {selectedFiles.length === 0 ? (
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', opacity: 0.45, gap: '8px' }}>
                  <ImageIcon size={28} color="#ffffff" />
                  <span style={{ fontSize: '12.5px', color: 'rgba(255,255,255,0.65)' }}>
                    {language === 'en' ? 'No images selected' : 'Aucune image sélectionnée'}
                  </span>
                </div>
              ) : (
                selectedFiles.map((f, idx) => (
                  <div
                    key={idx}
                    style={{
                      background: 'rgba(255,255,255,0.04)',
                      border: '1px solid rgba(255,255,255,0.1)',
                      borderRadius: '14px',
                      padding: '10px 12px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '12px'
                    }}
                  >
                    <img
                      src={f.localUrl}
                      alt="Preview"
                      onClick={() => setFullscreen(f.localUrl)}
                      style={{ width: '48px', height: '48px', borderRadius: '10px', objectFit: 'cover', background: '#050608', border: '1px solid rgba(255,255,255,0.12)', cursor: 'zoom-in', flexShrink: 0 }}
                    />
                    <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '5px' }}>
                      <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                        <input
                          type="text"
                          value={f.customName}
                          onChange={(e) =>
                            setSelectedFiles((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, customName: e.target.value } : item
                              )
                            )
                          }
                          disabled={uploading || f.status === 'success'}
                          placeholder="Nom de l'image"
                          className="frosted-field-input"
                          style={{ padding: '6px 10px', fontSize: '12px', borderRadius: '10px' }}
                        />
                        <span className="font-mono-tech" style={{ fontSize: '10.5px', color: 'rgba(255,255,255,0.48)', flexShrink: 0 }}>
                          {f.size}
                        </span>
                      </div>

                      {f.status === 'uploading' && (
                        <div style={{ width: '100%', height: '4px', background: 'rgba(255,255,255,0.1)', borderRadius: '999px', overflow: 'hidden' }}>
                          <div style={{ width: `${f.progress}%`, height: '100%', background: '#eceeef', transition: 'width 0.2s ease' }} />
                        </div>
                      )}

                      {f.status === 'success' && (
                        <span style={{ fontSize: '11px', color: '#34d399', display: 'inline-flex', alignItems: 'center', gap: '4px', fontWeight: 500 }}>
                          <Check size={12} /> {t.host_success}
                        </span>
                      )}

                      {f.status === 'error' && (
                        <span style={{ fontSize: '11px', color: '#f87171' }}>
                          {f.errorMsg || "Échec de l'envoi"}
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => removeFile(idx)}
                      disabled={uploading}
                      className="icon-pill-btn"
                      style={{ width: '30px', height: '30px', color: '#fca5a5' }}
                      title="Retirer"
                    >
                      <X size={14} />
                    </button>
                  </div>
                ))
              )}
            </div>

            {selectedFiles.length > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', borderTop: '1px solid rgba(255,255,255,0.1)', paddingTop: '16px', flexShrink: 0 }}>
                <button
                  type="button"
                  className="frosted-danger-btn"
                  onClick={clearList}
                  disabled={uploading}
                  style={{ padding: '10px 18px', fontSize: '12.5px' }}
                >
                  <Trash2 size={14} />
                  <span>{t.host_clear}</span>
                </button>

                <button
                  type="button"
                  className="frosted-primary-btn"
                  onClick={handleUpload}
                  disabled={uploading || !selectedFiles.some((f) => f.status === 'pending' || f.status === 'error')}
                  style={{ padding: '10px 22px', fontSize: '13px' }}
                >
                  {uploading ? t.host_uploading : t.host_start}
                </button>
              </div>
            )}
          </div>

          {/* RIGHT: HISTORY LIST */}
          <div className="smoked-glass-panel" style={{ padding: '24px', display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', marginBottom: '16px', flexShrink: 0 }}>
              <h3 style={{ fontSize: '15px', fontWeight: 600, color: '#ffffff' }}>
                {language === 'en' ? 'Upload history' : 'Historique des envois'}
              </h3>

              <div className="spatial-capsule-bar" style={{ padding: '4px 12px', width: '185px', height: '34px' }}>
                <Search size={13} color="rgba(255,255,255,0.48)" />
                <input
                  type="text"
                  placeholder={language === 'en' ? 'Search...' : 'Rechercher...'}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  style={{ border: 'none', background: 'transparent', color: '#ffffff', fontSize: '12px', outline: 'none', width: '100%' }}
                />
              </div>
            </div>

            <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '10px', padding: '6px 8px', margin: '0 -6px' }}>
              {filteredHistory.length === 0 ? (
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', opacity: 0.45, gap: '8px' }}>
                  <ImageIcon size={28} color="#ffffff" />
                  <span style={{ fontSize: '12.5px', color: 'rgba(255,255,255,0.65)' }}>
                    {history.length === 0
                      ? language === 'en'
                        ? 'No hosted history yet'
                        : 'Aucun historique pour le moment'
                      : language === 'en'
                        ? 'No search matches'
                        : 'Aucune correspondance'}
                  </span>
                </div>
              ) : (
                filteredHistory.map((item) => (
                  <div
                    key={item.id}
                    style={{
                      background: 'rgba(255,255,255,0.04)',
                      border: '1px solid rgba(255,255,255,0.1)',
                      borderRadius: '14px',
                      padding: '10px 12px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '12px'
                    }}
                  >
                    <img
                      src={item.url}
                      alt="Hosted Preview"
                      onClick={() => setFullscreen(item.url)}
                      style={{ width: '48px', height: '48px', borderRadius: '10px', objectFit: 'cover', background: '#050608', border: '1px solid rgba(255,255,255,0.12)', cursor: 'zoom-in', flexShrink: 0 }}
                    />
                    <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '3px' }}>
                      {editingId === item.id ? (
                        <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                          <input
                            type="text"
                            value={editingName}
                            onChange={(e) => setEditingName(e.target.value)}
                            onKeyDown={(e) => e.key === 'Enter' && saveEdit(item.id)}
                            className="frosted-field-input"
                            style={{ padding: '4px 8px', fontSize: '12px', borderRadius: '8px' }}
                            autoFocus
                          />
                          <button
                            type="button"
                            onClick={() => saveEdit(item.id)}
                            className="frosted-primary-btn"
                            style={{ padding: '4px 10px', fontSize: '11px' }}
                          >
                            OK
                          </button>
                        </div>
                      ) : (
                        <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                          <span style={{ fontWeight: 600, color: '#ffffff', fontSize: '12.5px', textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }}>
                            {item.name}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(item.id);
                              setEditingName(item.name);
                            }}
                            style={{ background: 'none', border: 'none', color: 'rgba(255,255,255,0.5)', cursor: 'pointer', display: 'flex' }}
                            title="Renommer"
                          >
                            <Edit2 size={11} />
                          </button>
                        </div>
                      )}

                      <span
                        className="font-mono-tech selectable-text"
                        style={{ fontSize: '11px', color: 'rgba(255,255,255,0.56)', textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap', display: 'block' }}
                        title={item.url}
                      >
                        {item.url}
                      </span>
                      <span style={{ fontSize: '10.5px', color: 'rgba(255,255,255,0.38)' }}>{item.timestamp}</span>
                    </div>

                    <div style={{ display: 'flex', gap: '6px', flexShrink: 0 }}>
                      <button
                        type="button"
                        onClick={() => copyToClipboard(item.url, item.id)}
                        className="frosted-secondary-btn"
                        style={{
                          padding: '7px 12px',
                          fontSize: '11.5px',
                          borderColor: copiedId === item.id ? 'rgba(52,211,153,0.45)' : undefined,
                          color: copiedId === item.id ? '#34d399' : '#ffffff'
                        }}
                      >
                        {copiedId === item.id ? <Check size={12} /> : <Copy size={12} />}
                        <span>{copiedId === item.id ? t.host_copied : language === 'en' ? 'Copy' : 'Copier'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => deleteFromHistory(item.id)}
                        className="icon-pill-btn"
                        style={{ width: '32px', height: '32px', color: '#fca5a5' }}
                        title="Supprimer de l'historique"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      <style dangerouslySetInnerHTML={{ __html: `
        .spatial-dropzone {
          border: 1.5px dashed rgba(255, 255, 255, 0.22);
          border-radius: 18px;
          padding: 28px 18px;
          text-align: center;
          cursor: pointer;
          background: rgba(255, 255, 255, 0.03);
          transition: all 0.32s var(--ease-spring);
          flex-shrink: 0;
        }
        .spatial-dropzone svg {
          transition: transform 0.34s var(--ease-spring);
        }
        .spatial-dropzone:hover {
          border-color: rgba(255, 255, 255, 0.52);
          background: rgba(255, 255, 255, 0.08);
          transform: scale(1.015);
        }
        .spatial-dropzone:hover svg {
          transform: translateY(-4px) scale(1.16) rotate(-6deg);
        }
        .spatial-dropzone:active {
          transform: scale(0.98);
        }
      `}} />
    </div>
  );
};

export default ImageHostingView;
