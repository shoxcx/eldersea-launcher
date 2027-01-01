import { app, BrowserWindow, ipcMain, shell, protocol, net, dialog, Tray, Menu, screen, nativeImage } from 'electron';
import path from 'path';
import fs from 'fs';
import https from 'https';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import http from 'http';
import os from 'os';
import nodeNet from 'node:net';

import pkg from 'minecraft-launcher-core';
import { exec } from 'child_process';
const { Client, Authenticator } = pkg;

import pkgUpdater from 'electron-updater';
const { autoUpdater } = pkgUpdater;

import DiscordRPC from 'discord-rpc';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let mainWindow;
let isGameRunning = false;
let isQuitting = false;
let tray = null;
let backgroundMode = true; // Match the Zustand store default value
let showConsole = false;
let consoleWindow = null;
let logBuffer = [];
let localServerPort = null;

function startLocalServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      let urlPath = req.url.split('?')[0];
      if (urlPath === '/') urlPath = '/index.html';
      
      let filePath = path.join(__dirname, '../dist', urlPath);
      
      if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
        filePath = path.join(__dirname, '../dist/index.html');
      }

      const ext = path.extname(filePath).toLowerCase();
      const mimeTypes = {
        '.html': 'text/html',
        '.js': 'text/javascript',
        '.css': 'text/css',
        '.json': 'application/json',
        '.png': 'image/png',
        '.jpg': 'image/jpeg',
        '.svg': 'image/svg+xml',
        '.ico': 'image/x-icon',
        '.woff': 'font/woff',
        '.woff2': 'font/woff2'
      };
      
      const contentType = mimeTypes[ext] || 'application/octet-stream';
      
      fs.readFile(filePath, (err, content) => {
        if (err) {
          res.writeHead(500);
          res.end('Error loading file');
        } else {
          res.writeHead(200, { 'Content-Type': contentType });
          res.end(content, 'utf-8');
        }
      });
    });

    server.on('error', (e) => {
      if (e.code === 'EADDRINUSE') {
        server.listen(0, '127.0.0.1', () => {
          resolve(server.address().port);
        });
      }
    });

    server.listen(37562, '127.0.0.1', () => {
      resolve(server.address().port);
    });
  });
}

const launcher = new Client();
const HOME_DIR = process.env.HOME || process.env.USERPROFILE || os.homedir();
const GAME_ROOT = path.join(process.env.APPDATA || (process.platform === 'darwin' ? path.join(HOME_DIR, 'Library', 'Application Support') : HOME_DIR), '.eldersea');

// Configuration du Discord Rich Presence
// Pour afficher "Joue à ElderSea", créez une application nommée "ElderSea" sur le portail des développeurs Discord :
// https://discord.com/developers/applications
// Copiez ensuite son "Application ID" (Client ID) ci-dessous.
const clientId = '1509891048309133434'; // Remplacer par votre Client ID Discord réel
let rpc = null;
let rpcReady = false;

function initDiscordRPC() {
  if (rpc) return;
  
  // Validation du Client ID pour éviter les tentatives de connexion avec un ID fictif ou invalide
  if (!clientId || clientId === '137766699999999999' || !/^\d{17,19}$/.test(clientId)) {
    console.log('[DISCORD] Rich Presence inactive (Client ID non configuré ou fictif).');
    console.log('[DISCORD] Pour configurer la Rich Presence :');
    console.log('[DISCORD] 1. Allez sur https://discord.com/developers/applications');
    console.log('[DISCORD] 2. Créez une application nommée "ElderSea"');
    console.log('[DISCORD] 3. Remplacez "clientId" dans electron/main.js par votre "Application ID"');
    return;
  }

  try {
    rpc = new DiscordRPC.Client({ transport: 'ipc' });

    rpc.on('ready', () => {
      console.log('[DISCORD] Rich Presence connected!');
      rpcReady = true;
      setDiscordActivity('Dans le launcher', 'Prêt à naviguer');
    });

    rpc.login({ clientId }).catch(err => {
      console.error('[DISCORD ERROR] Échec de connexion à Discord:', err.message);
    });
  } catch (err) {
    console.error('[DISCORD INIT ERROR]', err);
  }
}

function setDiscordActivity(details, state, startTime = null, showPlayButton = false) {
  if (!rpc || !rpcReady) return;
  try {
    const activity = {
      details,
      state,
      largeImageKey: 'logoapp',
      largeImageText: 'ElderSea RPG',
      instance: false,
      buttons: [
        { label: 'Rejoindre', url: 'https://eldersea.tekao.fr' }
      ]
    };
    
    if (startTime) {
      activity.startTimestamp = startTime;
    }
    
    if (showPlayButton) {
      activity.smallImageKey = 'play';
      activity.smallImageText = 'En Jeu';
    }

    rpc.setActivity(activity).catch(err => {
      console.error('[DISCORD SET ACTIVITY ERROR]', err);
    });
  } catch (err) {
    console.error('[DISCORD ACTIVITY ERROR]', err);
  }
}

function appendToLogBuffer(log) {
  if (!log) return;
  logBuffer.push(log);
  if (logBuffer.length > 500) {
    logBuffer.shift();
  }
  if (consoleWindow && !consoleWindow.isDestroyed()) {
    consoleWindow.webContents.send('new-log', log);
  }
}

function createConsoleWindow() {
  if (consoleWindow && !consoleWindow.isDestroyed()) {
    consoleWindow.focus();
    return;
  }

  consoleWindow = new BrowserWindow({
    width: 900,
    height: 550,
    frame: false,
    resizable: true,
    minWidth: 600,
    minHeight: 400,
    title: "ElderSea - Console de Lancement",
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false,
      webSecurity: false
    },
    backgroundColor: '#090c10',
    show: false,
    icon: getIconPath()
  });

  consoleWindow.loadFile(path.join(__dirname, 'console.html'));

  consoleWindow.once('ready-to-show', () => {
    if (consoleWindow && !consoleWindow.isDestroyed()) {
      consoleWindow.show();
      consoleWindow.webContents.send('init-logs', logBuffer);
      consoleWindow.webContents.send('game-status', isGameRunning ? 'running' : 'idle');
    }
  });

  consoleWindow.on('closed', () => {
    consoleWindow = null;
  });
}

const getIconPath = () => {
  const devPath = path.join(__dirname, '../public/logoapp.png');
  const prodPath = path.join(__dirname, '../dist/logoapp.png');
  return fs.existsSync(prodPath) ? prodPath : devPath;
};


let isLaunchInProgress = false;
let activeMinecraftProcess = null;
let activeUserId = null;
let activeUserPseudo = null;

function checkIfGameIsRunning() {
  if (isLaunchInProgress) {
    return Promise.resolve(true);
  }
  if (isGameRunning && activeMinecraftProcess && !activeMinecraftProcess.killed) {
    return Promise.resolve(true);
  }
  return new Promise((resolve) => {
    if (process.platform === 'win32') {
      exec('tasklist /FI "IMAGENAME eq javaw.exe" /NH', (err, stdout) => {
        if (err || !stdout) return resolve(false);
        resolve(stdout.toLowerCase().includes('javaw.exe'));
      });
    } else {
      exec('pgrep -f "bootstraplauncher|1\\.20\\.1-forge"', (err, stdout) => {
        resolve(!err && !!stdout.trim());
      });
    }
  });
}

const gotTheLock = app.requestSingleInstanceLock();

if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', (event, commandLine, workingDirectory) => {
    // Si quelqu'un essaie de lancer une deuxième instance, on focalise notre fenêtre.
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    } else {
      createWindow();
    }
  });

  function createWindow() {
    const primaryDisplay = screen.getPrimaryDisplay();
    const { width: screenWidth, height: screenHeight } = primaryDisplay.workAreaSize;

    // Calcul adaptatif dynamique selon la résolution de l'écran de l'utilisateur
    let targetWidth = 1200;
    let targetHeight = 800;

    if (screenHeight < 800) {
      // Petits écrans / pc portables (ex: 1366x768, 1280x720)
      targetHeight = Math.max(540, Math.floor(screenHeight * 0.90));
      targetWidth = Math.max(880, Math.min(Math.floor(screenWidth * 0.92), Math.floor(targetHeight * 1.48)));
    } else if (screenHeight <= 950) {
      // Résolutions moyennes (1600x900, 1440x900)
      targetHeight = Math.floor(screenHeight * 0.85);
      targetWidth = Math.min(Math.floor(screenWidth * 0.88), Math.floor(targetHeight * 1.5));
    } else if (screenHeight >= 1400) {
      // Très grands écrans (1440p 2K, 4K)
      targetHeight = Math.min(Math.floor(screenHeight * 0.72), 1150);
      targetWidth = Math.min(Math.floor(screenWidth * 0.75), Math.floor(targetHeight * 1.5));
    } else {
      // Écrans 1080p standard (1920x1080)
      targetHeight = Math.min(800, Math.floor(screenHeight * 0.82));
      targetWidth = Math.min(1240, Math.floor(screenWidth * 0.85));
    }

    // Sécurités dimensionnelles
    targetWidth = Math.max(920, Math.min(targetWidth, screenWidth - 30));
    targetHeight = Math.max(540, Math.min(targetHeight, screenHeight - 30));

    mainWindow = new BrowserWindow({
      width: targetWidth,
      height: targetHeight,
      minWidth: 920,
      minHeight: 540,
      frame: false,
      resizable: true,
      maximizable: true,
      center: true,
      title: "ElderSea",
      webPreferences: { 
        nodeIntegration: true, 
        contextIsolation: false,
        webSecurity: false 
      },
      backgroundColor: '#0a0a0a',
      show: false,
      icon: getIconPath()
    });

    mainWindow.on('maximize', () => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('window-maximized-state', true);
      }
    });

    mainWindow.on('unmaximize', () => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('window-maximized-state', false);
      }
    });

    mainWindow.on('close', (event) => {
      if (backgroundMode && !isQuitting) {
        event.preventDefault();
        mainWindow.hide();
        createTray();
      }
    });

    mainWindow.on('closed', () => {
      mainWindow = null;
    });

    if (process.env.NODE_ENV === 'development') {
      mainWindow.loadURL('http://127.0.0.1:5173');
    } else {
      mainWindow.loadURL(`http://127.0.0.1:${localServerPort}`);
    }

    mainWindow.once('ready-to-show', async () => {
      mainWindow.show();
      // Vérification initiale si le jeu tourne déjà
      isGameRunning = await checkIfGameIsRunning();
      mainWindow.webContents.send('game-status', isGameRunning);

      // Patch préventif des icônes d'assets Minecraft avec le logo ElderSea
      patchMinecraftAssetIcons();

      // Vérification des mises à jour automatiques via GitHub
      if (process.env.NODE_ENV !== 'development') {
        autoUpdater.checkForUpdatesAndNotify().catch(err => {
          console.error('[UPDATER ERROR]', err);
        });
      }
    });
  }

  app.whenReady().then(async () => {
    if (process.platform === 'darwin' && app.dock) {
      try { app.dock.setIcon(getIconPath()); } catch (e) {}
    }
    if (process.env.NODE_ENV !== 'development') {
      localServerPort = await startLocalServer();
    }
    createWindow();
    initDiscordRPC();
  });

  app.on('activate', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    } else {
      createWindow();
    }
  });

  // Vérification périodique (toutes les 10 secondes) au cas où le jeu est fermé manuellement
  setInterval(async () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (isLaunchInProgress) return;
      const running = await checkIfGameIsRunning();
      if (running !== isGameRunning) {
        isGameRunning = running;
        if (!mainWindow.isDestroyed()) {
          mainWindow.webContents.send('game-status', isGameRunning);
        }
      }
    }
  }, 10000);
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

ipcMain.handle('check-game-running', async () => {
  isGameRunning = await checkIfGameIsRunning();
  return isGameRunning;
});

ipcMain.handle('is-window-maximized', () => {
  return mainWindow && !mainWindow.isDestroyed() ? mainWindow.isMaximized() : false;
});

ipcMain.on('window-control', (event, action) => {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (action === 'minimize') mainWindow.minimize();
  if (action === 'maximize') {
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
    } else {
      mainWindow.maximize();
    }
  }
  if (action === 'close') {
    if (backgroundMode && !isQuitting) {
      mainWindow.hide();
      createTray();
    } else {
      isQuitting = true;
      app.quit();
    }
  }
});

ipcMain.on('console-window-control', (event, action) => {
  if (!consoleWindow || consoleWindow.isDestroyed()) return;
  if (action === 'minimize') consoleWindow.minimize();
  if (action === 'close') consoleWindow.close();
});

ipcMain.on('set-show-console', (event, enable) => {
  showConsole = enable;
  console.log(`[SETTINGS] Set showConsole to ${enable}`);
});

ipcMain.on('sync-active-user', (event, { pseudo, id }) => {
  activeUserPseudo = pseudo || null;
  activeUserId = id || null;
});

function notifyUserOffline() {
  if (!activeUserId) return;
  try {
    const postData = JSON.stringify({ isOnline: false });
    const req = https.request({
      hostname: 'eldersea.tekao.fr',
      port: 443,
      path: `/api/users/${activeUserId}/online`,
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(postData)
      },
      timeout: 1500
    });
    req.on('error', () => {});
    req.write(postData);
    req.end();
  } catch (e) {}
}

app.on('before-quit', () => {
  isQuitting = true;
  notifyUserOffline();
});

app.on('will-quit', () => {
  if (rpc) {
    try {
      rpc.destroy();
    } catch (e) {}
  }
});

ipcMain.on('set-launch-on-startup', (event, enable) => {
  try {
    const loginOpts = { openAtLogin: enable };
    if (process.platform === 'win32') {
      loginOpts.path = process.execPath;
    }
    app.setLoginItemSettings(loginOpts);
    console.log(`[STARTUP] Set openAtLogin to ${enable}`);
  } catch (err) {
    console.error('[STARTUP ERROR]', err);
  }
});

ipcMain.on('set-background-mode', (event, enable) => {
  backgroundMode = enable;
  console.log(`[SETTINGS] Set backgroundMode to ${enable}`);
});

ipcMain.on('open-folder', (event, folderName) => {
  let targetPath = GAME_ROOT;
  if (folderName) {
    targetPath = path.join(GAME_ROOT, folderName);
  }
  if (!fs.existsSync(targetPath)) fs.mkdirSync(targetPath, { recursive: true });
  shell.openPath(targetPath);
});

ipcMain.on('show-item', (event, fullPath) => {
  if (fs.existsSync(fullPath)) {
    shell.showItemInFolder(fullPath);
  }
});

ipcMain.on('open-external-url', (event, url) => {
  shell.openExternal(url);
});

function encodeVarInt(value) {
  const buffer = [];
  while (true) {
    if ((value & ~0x7F) === 0) {
      buffer.push(value);
      break;
    } else {
      buffer.push((value & 0x7F) | 0x80);
      value >>>= 7;
    }
  }
  return Buffer.from(buffer);
}

function readVarInt(buffer, offset = 0) {
  let value = 0;
  let length = 0;
  let currentByte;
  while (true) {
    if (offset + length >= buffer.length) return null;
    currentByte = buffer[offset + length];
    value |= (currentByte & 0x7F) << (length * 7);
    length++;
    if ((currentByte & 0x80) !== 0x80) break;
  }
  return { value, length };
}

function pingMinecraftSingle(host = 'eldersea.tekao.fr', port = 25565, timeoutMs = 2000) {
  return new Promise((resolve) => {
    const socket = new nodeNet.Socket();
    let fullBuffer = Buffer.alloc(0);
    let resolved = false;

    const cleanup = () => {
      socket.removeAllListeners();
      socket.destroy();
    };

    socket.setTimeout(timeoutMs);

    socket.connect(port, host, () => {
      const hostBuf = Buffer.from(host, 'utf8');
      const portBuf = Buffer.alloc(2);
      portBuf.writeUInt16BE(port);

      // Minecraft 1.20.1 handshake (id 0x00, protocol 763, host, port, nextState 1)
      const handshakePayload = Buffer.concat([
        encodeVarInt(0x00),
        encodeVarInt(763),
        encodeVarInt(hostBuf.length),
        hostBuf,
        portBuf,
        encodeVarInt(1)
      ]);
      const handshakePacket = Buffer.concat([
        encodeVarInt(handshakePayload.length),
        handshakePayload
      ]);

      // Status Request (packet id 0x00)
      const statusPacket = Buffer.concat([
        encodeVarInt(1),
        encodeVarInt(0x00)
      ]);

      socket.write(handshakePacket);
      socket.write(statusPacket);
    });

    socket.on('data', (chunk) => {
      fullBuffer = Buffer.concat([fullBuffer, chunk]);
      try {
        let offset = 0;
        const packetLen = readVarInt(fullBuffer, offset);
        if (!packetLen) return;
        offset += packetLen.length;

        if (fullBuffer.length < offset + packetLen.value) return;

        const packetId = readVarInt(fullBuffer, offset);
        if (!packetId) return;
        offset += packetId.length;

        const strLen = readVarInt(fullBuffer, offset);
        if (!strLen) return;
        offset += strLen.length;

        const jsonStr = fullBuffer.toString('utf8', offset, offset + strLen.value);
        const data = JSON.parse(jsonStr);

        resolved = true;
        cleanup();
        resolve(data);
      } catch (e) {}
    });

    socket.on('error', () => {
      if (!resolved) { resolved = true; cleanup(); resolve(null); }
    });

    socket.on('timeout', () => {
      if (!resolved) { resolved = true; cleanup(); resolve(null); }
    });
  });
}

async function pingMinecraftDirect(host = 'eldersea.tekao.fr', port = 25565) {
  const result = await pingMinecraftSingle(host, port, 2000);
  if (!result || !result.players) return null;

  return {
    online: true,
    players: typeof result.players.online === 'number' ? result.players.online : 0,
    maxPlayers: typeof result.players.max === 'number' ? result.players.max : 200
  };
}

function fetchJsonUrl(url, headers = {}, timeoutMs = 3500) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { headers, timeout: timeoutMs }, (res) => {
      let d = '';
      res.on('data', c => d += c);
      res.on('end', () => {
        try {
          resolve(JSON.parse(d));
        } catch (e) {
          reject(e);
        }
      });
    });
    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy();
      reject(new Error('HTTP timeout'));
    });
  });
}

ipcMain.handle('get-server-status', async () => {
  // 1. Direct Minecraft SLP Ping via native TCP socket (~50ms, 0s cache, exact player count)
  try {
    const directResult = await pingMinecraftDirect('eldersea.tekao.fr', 25565);
    if (directResult && directResult.online) {
      return directResult;
    }
  } catch (err) {
    console.warn('[STATUS] Direct TCP ping failed, falling back to HTTP APIs...', err.message);
  }

  // 2. Fallback: mcstatus.io (rapide 2s, sans sample bloqué)
  try {
    const json = await fetchJsonUrl('https://api.mcstatus.io/v2/status/java/eldersea.tekao.fr', {}, 2000);
    if (json && typeof json.online === 'boolean') {
      return {
        online: json.online,
        players: json.players?.online ?? 0,
        maxPlayers: json.players?.max ?? 0
      };
    }
  } catch (err) {}

  // 3. Fallback: mcsrvstat.us
  try {
    const json = await fetchJsonUrl('https://api.mcsrvstat.us/3/eldersea.tekao.fr', { 'User-Agent': 'ElderSea-Launcher/1.0' }, 2000);
    if (json && typeof json.online === 'boolean') {
      return {
        online: json.online,
        players: json.players?.online ?? 0,
        maxPlayers: json.players?.max ?? 0
      };
    }
  } catch (err) {}

  return { online: false, players: 0, maxPlayers: 0 };
});

ipcMain.handle('verify-files', async () => {
  try {
    await syncHTTP(GAME_ROOT, true);
    return { success: true };
  } catch (err) {
    console.error('[INTEGRITY ERROR]', err);
    return { success: false, error: err.message };
  }
});

ipcMain.handle('check-mojang', async (event, pseudo) => {
  return new Promise((resolve) => {
    https.get(`https://api.mojang.com/users/profiles/minecraft/${pseudo}`, (res) => {
      resolve(res.statusCode === 200);
    }).on('error', () => resolve(false));
  });
});

function normalizeHostedImageUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  return rawUrl
    .trim()
    .replace(/^https?:\/\/eldersea\.tekao\.fr\/uploads\//i, 'https://eldersea.tekao.fr/api/uploads/');
}

async function verifyHostedImageUrl(url) {
  if (!url) return false;
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        Range: 'bytes=0-128',
        'User-Agent': 'ElderSea-Launcher/1.0'
      },
      signal: ctrl.signal
    });
    clearTimeout(timer);
    if (!res.ok) return false;
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    return contentType.startsWith('image/');
  } catch {
    return false;
  }
}

ipcMain.handle('upload-image-to-web', async (event, payload) => {
  try {
    let { base64Data, filename, mimeType, filePath } = payload || {};

    if (!base64Data && filePath && fs.existsSync(filePath)) {
      const diskBuf = fs.readFileSync(filePath);
      base64Data = diskBuf.toString('base64');
      if (!filename) filename = path.basename(filePath);
    }

    if (!base64Data) {
      return { success: false, error: "Aucune donnée de fichier." };
    }

    const buffer = Buffer.from(base64Data, 'base64');

    // 1. Contrôle de taille maximale : 10 Mo
    if (buffer.length > 10 * 1024 * 1024) {
      return { success: false, error: "Le fichier dépasse la taille maximale autorisée (10 Mo)." };
    }

    // 2. Contrôle et détection des Magic Bytes (signatures binaires)
    const isPng = buffer.length > 8 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
    const isJpg = buffer.length > 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    const isGif = buffer.length > 4 && buffer[0] === 0x47 && buffer[1] === 0x49 && buffer[2] === 0x46 && buffer[3] === 0x38;
    const isWebp = buffer.length > 12 && buffer.toString('utf8', 0, 4) === 'RIFF' && buffer.toString('utf8', 8, 12) === 'WEBP';

    if (!isPng && !isJpg && !isGif && !isWebp) {
      return { success: false, error: "Format non reconnu : Seules les véritables images (PNG, JPG, GIF, WEBP) sont acceptées." };
    }

    const detectedExt = isPng ? '.png' : isJpg ? '.jpg' : isGif ? '.gif' : '.webp';
    const effectiveMime = mimeType || (isPng ? 'image/png' : isJpg ? 'image/jpeg' : isGif ? 'image/gif' : 'image/webp');
    let sanitizedName = path.basename(filename || `image${detectedExt}`);
    if (!path.extname(sanitizedName)) {
      sanitizedName += detectedExt;
    }

    // 1. Essai 1 : Serveur ElderSea officiel (/api/uploads/... vérifié image/*)
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 25000);

      const res = await fetch('https://eldersea.tekao.fr/api/upload', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify({ base64Data, filename: sanitizedName }),
        signal: controller.signal
      });
      clearTimeout(timeout);

      if (res.ok) {
        const data = await res.json();
        if (data.success && data.url) {
          const resolvedUrl = normalizeHostedImageUrl(data.url);
          if (await verifyHostedImageUrl(resolvedUrl)) {
            console.log('[UPLOAD] Image hébergée sur ElderSea Cloud:', resolvedUrl);
            return { success: true, url: resolvedUrl };
          }
        }
      } else {
        console.warn('[UPLOAD ELDERSEA HTTP]', res.status);
      }
    } catch (primaryErr) {
      console.warn('[UPLOAD ELDERSEA FAIL]', primaryErr.message);
    }

    // 2. Essai 2 : Catbox.moe (Hébergement permanent sans expiration)
    try {
      const catboxCtrl = new AbortController();
      const catboxTimer = setTimeout(() => catboxCtrl.abort(), 25000);
      const catboxFd = new FormData();
      catboxFd.append('reqtype', 'fileupload');
      catboxFd.append('fileToUpload', new Blob([buffer], { type: effectiveMime }), sanitizedName);
      const catboxRes = await fetch('https://catbox.moe/user/api.php', {
        method: 'POST',
        body: catboxFd,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        },
        signal: catboxCtrl.signal
      });
      clearTimeout(catboxTimer);
      if (catboxRes.ok) {
        const textUrl = (await catboxRes.text() || '').trim();
        if (textUrl.startsWith('https://') && (await verifyHostedImageUrl(textUrl))) {
          console.log('[UPLOAD] Image hébergée de façon permanente sur Catbox:', textUrl);
          return { success: true, url: textUrl };
        }
      }
    } catch (catboxErr) {
      console.warn('[UPLOAD CATBOX FAIL]', catboxErr.message);
    }

    // 3. Essai 3 : Cloud Kappa (Miroir permanent secondaire vérifié)
    try {
      const kCtrl = new AbortController();
      const kTimer = setTimeout(() => kCtrl.abort(), 25000);
      const kappaFd = new FormData();
      kappaFd.append('file', new Blob([buffer], { type: effectiveMime }), sanitizedName);
      const kRes = await fetch('https://kappa.lol/api/upload', {
        method: 'POST',
        body: kappaFd,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        },
        signal: kCtrl.signal
      });
      clearTimeout(kTimer);
      if (kRes.ok) {
        const kData = await kRes.json();
        if (kData && kData.link) {
          const directUrl = kData.link.endsWith(detectedExt) ? kData.link : `${kData.link}${detectedExt}`;
          if (await verifyHostedImageUrl(directUrl)) {
            console.log('[UPLOAD] Image hébergée avec succès sur Kappa:', directUrl);
            return { success: true, url: directUrl };
          }
        }
      }
    } catch (kErr) {
      console.warn('[UPLOAD KAPPA FAIL]', kErr.message);
    }

    throw new Error("Impossible d'héberger l'image sur les serveurs disponibles.");
  } catch (err) {
    console.error('[SECURE UPLOAD ERROR]', err.message);
    return { success: false, error: err.message };
  }
});

ipcMain.handle('get-mods', async () => {
  try {
    const modsDir = path.join(GAME_ROOT, 'mods');
    if (!fs.existsSync(modsDir)) return [];
    return fs.readdirSync(modsDir).filter(f => f.endsWith('.jar')).map(f => ({ name: f }));
  } catch (e) { return []; }
});

ipcMain.handle('get-screenshots', async () => {
  try {
    const screenshotDir = path.join(GAME_ROOT, 'screenshots');
    if (!fs.existsSync(screenshotDir)) return [];
    return fs.readdirSync(screenshotDir).filter(f => /\.(png|jpg|jpeg)$/i.test(f)).map(f => {
      const fullPath = path.join(screenshotDir, f);
      return {
        name: f,
        url: `data:image/${path.extname(f).replace('.', '')};base64,${fs.readFileSync(fullPath).toString('base64')}`,
        fullPath: fullPath,
        time: fs.statSync(fullPath).mtimeMs
      };
    }).sort((a, b) => b.time - a.time);
  } catch (e) { return []; }
});

ipcMain.handle('delete-screenshot', async (event, fullPath) => {
  try {
    if (fs.existsSync(fullPath)) {
      fs.unlinkSync(fullPath);
      return true;
    }
    return false;
  } catch (e) {
    console.error('Erreur lors de la suppression du screenshot:', e);
    return false;
  }
});

let downloadSpeedTracker = {
  bytesInPeriod: 0,
  periodStartTime: Date.now(),
  currentSpeed: '0 Ko/s',
  lastActivity: Date.now()
};

let totalBytesTransferred = 0;

function resetDownloadTracking() {
  totalBytesTransferred = 0;
  downloadSpeedTracker.bytesInPeriod = 0;
  downloadSpeedTracker.periodStartTime = Date.now();
  downloadSpeedTracker.currentSpeed = '0 Ko/s';
  downloadSpeedTracker.lastActivity = Date.now();
}

function recordDownloadedBytes(bytes) {
  if (!bytes || bytes <= 0) return;
  totalBytesTransferred += bytes;
  downloadSpeedTracker.bytesInPeriod += bytes;
  downloadSpeedTracker.lastActivity = Date.now();
  const now = Date.now();
  const elapsed = (now - downloadSpeedTracker.periodStartTime) / 1000;
  if (elapsed >= 0.4) {
    const bps = downloadSpeedTracker.bytesInPeriod / elapsed;
    downloadSpeedTracker.bytesInPeriod = 0;
    downloadSpeedTracker.periodStartTime = now;
    if (bps >= 1048576) {
      downloadSpeedTracker.currentSpeed = (bps / 1048576).toFixed(1) + ' Mo/s';
    } else if (bps >= 1024) {
      downloadSpeedTracker.currentSpeed = Math.round(bps / 1024) + ' Ko/s';
    } else if (bps > 0) {
      downloadSpeedTracker.currentSpeed = Math.round(bps) + ' o/s';
    }
  }
}

function getCurrentDownloadSpeed() {
  if (Date.now() - downloadSpeedTracker.lastActivity > 2000) {
    downloadSpeedTracker.currentSpeed = '0 Ko/s';
  }
  return downloadSpeedTracker.currentSpeed;
}

function getBytesTransferredText() {
  if (totalBytesTransferred >= 1048576) {
    return (totalBytesTransferred / 1048576).toFixed(1) + ' Mo';
  } else if (totalBytesTransferred >= 1024) {
    return Math.round(totalBytesTransferred / 1024) + ' Ko';
  }
  return totalBytesTransferred > 0 ? totalBytesTransferred + ' o' : '0.0 Mo';
}

function downloadFile(url, dest) {
  return new Promise((resolve, reject) => {
    console.log(`[DL] Start: ${url}`);
    const request = net.request({ url: url, redirect: 'follow' });
    const timeout = setTimeout(() => {
      request.abort();
      reject(new Error("Timeout pendant le téléchargement"));
    }, 45000);
    request.on('response', (response) => {
      clearTimeout(timeout);
      if (response.statusCode !== 200) {
        console.error(`[DL ERROR] ${response.statusCode} for ${url}`);
        reject(new Error(`Status ${response.statusCode}`));
        return;
      }
      const file = fs.createWriteStream(dest);
      response.on('data', (chunk) => {
        file.write(chunk);
        recordDownloadedBytes(chunk.length);
      });
      response.on('end', () => { file.end(); resolve(); });
    });
    request.on('error', (err) => {
        clearTimeout(timeout);
        console.error(`[DL FATAL] ${err.message}`);
        reject(err);
    });
    request.end();
  });
}

function downloadJson(url, dest) {
  return new Promise((resolve, reject) => {
    https.get(url, (res) => {
      if (res.statusCode === 301 || res.statusCode === 302) return downloadJson(res.headers.location, dest).then(resolve).catch(reject);
      let data = '';
      res.on('data', (chunk) => data += chunk);
      res.on('end', () => { try { fs.writeFileSync(dest, data); resolve(JSON.parse(data)); } catch (e) { reject(e); } });
    }).on('error', reject);
  });
}

async function setupFabric(gameRoot, mcVersion, loaderVersion) {
  const versionId = `fabric-loader-${loaderVersion}-${mcVersion}`;
  const versionDir = path.join(gameRoot, 'versions', versionId);
  const jsonPath = path.join(versionDir, `${versionId}.json`);
  if (fs.existsSync(jsonPath)) return versionId;
  if (!fs.existsSync(versionDir)) fs.mkdirSync(versionDir, { recursive: true });
  const url = `https://meta.fabricmc.net/v2/versions/loader/${mcVersion}/${loaderVersion}/profile/json`;
  await downloadJson(url, jsonPath);
  return versionId;
}

async function limitConcurrency(tasks, limit) {
  const results = [];
  const executing = new Set();
  for (const task of tasks) {
    const p = Promise.resolve().then(() => task());
    results.push(p);
    executing.add(p);
    const clean = () => executing.delete(p);
    p.then(clean, clean);
    if (executing.size >= limit) {
      await Promise.race(executing);
    }
  }
  return Promise.all(results);
}

async function syncHTTP(gameRoot, isVerificationOnly = false) {
  const baseUrl = "https://eldersea.tekao.fr/launcher/";
  
  async function fetchList(dirUrl) {
      return new Promise((resolve, reject) => {
          const req = net.request({ url: dirUrl, redirect: 'follow' });
          const timeout = setTimeout(() => {
              req.abort();
              reject(new Error("Timeout pendant la récupération de la liste des fichiers"));
          }, 10000);
          req.on('response', (res) => {
              clearTimeout(timeout);
              if (res.statusCode !== 200) {
                  return resolve(""); 
              }
              let data = '';
              res.on('data', chunk => data += chunk.toString());
              res.on('end', () => resolve(data));
          });
          req.on('error', (err) => {
              clearTimeout(timeout);
              reject(err);
          });
          req.end();
      });
  }

  async function checkNeedsDownload(url, dest) {
      if (!fs.existsSync(dest)) return true;
      return new Promise((resolve) => {
          const req = net.request({ method: 'HEAD', url: url, redirect: 'follow' });
          const timeout = setTimeout(() => {
              req.abort();
              console.warn(`[SYNC] HEAD timeout pour ${url}, utilisation du fichier local.`);
              resolve(false);
          }, 1800);
          req.on('response', (res) => {
              clearTimeout(timeout);
              if (res.statusCode === 200) {
                  const remoteSize = parseInt(res.headers['content-length'] || '0', 10);
                  const localSize = fs.statSync(dest).size;
                  resolve(remoteSize > 0 && remoteSize !== localSize);
              } else {
                  console.warn(`[SYNC] HEAD statut ${res.statusCode} pour ${url}, utilisation du fichier local.`);
                  resolve(false);
              }
          });
          req.on('error', (err) => {
              clearTimeout(timeout);
              console.warn(`[SYNC] HEAD erreur pour ${url}: ${err.message}, utilisation du fichier local.`);
              resolve(false);
          });
          req.end();
      });
  }

  const filesToSync = [];
  const dirsToCreate = new Set();

  async function collectFiles(remoteDir, localDir) {
      dirsToCreate.add(localDir);
      const html = await fetchList(remoteDir);
      if (!html) return;
      
      const linkRegex = /<a\s+(?:[^>]*?\s+)?href=(["'])(.*?)\1/ig;
      let match;
      const items = [];
      while ((match = linkRegex.exec(html)) !== null) {
          let name = match[2];
          if (name.startsWith('?') || name.startsWith('/') || name === '../' || name.includes('..') || name.startsWith('http')) continue;
          items.push(name);
      }

      const isModsDir = localDir.endsWith('mods') || localDir.endsWith('mods\\') || localDir.endsWith('mods/');
      
      if (isModsDir && fs.existsSync(localDir)) {
          const localFiles = fs.readdirSync(localDir);
          for (const localFile of localFiles) {
              if (localFile.endsWith('.jar')) {
                  const serverHasMod = items.some(i => {
                      const decoded = decodeURIComponent(i.endsWith('/') ? i.slice(0, -1) : i);
                      return decoded === localFile;
                  });
                  if (!serverHasMod) {
                      try {
                          fs.unlinkSync(path.join(localDir, localFile)); 
                          console.log(`[SYNC] Suppression du mod local (non présent sur le serveur): ${localFile}`); 
                      } catch (e) {
                          console.warn(`[SYNC] Échec de la suppression du mod local ${localFile}:`, e);
                      }
                  }
              }
          }
      }

      const subDirTasks = [];
      for (const item of items) {
          const itemUrl = remoteDir + item;
          const decodedName = decodeURIComponent(item.endsWith('/') ? item.slice(0, -1) : item);
          const localFile = path.join(localDir, decodedName);

          if (decodedName.toLowerCase() === '.htaccess') continue;

          if (item.endsWith('/')) {
              subDirTasks.push(collectFiles(itemUrl, localFile));
          } else {
              filesToSync.push({
                  url: itemUrl,
                  dest: localFile,
                  isLibrary: localFile.includes('libraries') || localFile.includes('versions')
              });
          }
      }
      if (subDirTasks.length > 0) {
          await Promise.all(subDirTasks);
      }
  }

  try {
      console.log("[SYNC] Début de la collecte des fichiers...");
      await collectFiles(baseUrl, gameRoot);
      console.log(`[SYNC] Collecte terminée. ${filesToSync.length} fichiers trouvés.`);

      // Création des répertoires nécessaires
      for (const dir of dirsToCreate) {
          if (!fs.existsSync(dir)) {
              fs.mkdirSync(dir, { recursive: true });
          }
      }

      let completedTasks = 0;
      const totalTasks = filesToSync.length;
      let lastSyncProgressTick = 0;

      const sendSyncProgress = (filename) => {
          completedTasks++;
          const now = Date.now();
          if (now - lastSyncProgressTick > 75 || completedTasks === totalTasks) {
              lastSyncProgressTick = now;
              if (mainWindow && !mainWindow.isDestroyed()) {
                  if (!isVerificationOnly) {
                      mainWindow.webContents.send('launch-progress', {
                          type: 'Vérification & Téléchargement...',
                          task: completedTasks,
                          total: totalTasks,
                          filename: filename,
                          speed: getCurrentDownloadSpeed(),
                          bytesText: getBytesTransferredText()
                      });
                  }
                  mainWindow.webContents.send('verify-progress', {
                      completed: completedTasks,
                      total: totalTasks,
                      filename: filename
                  });
              }
          }
      };

      // Création des tâches de vérification et de téléchargement
      const tasks = filesToSync.map(file => async () => {
          try {
              let needsDl = false;
              if (!fs.existsSync(file.dest)) {
                  needsDl = true;
              } else if (!file.isLibrary) {
                  needsDl = await checkNeedsDownload(file.url, file.dest);
              }

              if (needsDl) {
                  console.log(`[SYNC] Téléchargement: ${file.url}`);
                  await downloadFile(file.url, file.dest);
              }
          } finally {
              const relativePath = path.relative(gameRoot, file.dest).replace(/\\/g, '/');
              sendSyncProgress(relativePath);
          }
      });

      // Exécuter les tâches en parallèle avec une concurrence optimisée de 25
      await limitConcurrency(tasks, 25);
      console.log("[SYNC] Synchronisation terminée avec succès.");

  } catch (err) {
      console.error("[HTTP SYNC ERROR]", err.message);
      if (mainWindow && !mainWindow.isDestroyed()) {
          if (!isVerificationOnly) {
              mainWindow.webContents.send('launch-error', "Erreur de connexion au serveur de fichiers (HTTP) : " + err.message);
          }
      }
      throw err;
  }

  if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('mods-updated');
  }
}

function findPortableJavaBinary(dir) {
  if (!fs.existsSync(dir)) return null;
  const targetName = process.platform === 'win32' ? 'javaw.exe' : 'java';
  try {
    const files = fs.readdirSync(dir);
    for (const f of files) {
      const fp = path.join(dir, f);
      if (fs.statSync(fp).isDirectory()) {
        const res = findPortableJavaBinary(fp);
        if (res) return res;
      } else if (f.toLowerCase() === targetName) {
        if (process.platform === 'win32' || path.basename(path.dirname(fp)) === 'bin') {
          return fp;
        }
      }
    }
  } catch (e) {}
  return null;
}

function getJavaPath() {
  if (process.platform === 'darwin') {
    const jvmDirs = [
      '/Library/Java/JavaVirtualMachines',
      path.join(HOME_DIR, 'Library', 'Java', 'JavaVirtualMachines')
    ];
    for (const baseDir of jvmDirs) {
      if (fs.existsSync(baseDir)) {
        try {
          const dirs = fs.readdirSync(baseDir).filter(d => d.includes('17'));
          for (const d of dirs) {
            const p = path.join(baseDir, d, 'Contents', 'Home', 'bin', 'java');
            if (fs.existsSync(p)) return p;
          }
        } catch (e) {}
      }
    }

    const macCandidates = [
      '/opt/homebrew/opt/openjdk@17/bin/java',
      '/opt/homebrew/opt/temurin@17/bin/java',
      '/usr/local/opt/openjdk@17/bin/java',
      '/usr/local/opt/temurin@17/bin/java',
      path.join(HOME_DIR, 'Library', 'Application Support', 'minecraft', 'runtime', 'java-runtime-gamma', 'mac-os-arm64', 'java-runtime-gamma', 'jre.bundle', 'Contents', 'Home', 'bin', 'java'),
      path.join(HOME_DIR, 'Library', 'Application Support', 'minecraft', 'runtime', 'java-runtime-gamma', 'mac-os', 'java-runtime-gamma', 'jre.bundle', 'Contents', 'Home', 'bin', 'java')
    ];
    for (const candidate of macCandidates) {
      if (fs.existsSync(candidate)) return candidate;
    }

    const portableMac = findPortableJavaBinary(path.join(GAME_ROOT, 'runtime', 'java-17'));
    if (portableMac) return portableMac;

    return null;
  }

  if (process.platform !== 'win32') {
    const portableLinux = findPortableJavaBinary(path.join(GAME_ROOT, 'runtime', 'java-17'));
    return portableLinux || 'java';
  }

  const defaultPath = "C:\\Program Files\\Java\\jdk-17\\bin\\javaw.exe";
  if (fs.existsSync(defaultPath)) return defaultPath;

  const adoptiumDir = "C:\\Program Files\\Eclipse Adoptium";
  if (fs.existsSync(adoptiumDir)) {
    try {
      const dirs = fs.readdirSync(adoptiumDir);
      const jdk17Dir = dirs.find(d => d.startsWith('jdk-17'));
      if (jdk17Dir) {
        const p = path.join(adoptiumDir, jdk17Dir, 'bin', 'javaw.exe');
        if (fs.existsSync(p)) return p;
      }
    } catch (e) {}
  }

  const javaDir = "C:\\Program Files\\Java";
  if (fs.existsSync(javaDir)) {
    try {
      const dirs = fs.readdirSync(javaDir);
      const jdk17Dir = dirs.find(d => d.startsWith('jdk-17') || d.startsWith('jre-17'));
      if (jdk17Dir) {
        const p = path.join(javaDir, jdk17Dir, 'bin', 'javaw.exe');
        if (fs.existsSync(p)) return p;
      }
    } catch (e) {}
  }

  const localAppData = process.env.LOCALAPPDATA || '';
  const officialMcJava = path.join(localAppData, 'Packages', 'Microsoft.4294827C24A01_8wekyb3d8bbwe', 'LocalCache', 'Local', 'runtime', 'java-runtime-gamma', 'windows-x64', 'java-runtime-gamma', 'bin', 'javaw.exe');
  if (fs.existsSync(officialMcJava)) return officialMcJava;

  const programFiles = process.env.PROGRAMFILES || 'C:\\Program Files';
  const officialMcJavaStandalone = path.join(programFiles, 'Minecraft Launcher', 'runtime', 'java-runtime-gamma', 'windows-x64', 'java-runtime-gamma', 'bin', 'javaw.exe');
  if (fs.existsSync(officialMcJavaStandalone)) return officialMcJavaStandalone;

  const programFilesX86 = process.env['PROGRAMFILES(X86)'] || 'C:\\Program Files (x86)';
  const officialMcJavaStandaloneX86 = path.join(programFilesX86, 'Minecraft Launcher', 'runtime', 'java-runtime-gamma', 'windows-x64', 'java-runtime-gamma', 'bin', 'javaw.exe');
  if (fs.existsSync(officialMcJavaStandaloneX86)) return officialMcJavaStandaloneX86;

  return "javaw";
}

async function setupPortableJava(gameRoot) {
  const javaFolder = path.join(gameRoot, 'runtime', 'java-17');

  const existingJava = findPortableJavaBinary(javaFolder);
  if (existingJava) {
    if (process.platform !== 'win32') {
      try { fs.chmodSync(existingJava, 0o755); } catch (e) {}
    }
    return existingJava;
  }

  console.log("[JAVA] Aucun Java 17 trouvé. Téléchargement d'un JRE portable...");
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('launch-progress', { type: 'Téléchargement Java 17 (obligatoire)...', task: 5, total: 100 });
  }

  const runtimeDir = path.join(gameRoot, 'runtime');
  if (!fs.existsSync(runtimeDir)) fs.mkdirSync(runtimeDir, { recursive: true });
  if (!fs.existsSync(javaFolder)) fs.mkdirSync(javaFolder, { recursive: true });

  let archivePath;
  let downloadUrl;

  if (process.platform === 'darwin') {
    archivePath = path.join(runtimeDir, 'java-17-mac.tar.gz');
    downloadUrl = process.arch === 'arm64'
      ? "https://github.com/adoptium/temurin17-binaries/releases/download/jdk-17.0.10%2B7/OpenJDK17U-jre_aarch64_mac_hotspot_17.0.10_7.tar.gz"
      : "https://github.com/adoptium/temurin17-binaries/releases/download/jdk-17.0.10%2B7/OpenJDK17U-jre_x64_mac_hotspot_17.0.10_7.tar.gz";
  } else {
    archivePath = path.join(runtimeDir, 'java-17.zip');
    downloadUrl = "https://github.com/adoptium/temurin17-binaries/releases/download/jdk-17.0.10%2B7/OpenJDK17U-jre_x64_windows_hotspot_17.0.10_7.zip";
  }

  await downloadFile(downloadUrl, archivePath);

  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('launch-progress', { type: 'Extraction de Java...', task: 15, total: 100 });
  }

  return new Promise((resolve, reject) => {
    const cmd = process.platform === 'darwin'
      ? `tar -xzf "${archivePath}" -C "${javaFolder}"`
      : `powershell -Command "Expand-Archive -Path '${archivePath.replace(/'/g, "''")}' -DestinationPath '${javaFolder.replace(/'/g, "''")}' -Force"`;

    exec(cmd, (err) => {
      try { fs.unlinkSync(archivePath); } catch (e) {}

      if (err) {
        console.error("[JAVA EXTRACTION ERROR]", err);
        reject(err);
      } else {
        const foundPath = findPortableJavaBinary(javaFolder);
        if (foundPath) {
          if (process.platform !== 'win32') {
            try { fs.chmodSync(foundPath, 0o755); } catch (e) {}
          }
          console.log("[JAVA] Java portable installé avec succès :", foundPath);
          resolve(foundPath);
        } else {
          reject(new Error("Exécutable Java introuvable après extraction"));
        }
      }
    });
  });
}

async function handleCheckForUpdatesManual() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.show();
    mainWindow.focus();
  }

  // 1. Production electron-updater check
  if (process.env.NODE_ENV !== 'development' && app.isPackaged) {
    try {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('show-toast', {
          title: 'MISES À JOUR',
          message: 'Recherche de mises à jour en cours...',
          type: 'info'
        });
      }
      const updateResult = await autoUpdater.checkForUpdates();
      if (updateResult && updateResult.updateInfo && updateResult.updateInfo.version !== app.getVersion()) {
        return { status: 'available', version: updateResult.updateInfo.version };
      } else {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('show-toast', {
            title: 'MISES À JOUR',
            message: `Votre launcher est à jour ! Vous disposez de la dernière version officielle (v${app.getVersion()}).`,
            type: 'success'
          });
        }
        return { status: 'latest', version: app.getVersion() };
      }
    } catch (err) {
      console.warn('[UPDATER ERROR]', err.message);
    }
  }

  // 2. Direct GitHub Releases Verification
  try {
    const ghRes = await fetch('https://api.github.com/repos/shoxcx/eldersea-launcher/releases/latest', {
      headers: { 'User-Agent': 'ElderSea-Launcher' }
    });
    if (ghRes.ok) {
      const release = await ghRes.json();
      const latestTag = (release.tag_name || release.name || '').replace(/^v/i, '').trim();
      const curVer = app.getVersion().replace(/^v/i, '').trim();
      const isNewer = (a, b) => {
        const pa = a.split('.').map(n => parseInt(n, 10) || 0);
        const pb = b.split('.').map(n => parseInt(n, 10) || 0);
        for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
          if ((pa[i] || 0) > (pb[i] || 0)) return true;
          if ((pa[i] || 0) < (pb[i] || 0)) return false;
        }
        return false;
      };
      if (latestTag && isNewer(latestTag, curVer)) {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('show-toast', {
            title: 'MISE À JOUR DISPONIBLE',
            message: `Une nouvelle version d'ElderSea (v${latestTag}) est disponible !`,
            type: 'info'
          });
        }
        return { status: 'available', version: latestTag };
      }
    }
  } catch (e) {}

  // Fallback: launcher is up to date
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('show-toast', {
      title: 'MISES À JOUR',
      message: `Votre launcher est à jour ! Vous disposez de la dernière version officielle (v${app.getVersion()}).`,
      type: 'success'
    });
  }
  return { status: 'latest', version: app.getVersion() };
}

ipcMain.handle('check-for-updates-manual', async () => {
  return await handleCheckForUpdatesManual();
});

function createTray() {
  if (tray && !tray.isDestroyed()) return;

  const iconPath = getIconPath();
  try {
    let trayImage = iconPath;
    if (process.platform === 'darwin') {
      trayImage = nativeImage.createFromPath(iconPath).resize({ width: 18, height: 18 });
    }
    tray = new Tray(trayImage);
    tray.setToolTip('ElderSea RPG');

    const contextMenu = Menu.buildFromTemplate([
      {
        label: 'Afficher le launcher',
        click: () => {
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.show();
            mainWindow.focus();
          }
        }
      },
      { type: 'separator' },
      {
        label: 'Vérification des MAJ',
        click: async () => {
          await handleCheckForUpdatesManual();
        }
      },
      {
        label: 'Vérification des fichiers',
        click: () => {
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.show();
            mainWindow.focus();
            mainWindow.webContents.send('trigger-verify-files');
          }
        }
      },
      { type: 'separator' },
      {
        label: 'Quitter',
        click: () => {
          isQuitting = true;
          app.quit();
        }
      }
    ]);

    tray.setContextMenu(contextMenu);

    tray.on('click', () => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        if (mainWindow.isVisible()) {
          mainWindow.hide();
        } else {
          mainWindow.show();
          mainWindow.focus();
        }
      }
    });

    tray.on('double-click', () => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.show();
        mainWindow.focus();
      }
    });
    console.log('[TRAY] System tray created successfully');
  } catch (err) {
    console.error('[TRAY ERROR]', err);
  }
}

ipcMain.on('launch-game', async (event, { pseudo, ram, resolution }) => {
  if (isLaunchInProgress || isGameRunning) {
    console.log('[LAUNCH] Lancement déjà en cours ou jeu actif, clic ignoré.');
    return;
  }
  isLaunchInProgress = true;
  isGameRunning = true;
  resetDownloadTracking();

  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('game-status', true);
  }

  if (showConsole) {
    createConsoleWindow();
  } else {
    if (consoleWindow && !consoleWindow.isDestroyed()) {
      consoleWindow.close();
    }
  }

  logBuffer = [];
  appendToLogBuffer("[MCLC] Début du lancement d'ElderSea...");

  if (consoleWindow && !consoleWindow.isDestroyed()) {
    consoleWindow.webContents.send('game-status', 'running');
  }

  setDiscordActivity('Préparation du jeu...', 'Vérification des ressources', Date.now());

  try {
    if (!fs.existsSync(GAME_ROOT)) fs.mkdirSync(GAME_ROOT, { recursive: true });

    // Détection et installation de Java portable si manquant
    let javaExecutable = getJavaPath();
    if ((javaExecutable === "javaw" && process.platform === 'win32') || (!javaExecutable && process.platform === 'darwin')) {
      try {
        javaExecutable = await setupPortableJava(GAME_ROOT);
      } catch (err) {
        console.error("[JAVA DOWNLOAD FAIL]", err);
        appendToLogBuffer(`[WARN] Échec de la configuration Java: ${err.message}`);
        javaExecutable = process.platform === 'win32' ? "javaw" : "java";
      }
    }

    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('launch-progress', { type: 'Chargement Forge...', task: 20, total: 100 });
    }
    appendToLogBuffer("[MCLC] Chargement de Forge...");
    try {
      await syncHTTP(GAME_ROOT);
    } catch (err) {
      console.warn("[SYNC WARNING] Échec de la synchronisation avec le serveur, utilisation des fichiers existants:", err.message);
      appendToLogBuffer(`[WARN] Échec de la synchronisation : ${err.message}`);
      appendToLogBuffer("[WARN] Démarrage du jeu en mode hors-ligne avec les fichiers existants...");
    }
    
    // Patch des icônes d'assets après synchronisation
    patchMinecraftAssetIcons();

    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('launch-progress', { type: 'Décollage...', task: 80, total: 100 });
    }
    appendToLogBuffer("[MCLC] Décollage imminent...");

    // Résolution de la fenêtre de jeu - Toujours modulable et redimensionnable à volonté
    let winWidth = 1280;
    let winHeight = 720;
    let shouldMaximize = false;

    try {
      const primaryDisplay = screen.getPrimaryDisplay();
      const workArea = primaryDisplay ? primaryDisplay.workAreaSize : { width: 1920, height: 1080 };

      // Dimensions flottantes de sécurité pour que la fenêtre soit TOUJOURS manipulable et visible
      const safeMaxWidth = Math.max(900, workArea.width - 64);
      const safeMaxHeight = Math.max(600, workArea.height - 80);

      if (resolution === 'fullscreen') {
        shouldMaximize = true;
        winWidth = safeMaxWidth;
        winHeight = safeMaxHeight;
      } else if (resolution === 'auto' || !resolution) {
        shouldMaximize = false;
        winWidth = Math.min(1280, safeMaxWidth);
        winHeight = Math.min(720, safeMaxHeight);
      } else if (typeof resolution === 'string' && resolution.includes('x')) {
        const parts = resolution.split('x').map(p => parseInt(p.trim(), 10));
        if (parts.length === 2 && !isNaN(parts[0]) && !isNaN(parts[1])) {
          const reqW = parts[0];
          const reqH = parts[1];
          // Si la résolution demandée (ex: 4K 3840x2160, 2K, etc.) égale ou dépasse l'écran,
          // on maximise proprement la fenêtre tout en conservant la barre de titre et les poignées de redimensionnement
          if (reqW >= workArea.width || reqH >= workArea.height) {
            shouldMaximize = true;
            winWidth = safeMaxWidth;
            winHeight = safeMaxHeight;
          } else {
            shouldMaximize = false;
            winWidth = reqW;
            winHeight = reqH;
          }
        }
      }
    } catch (e) {
      winWidth = 1280;
      winHeight = 720;
    }

    // Synchronisation avec options.txt : Toujours fenêtré modulable et jamais bloqué en plein écran exclusif
    try {
      const optionsTxtPath = path.join(GAME_ROOT, 'options.txt');
      if (fs.existsSync(optionsTxtPath)) {
        let optContent = fs.readFileSync(optionsTxtPath, 'utf8');
        optContent = optContent.replace(/fullscreen:(false|true)/g, 'fullscreen:false');
        optContent = optContent.replace(/overrideWidth:\d+/g, 'overrideWidth:0');
        optContent = optContent.replace(/overrideHeight:\d+/g, 'overrideHeight:0');
        fs.writeFileSync(optionsTxtPath, optContent, 'utf8');
      }
    } catch (e) {
      console.warn('[OPTIONS] Échec de la synchronisation fullscreen:', e.message);
    }

    // Pour Forge 1.20.1, on utilise l'ID de version forge correspondant
    const forgeVersion = "1.20.1-forge-47.4.20"; 
    const criticalFiles = [
      path.join(GAME_ROOT, "libraries/net/minecraft/client/1.20.1-20230612.114412/client-1.20.1-20230612.114412-srg.jar"),
      path.join(GAME_ROOT, "libraries/net/minecraft/client/1.20.1-20230612.114412/client-1.20.1-20230612.114412-extra.jar"),
      path.join(GAME_ROOT, "libraries/net/minecraftforge/forge/1.20.1-47.4.20/forge-1.20.1-47.4.20-client.jar")
    ];
    criticalFiles.forEach(f => {
      console.log(`[DEBUG] Checking ${f}: ${fs.existsSync(f) ? 'EXISTS' : 'MISSING'}`);
      if (fs.existsSync(f)) {
        console.log(`[DEBUG] Size: ${fs.statSync(f).size} bytes`);
        appendToLogBuffer(`[MCLC] Fichier critique valide: ${path.basename(f)}`);
      } else {
        appendToLogBuffer(`[WARN] Fichier critique manquant: ${path.basename(f)}`);
      }
    });

    const authMethod = {
      access_token: "0", client_token: "0", uuid: "00000000-0000-0000-0000-000000000000",
      name: pseudo || "Joueur", user_properties: "{}"
    };
    
    const libsDir = path.join(GAME_ROOT, 'libraries');
    const cpSep = process.platform === 'win32' ? ';' : ':';
    
    // Forge 1.20.1 module path construction
    const modulePath = [
      path.join(libsDir, 'cpw/mods/bootstraplauncher/1.1.2/bootstraplauncher-1.1.2.jar'),
      path.join(libsDir, 'cpw/mods/securejarhandler/2.1.10/securejarhandler-2.1.10.jar'),
      path.join(libsDir, 'org/ow2/asm/asm-commons/9.9.1/asm-commons-9.9.1.jar'),
      path.join(libsDir, 'org/ow2/asm/asm-util/9.9.1/asm-util-9.9.1.jar'),
      path.join(libsDir, 'org/ow2/asm/asm-analysis/9.9.1/asm-analysis-9.9.1.jar'),
      path.join(libsDir, 'org/ow2/asm/asm-tree/9.9.1/asm-tree-9.9.1.jar'),
      path.join(libsDir, 'org/ow2/asm/asm/9.9.1/asm-9.9.1.jar'),
      path.join(libsDir, 'net/minecraftforge/JarJarFileSystems/0.3.19/JarJarFileSystems-0.3.19.jar')
    ].join(cpSep);

    let opts = {
      authorization: authMethod,
      root: GAME_ROOT,
      version: { number: "1.20.1", type: "release", custom: "1.20.1-forge-47.4.20" },
      memory: { max: `${ram}G`, min: "2G" },
      window: { 
        title: "ElderSea RPG 1.20.1", 
        width: winWidth, 
        height: winHeight,
        fullscreen: false 
      },
      javaPath: javaExecutable,
      customArgs: [
        ...(process.platform === 'darwin' ? [
          "-Xdock:name=ElderSea RPG",
          `-Xdock:icon=${getPhysicalIconPath()}`
        ] : []),
        "-XX:-ShowMessageBoxOnError",
        "-XX:+UnlockExperimentalVMOptions",
        "-XX:+UseG1GC",
        "-XX:G1NewSizePercent=20",
        "-XX:G1ReservePercent=20",
        "-XX:MaxGCPauseMillis=50",
        "-XX:G1HeapRegionSize=32M",
        "-DlibraryDirectory=" + libsDir,
        "-DignoreList=bootstraplauncher,securejarhandler,asm-commons,asm-util,asm-analysis,asm-tree,asm,JarJarFileSystems,client-extra,fmlcore,javafmllanguage,lowcodelanguage,mclanguage,forge-,1.20.1-forge-47.4.20.jar",
        "-DmergeModules=jna-5.10.0.jar,jna-platform-5.10.0.jar",
        "-p", modulePath,
        "--add-modules", "ALL-MODULE-PATH",
        "--add-opens", "java.base/java.util.jar=cpw.mods.securejarhandler",
        "--add-opens", "java.base/java.lang.invoke=cpw.mods.securejarhandler",
        "--add-opens", "java.base/java.lang=ALL-UNNAMED",
        "--add-opens", "java.base/java.util=ALL-UNNAMED",
        "--add-opens", "java.base/java.net=ALL-UNNAMED",
        "--add-opens", "java.base/java.nio.file=ALL-UNNAMED",
        "--add-exports", "java.base/sun.security.util=cpw.mods.securejarhandler",
        "--add-exports", "jdk.naming.dns/com.sun.jndi.dns=java.naming"
      ]
    };

    function getRecentCrashDetails(logsList = []) {
      let logsText = logsList.slice(-150).join('\n');
      let crashReport = null;
      let crashReportPath = null;

      const crashReportsDir = path.join(GAME_ROOT, 'crash-reports');
      try {
        if (fs.existsSync(crashReportsDir)) {
          const files = fs.readdirSync(crashReportsDir)
            .filter(f => f.startsWith('crash-') && f.endsWith('.txt'))
            .map(f => {
              const filePath = path.join(crashReportsDir, f);
              const stat = fs.statSync(filePath);
              return { name: f, path: filePath, mtime: stat.mtimeMs };
            })
            .sort((a, b) => b.mtime - a.mtime);

          if (files.length > 0 && (Date.now() - files[0].mtime) < 300000) { // 5 minutes
            crashReport = fs.readFileSync(files[0].path, 'utf8');
            crashReportPath = files[0].path;
          }
        }
      } catch (err) {
        console.error("Error reading crash reports:", err);
      }

      if (logsText.length < 300) {
        const latestLogPath = path.join(GAME_ROOT, 'logs', 'latest.log');
        try {
          if (fs.existsSync(latestLogPath)) {
            const fullLog = fs.readFileSync(latestLogPath, 'utf8');
            const lines = fullLog.split('\n');
            logsText = lines.slice(-100).join('\n');
          }
        } catch (err) {}
      }

      return { logs: logsText, crashReport, crashReportPath };
    }
    
    let gameStarted = false;
    let jvmLogs = [];
    launcher.on('data', (e) => {
        console.log("[JVM]", e);
        jvmLogs.push(e);
        if (jvmLogs.length > 200) jvmLogs.shift();
        
        appendToLogBuffer(e);
        
        if (!gameStarted) {
            gameStarted = true;
            isLaunchInProgress = false;
            setDiscordActivity('En jeu', `Joueur : ${pseudo || 'Joueur'}`, Date.now(), true);
            if (mainWindow && !mainWindow.isDestroyed()) {
              mainWindow.webContents.send('game-status', true);
              mainWindow.webContents.send('hide-progress');
              if (backgroundMode) {
                mainWindow.hide();
                createTray();
              }
            }
            applyMinecraftWindowIcon(activeMinecraftProcess?.pid, shouldMaximize);
            triggerDeliverPendingPurchases(pseudo);
        }
    });

    launcher.on('debug', (e) => {
      console.log("[DEBUG]", e);
      appendToLogBuffer(`[DEBUG] ${e}`);
    });
    
    launcher.on('error', (e) => {
        console.error("[MCLC ERROR]", e);
        appendToLogBuffer(`[ERROR] ${e}`);
        if (mainWindow && !mainWindow.isDestroyed()) {
            const crashDetails = getRecentCrashDetails(jvmLogs);
            const crashPayload = {
              code: 'ERR_MCLC',
              title: "Erreur de lancement Minecraft",
              message: e.toString(),
              logs: crashDetails.logs ? `${e.toString()}\n\n--- Derniers logs console ---\n${crashDetails.logs}` : e.toString(),
              crashReport: crashDetails.crashReport,
              crashReportPath: crashDetails.crashReportPath
            };
            mainWindow.webContents.send('game-crashed', crashPayload);
            mainWindow.webContents.send('launch-error', crashPayload);
        }
    });
    
    let globalMclcProgress = { type: 'Fichiers de jeu...', task: 0, total: 100 };
    let lastProgressTick = 0;

    launcher.on('progress', (e) => {
      globalMclcProgress = {
        type: e.type === 'assets' ? 'Ressources graphiques...' : e.type === 'natives' ? 'Bibliothèques système...' : 'Fichiers de jeu...',
        task: e.task,
        total: e.total
      };
      const now = Date.now();
      if (now - lastProgressTick > 100 || e.task === e.total || e.task === 0) {
        lastProgressTick = now;
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('launch-progress', {
            ...globalMclcProgress,
            filename: null,
            speed: getCurrentDownloadSpeed(),
            bytesText: getBytesTransferredText()
          });
        }
        appendToLogBuffer(`[MCLC] Progression: ${e.type} (${e.task}/${e.total})`);
      }
    });
    
    let lastDlTick = 0;
    let lastMclcFileBytes = {};
    launcher.on('download-status', (e) => {
        const prev = lastMclcFileBytes[e.name] || 0;
        if (e.current > prev) {
          recordDownloadedBytes(e.current - prev);
        }
        lastMclcFileBytes[e.name] = e.current;

        const now = Date.now();
        if (now - lastDlTick > 100 || e.current === e.total) {
          lastDlTick = now;
          if (mainWindow && !mainWindow.isDestroyed()) {
              mainWindow.webContents.send('launch-progress', {
                  ...globalMclcProgress,
                  fileCurrent: e.current,
                  fileTotal: e.total,
                  filename: e.name,
                  speed: getCurrentDownloadSpeed(),
                  bytesText: getBytesTransferredText()
              });
          }
          appendToLogBuffer(`[DL] ${e.type}: ${e.name} (${e.current}/${e.total})`);
        }
    });
    
    launcher.on('close', (code) => {
        isLaunchInProgress = false;
        isGameRunning = false;
        isIconWatcherRunning = false;
        activeMinecraftProcess = null;
        setDiscordActivity('Dans le launcher', 'Prêt à naviguer');

        if (consoleWindow && !consoleWindow.isDestroyed()) {
          consoleWindow.webContents.send('game-status', code !== 0 && code !== null ? 'crashed' : 'idle');
        }

        if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('game-status', false);
            mainWindow.webContents.send('launch-finished');
            
            // Restore launcher window
            mainWindow.show();
            mainWindow.focus();

            // Destroy system tray icon
            if (tray) {
              tray.destroy();
              tray = null;
            }
            
            if (code !== 0 && code !== null) {
                const crashDetails = getRecentCrashDetails(jvmLogs);
                const crashPayload = {
                  code,
                  title: `Le jeu a planté (Code de sortie: ${code})`,
                  message: `Le jeu s'est arrêté inopinément avec le code de sortie ${code}.`,
                  logs: crashDetails.logs || jvmLogs.join('\n'),
                  crashReport: crashDetails.crashReport,
                  crashReportPath: crashDetails.crashReportPath
                };
                mainWindow.webContents.send('game-crashed', crashPayload);
                mainWindow.webContents.send('launch-error', crashPayload);
                appendToLogBuffer(`[FATAL] Le jeu a planté avec le code de sortie: ${code}`);
            } else {
                appendToLogBuffer(`[MCLC] Le jeu s'est arrêté normalement.`);
            }
        }
    });

    console.log("[FORGE] Lancement du moteur...");
    appendToLogBuffer("[MCLC] Lancement final du moteur Minecraft...");
    patchMinecraftAssetIcons();
    activeMinecraftProcess = await launcher.launch(opts);
    if (activeMinecraftProcess && activeMinecraftProcess.pid) {
      applyMinecraftWindowIcon(activeMinecraftProcess.pid, shouldMaximize);
    }
    
  } catch (error) {
    isLaunchInProgress = false;
    isGameRunning = false;
    activeMinecraftProcess = null;
    setDiscordActivity('Dans le launcher', 'Prêt à naviguer');

    if (consoleWindow && !consoleWindow.isDestroyed()) {
      consoleWindow.webContents.send('game-status', 'crashed');
    }

    appendToLogBuffer(`[FATAL] Erreur critique de lancement: ${error.message}`);

    if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('game-status', false);
        console.error("[FATAL ERROR]", error);
        const crashPayload = {
          code: 'ERR_FATAL',
          title: "Erreur critique de lancement",
          message: error.message || error.toString(),
          logs: error.stack || error.toString(),
          crashReport: null
        };
        mainWindow.webContents.send('game-crashed', crashPayload);
        mainWindow.webContents.send('launch-error', crashPayload);
    }
  }
});

// Configuration de l'autoUpdater avec envoi du statut au Renderer React
autoUpdater.on('checking-for-update', () => {
  console.log('[UPDATER] Recherche de mise à jour...');
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('update-status', { status: 'checking' });
  }
});

autoUpdater.on('update-available', (info) => {
  console.log('[UPDATER] Nouvelle mise à jour trouvée:', info.version);
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('update-status', { status: 'available', version: info.version });
  }
});

autoUpdater.on('update-not-available', () => {
  console.log('[UPDATER] Aucune mise à jour disponible.');
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('update-status', { status: 'not-available' });
  }
});

autoUpdater.on('error', (err) => {
  console.error('[UPDATER ERROR]', err);
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('update-status', { status: 'error', message: err.message || err.toString() });
  }
});

autoUpdater.on('download-progress', (progressObj) => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('update-status', { 
      status: 'downloading', 
      percent: Math.round(progressObj.percent)
    });
  }
});

autoUpdater.on('update-downloaded', (info) => {
  console.log('[UPDATER] Mise à jour téléchargée:', info.version);
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('update-status', { status: 'downloaded', version: info.version });
  }
});

ipcMain.on('install-update', () => {
  autoUpdater.quitAndInstall();
});

function getPhysicalIconPath() {
  const targetDir = GAME_ROOT;
  if (!fs.existsSync(targetDir)) {
    fs.mkdirSync(targetDir, { recursive: true });
  }
  const targetPath = path.join(targetDir, 'eldersea_app_icon.png');
  try {
    const src = getIconPath();
    if (fs.existsSync(src)) {
      const data = fs.readFileSync(src);
      fs.writeFileSync(targetPath, data);
      return targetPath;
    }
  } catch (err) {
    console.warn('[ICON] Erreur extraction physical icon:', err.message);
  }
  return targetPath;
}

function triggerDeliverPendingPurchases(pseudo) {
  if (!pseudo) return;
  const postData = JSON.stringify({ pseudo });
  const candidates = [
    'https://eldersea.tekao.fr/api/shop/deliver-pending',
    'https://eldersea.tekao.fr/shop/deliver-pending'
  ];
  for (const urlStr of candidates) {
    try {
      const parsed = new URL(urlStr);
      const req = https.request({
        hostname: parsed.hostname,
        port: parsed.port || 443,
        path: parsed.pathname,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(postData)
        },
        timeout: 4000
      }, (res) => {
        let body = '';
        res.on('data', d => body += d);
        res.on('end', () => {
          if (res.statusCode === 200) {
            console.log(`[SHOP] Achats en attente livrés avec succès pour ${pseudo}`);
          }
        });
      });
      req.on('error', () => {});
      req.on('timeout', () => { try { req.destroy(); } catch (e) {} });
      req.write(postData);
      req.end();
      break;
    } catch (e) {}
  }
}

function patchMinecraftAssetIcons() {
  try {
    const physicalIcon = getPhysicalIconPath();
    if (!fs.existsSync(physicalIcon)) return;

    const baseBuf = fs.readFileSync(physicalIcon);
    const baseIcon = nativeImage.createFromBuffer(baseBuf);
    if (baseIcon.isEmpty()) return;

    const indexesDir = path.join(GAME_ROOT, 'assets', 'indexes');
    const objectsDir = path.join(GAME_ROOT, 'assets', 'objects');
    if (!fs.existsSync(indexesDir) || !fs.existsSync(objectsDir)) return;

    const indexFiles = fs.readdirSync(indexesDir).filter(f => f.endsWith('.json'));
    for (const file of indexFiles) {
      try {
        const indexPath = path.join(indexesDir, file);
        const indexData = JSON.parse(fs.readFileSync(indexPath, 'utf8'));
        if (!indexData || !indexData.objects) continue;

        for (const [key, val] of Object.entries(indexData.objects)) {
          if (typeof key === 'string' && key.includes('icon_') && key.endsWith('.png') && val && val.hash) {
            const match = key.match(/(\d+)x(\d+)/);
            const size = match ? parseInt(match[1], 10) : 32;
            const targetSize = Math.max(16, Math.min(size, 256));

            const resizedBuf = baseIcon.resize({ width: targetSize, height: targetSize }).toPNG();
            const hashPrefix = val.hash.slice(0, 2);
            const targetDir = path.join(objectsDir, hashPrefix);
            const targetFile = path.join(targetDir, val.hash);

            if (!fs.existsSync(targetDir)) {
              fs.mkdirSync(targetDir, { recursive: true });
            }
            fs.writeFileSync(targetFile, resizedBuf);
          }
        }
        console.log(`[ICON PATCH] Icônes d'assets Minecraft patchées avec succès (${file})`);
      } catch (err) {
        console.warn(`[ICON PATCH] Erreur lors du patch de l'index ${file}:`, err.message);
      }
    }
  } catch (err) {
    console.error('[ICON PATCH ERROR]', err);
  }
}

let isIconWatcherRunning = false;
function applyMinecraftWindowIcon(targetPid = null, shouldMaximize = false) {
  if (process.platform !== 'win32') return;
  if (isIconWatcherRunning) return;
  isIconWatcherRunning = true;

  const physicalIcon = getPhysicalIconPath();
  if (!fs.existsSync(physicalIcon)) {
    isIconWatcherRunning = false;
    return;
  }

  const scriptPath = path.join(GAME_ROOT, 'apply-icon.ps1');
  const escapedIconPath = physicalIcon.replace(/'/g, "''");
  const pidParam = (targetPid && Number.isInteger(targetPid)) ? targetPid : 0;
  const maxParam = shouldMaximize ? '$true' : '$false';

  const psScript = `
param([int]$TargetPid = ${pidParam}, [bool]$ShouldMaximize = ${maxParam})

$csharp = @'
using System;
using System.Text;
using System.Collections.Generic;
using System.Runtime.InteropServices;

public class Win32IconHelper {
    public const uint WM_SETICON = 0x0080;
    public const int ICON_SMALL = 0;
    public const int ICON_BIG = 1;
    public const int GCLP_HICON = -14;
    public const int GCLP_HICONSM = -34;
    public const int GWL_STYLE = -16;
    public const long WS_POPUP = 0x80000000L;
    public const long WS_CAPTION = 0x00C00000L;
    public const long WS_THICKFRAME = 0x00040000L;
    public const long WS_MINIMIZEBOX = 0x00020000L;
    public const long WS_MAXIMIZEBOX = 0x00010000L;
    public const long WS_SYSMENU = 0x00080000L;

    [DllImport("user32.dll", SetLastError = true)]
    public static extern IntPtr SendMessage(IntPtr hWnd, uint Msg, IntPtr wParam, IntPtr lParam);

    [DllImport("user32.dll", SetLastError = true)]
    public static extern IntPtr SendMessageTimeout(IntPtr hWnd, uint Msg, IntPtr wParam, IntPtr lParam, uint fuFlags, uint uTimeout, out IntPtr lpdwResult);

    [DllImport("user32.dll", EntryPoint = "SetClassLongPtr")]
    private static extern IntPtr SetClassLongPtr64(IntPtr hWnd, int nIndex, IntPtr dwNewLong);

    [DllImport("user32.dll", EntryPoint = "SetClassLong")]
    private static extern IntPtr SetClassLong32(IntPtr hWnd, int nIndex, IntPtr dwNewLong);

    public static IntPtr SetClassLongPtr(IntPtr hWnd, int nIndex, IntPtr dwNewLong) {
        if (IntPtr.Size == 8)
            return SetClassLongPtr64(hWnd, nIndex, dwNewLong);
        else
            return SetClassLong32(hWnd, nIndex, dwNewLong);
    }

    [DllImport("user32.dll", SetLastError = true)]
    public static extern int GetWindowLong(IntPtr hWnd, int nIndex);

    [DllImport("user32.dll", EntryPoint = "GetWindowLongPtr")]
    private static extern IntPtr GetWindowLongPtr64(IntPtr hWnd, int nIndex);

    public static IntPtr GetWindowLongPtr(IntPtr hWnd, int nIndex) {
        if (IntPtr.Size == 8) return GetWindowLongPtr64(hWnd, nIndex);
        else return new IntPtr(GetWindowLong(hWnd, nIndex));
    }

    [DllImport("user32.dll", SetLastError = true)]
    public static extern int SetWindowLong(IntPtr hWnd, int nIndex, int dwNewLong);

    [DllImport("user32.dll", EntryPoint = "SetWindowLongPtr")]
    private static extern IntPtr SetWindowLongPtr64(IntPtr hWnd, int nIndex, IntPtr dwNewLong);

    public static IntPtr SetWindowLongPtr(IntPtr hWnd, int nIndex, IntPtr dwNewLong) {
        if (IntPtr.Size == 8) return SetWindowLongPtr64(hWnd, nIndex, dwNewLong);
        else return new IntPtr(SetWindowLong(hWnd, nIndex, dwNewLong.ToInt32()));
    }

    [DllImport("user32.dll", SetLastError = true)]
    public static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int X, int Y, int cx, int cy, uint uFlags);

    [DllImport("user32.dll")]
    public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);

    [DllImport("user32.dll")]
    public static extern bool GetWindowRect(IntPtr hWnd, out RECT lpRect);

    [StructLayout(LayoutKind.Sequential)]
    public struct RECT {
        public int Left;
        public int Top;
        public int Right;
        public int Bottom;
    }

    [DllImport("user32.dll", SetLastError = true, CharSet = CharSet.Auto)]
    public static extern bool SetWindowText(IntPtr hWnd, string lpString);

    [DllImport("user32.dll", SetLastError = true, CharSet = CharSet.Auto)]
    public static extern int GetWindowText(IntPtr hWnd, StringBuilder lpString, int nMaxCount);

    [DllImport("user32.dll", SetLastError = true, CharSet = CharSet.Auto)]
    public static extern int GetClassName(IntPtr hWnd, StringBuilder lpClassName, int nMaxCount);

    [DllImport("user32.dll")]
    public static extern bool IsWindowVisible(IntPtr hWnd);

    [DllImport("user32.dll")]
    public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);

    public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

    [DllImport("user32.dll")]
    public static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);

    public static void MakeWindowModulable(IntPtr hWnd, bool shouldMaximize) {
        try {
            long style = GetWindowLongPtr(hWnd, GWL_STYLE).ToInt64();
            long required = WS_CAPTION | WS_THICKFRAME | WS_MINIMIZEBOX | WS_MAXIMIZEBOX | WS_SYSMENU;
            long newStyle = (style & ~WS_POPUP) | required;
            if (newStyle != style) {
                SetWindowLongPtr(hWnd, GWL_STYLE, new IntPtr(newStyle));
                SetWindowPos(hWnd, IntPtr.Zero, 0, 0, 0, 0, 0x0027); // SWP_FRAMECHANGED | SWP_NOMOVE | SWP_NOSIZE | SWP_NOZORDER
            }
            RECT rect;
            if (GetWindowRect(hWnd, out rect)) {
                if (rect.Top < 0) {
                    SetWindowPos(hWnd, IntPtr.Zero, Math.Max(0, rect.Left), 20, 0, 0, 0x0001 | 0x0004 | 0x0040); // SWP_NOSIZE | SWP_NOZORDER | SWP_SHOWWINDOW
                }
            }
            if (shouldMaximize) {
                ShowWindow(hWnd, 3); // SW_MAXIMIZE
            }
        } catch {}
    }

    public static IntPtr[] FindMatchingWindows(uint[] pids) {
        var list = new List<IntPtr>();
        EnumWindows((hWnd, lParam) => {
            if (!IsWindowVisible(hWnd)) return true;
            uint pid = 0;
            GetWindowThreadProcessId(hWnd, out pid);
            
            bool pidMatch = false;
            if (pids != null && pids.Length > 0) {
                for (int i = 0; i < pids.Length; i++) {
                    if (pids[i] == pid) {
                        pidMatch = true;
                        break;
                    }
                }
            }
            
            StringBuilder sb = new StringBuilder(512);
            GetWindowText(hWnd, sb, 512);
            string title = sb.ToString();

            StringBuilder cb = new StringBuilder(256);
            GetClassName(hWnd, cb, 256);
            string className = cb.ToString();

            if (pidMatch) {
                if (className == "GLFW30" || className.StartsWith("GLFW") || className == "SunAwtFrame" || !string.IsNullOrEmpty(title)) {
                    list.Add(hWnd);
                }
            } else if (className == "GLFW30" || className == "SunAwtFrame") {
                list.Add(hWnd);
            } else if (!string.IsNullOrEmpty(title)) {
                if (title.IndexOf("Minecraft", StringComparison.OrdinalIgnoreCase) >= 0 ||
                    title.IndexOf("ElderSea", StringComparison.OrdinalIgnoreCase) >= 0 ||
                    title.IndexOf("Forge", StringComparison.OrdinalIgnoreCase) >= 0 ||
                    title.IndexOf("FML", StringComparison.OrdinalIgnoreCase) >= 0) {
                    list.Add(hWnd);
                }
            }
            return true;
        }, IntPtr.Zero);
        return list.ToArray();
    }
}
'@

try {
    Add-Type -TypeDefinition $csharp -ErrorAction Stop
} catch {}
Add-Type -AssemblyName System.Drawing

$iconPath = '${escapedIconPath}'
if (-not (Test-Path $iconPath)) { exit }

try {
    $bmp = [System.Drawing.Bitmap]::FromFile($iconPath)
    $bmpSmall = New-Object System.Drawing.Bitmap($bmp, 32, 32)
    $bmpBig = New-Object System.Drawing.Bitmap($bmp, 128, 128)
    $hIconSmall = $bmpSmall.GetHicon()
    $hIconBig = $bmpBig.GetHicon()

    $noProcessCount = 0
    $appliedModulable = @{}

    # Surveille le jeu en continu tant que le processus Java tourne
    while ($true) {
        $procs = Get-Process -Name "javaw","java" -ErrorAction SilentlyContinue
        if (-not $procs) {
            $noProcessCount++
            if ($noProcessCount -gt 25) {
                break
            }
            Start-Sleep -Milliseconds 1000
            continue
        }
        $noProcessCount = 0
        $pids = [uint32[]]@($procs | ForEach-Object { [uint32]$_.Id })

        $windows = [Win32IconHelper]::FindMatchingWindows($pids)
        if ($windows.Length -gt 0) {
            foreach ($hwnd in $windows) {
                $outRes = [IntPtr]::Zero
                [Win32IconHelper]::SendMessageTimeout($hwnd, [Win32IconHelper]::WM_SETICON, [Win32IconHelper]::ICON_SMALL, $hIconSmall, 2, 500, [ref]$outRes)
                [Win32IconHelper]::SendMessageTimeout($hwnd, [Win32IconHelper]::WM_SETICON, [Win32IconHelper]::ICON_BIG, $hIconBig, 2, 500, [ref]$outRes)
                [Win32IconHelper]::SetClassLongPtr($hwnd, [Win32IconHelper]::GCLP_HICON, $hIconBig)
                [Win32IconHelper]::SetClassLongPtr($hwnd, [Win32IconHelper]::GCLP_HICONSM, $hIconSmall)
                [Win32IconHelper]::SetWindowText($hwnd, "ElderSea RPG 1.20.1")

                $hwndKey = $hwnd.ToString()
                if (-not $appliedModulable.ContainsKey($hwndKey)) {
                    [Win32IconHelper]::MakeWindowModulable($hwnd, $ShouldMaximize)
                    $appliedModulable[$hwndKey] = $true
                }
            }
            Start-Sleep -Milliseconds 2500
        } else {
            Start-Sleep -Milliseconds 1000
        }
    }
} catch {
} finally {
    Remove-Item $MyInvocation.MyCommand.Path -ErrorAction SilentlyContinue
}
`;

  try {
    fs.writeFileSync(scriptPath, psScript, 'utf8');
    const cmd = `powershell -NoProfile -ExecutionPolicy Bypass -File "${scriptPath}" -TargetPid ${pidParam} -ShouldMaximize ${maxParam}`;
    exec(cmd, (err) => {
      isIconWatcherRunning = false;
      if (err) console.error('[ICON ERROR] Failed to run icon script:', err.message);
      else console.log('[ICON] Custom icon applied and watcher completed cleanly.');
    });
  } catch (err) {
    isIconWatcherRunning = false;
    console.error('[ICON ERROR] Failed to write icon script:', err);
  }
}

// ── Friends & Chat System ──
const FRIENDS_DB_PATH = path.join(GAME_ROOT, 'friends_database.json');
const CLOUD_FRIENDS_URL = 'https://eldersea.tekao.fr/api/friends';

function getLocalFriendsData() {
  try {
    if (!fs.existsSync(FRIENDS_DB_PATH)) {
      const defaultState = { requests: [], friends: [], messages: [] };
      fs.writeFileSync(FRIENDS_DB_PATH, JSON.stringify(defaultState, null, 2), 'utf8');
      return defaultState;
    }
    const dataText = fs.readFileSync(FRIENDS_DB_PATH, 'utf8');
    const parsed = JSON.parse(dataText);
    if (!Array.isArray(parsed.requests)) parsed.requests = [];
    if (!Array.isArray(parsed.friends)) parsed.friends = [];
    if (!Array.isArray(parsed.messages)) parsed.messages = [];
    return parsed;
  } catch (e) {
    console.error('[FRIENDS DB LOCAL READ ERROR]', e);
    return { requests: [], friends: [], messages: [] };
  }
}

function saveLocalFriendsData(data) {
  try {
    const parentDir = path.dirname(FRIENDS_DB_PATH);
    if (!fs.existsSync(parentDir)) {
      fs.mkdirSync(parentDir, { recursive: true });
    }
    fs.writeFileSync(FRIENDS_DB_PATH, JSON.stringify(data, null, 2), 'utf8');
    return true;
  } catch (e) {
    console.error('[FRIENDS DB LOCAL WRITE ERROR]', e);
    return false;
  }
}

function sanitizeFriendsDb(raw) {
  const result = { requests: [], friends: [], messages: [] };
  const friendPairs = new Set();
  const requestsMap = new Map();
  const messagesMap = new Map();

  (Array.isArray(raw?.friends) ? raw.friends : []).forEach((f) => {
    if (!f || !f.user1 || !f.user2) return;
    const [u1, u2] = [f.user1.trim().toLowerCase(), f.user2.trim().toLowerCase()].sort();
    const key = `${u1}<->${u2}`;
    if (!friendPairs.has(key)) {
      friendPairs.add(key);
      result.friends.push(f);
    }
  });

  (Array.isArray(raw?.requests) ? raw.requests : []).forEach((r) => {
    if (!r || !r.from || !r.to) return;
    const [a, b] = [r.from.trim().toLowerCase(), r.to.trim().toLowerCase()].sort();
    if (friendPairs.has(`${a}<->${b}`)) return;
    const dirKey = `${r.from.trim().toLowerCase()}->${r.to.trim().toLowerCase()}`;
    if (!requestsMap.has(dirKey)) requestsMap.set(dirKey, r);
  });

  (Array.isArray(raw?.messages) ? raw.messages : []).forEach((m) => {
    if (!m || !m.from || !m.to || !m.message) return;
    const key = `${m.from}_${m.to}_${m.timestamp}_${m.message}`;
    if (!messagesMap.has(key)) messagesMap.set(key, m);
  });

  result.requests = Array.from(requestsMap.values());
  result.messages = Array.from(messagesMap.values()).sort((a, b) => a.timestamp - b.timestamp);
  return result;
}

async function fetchCloudFriendsData() {
  const localData = getLocalFriendsData();
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 4500);
    const res = await fetch(`https://eldersea.tekao.fr/api/users/12?t=${Date.now()}`, {
      signal: controller.signal,
      headers: { 'Accept': 'application/json', 'Cache-Control': 'no-cache' }
    });
    clearTimeout(timeoutId);
    if (res.ok) {
      const user = await res.json();
      if (user && user.bio) {
        try {
          const parsed = JSON.parse(user.bio);
          if (parsed && typeof parsed === 'object') {
            const cleanRemote = sanitizeFriendsDb({
              requests: parsed.requests || [],
              friends: parsed.friends || [],
              messages: [...(localData.messages || []), ...(parsed.messages || [])]
            });
            saveLocalFriendsData(cleanRemote);
            return cleanRemote;
          }
        } catch (err) {}
      }
    }
  } catch (e) {}

  return sanitizeFriendsDb(localData);
}

async function pushCloudFriendsData(rawData) {
  const data = sanitizeFriendsDb(rawData);
  saveLocalFriendsData(data);
  let pushed = false;

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);
    const res = await fetch('https://eldersea.tekao.fr/api/users/12', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify({ bio: JSON.stringify(data) }),
      signal: controller.signal
    });
    clearTimeout(timeoutId);
    if (res.ok) {
      pushed = true;
      console.log('[FRIENDS CLOUD PUSH] Données amis synchronisées avec succès.');
    }
  } catch (e) {
    console.warn('[FRIENDS CLOUD PUSH ERROR]', e.message);
  }

  if (mainWindow && !mainWindow.isDestroyed()) {
    try { mainWindow.webContents.send('friends-data-updated', data); } catch {}
  }

  return pushed;
}

ipcMain.handle('friends-get-data', async () => {
  return await fetchCloudFriendsData();
});

ipcMain.handle('friends-action', async (event, { action, fromUser, toUser }) => {
  const db = await fetchCloudFriendsData();
  const fromL = (fromUser || '').toLowerCase().trim();
  const toL = (toUser || '').toLowerCase().trim();

  if (action === 'send-request') {
    const isFriend = db.friends.some(f =>
      (f.user1.toLowerCase() === fromL && f.user2.toLowerCase() === toL) ||
      (f.user1.toLowerCase() === toL && f.user2.toLowerCase() === fromL)
    );
    if (isFriend) return sanitizeFriendsDb(db);

    const hasReverse = db.requests.some(r =>
      r.from.toLowerCase() === toL && r.to.toLowerCase() === fromL
    );

    if (hasReverse) {
      db.requests = db.requests.filter(r => {
        const rf = r.from.toLowerCase();
        const rt = r.to.toLowerCase();
        return !((rf === fromL && rt === toL) || (rf === toL && rt === fromL));
      });
      db.friends.push({
        user1: fromUser,
        user2: toUser,
        timestamp: Date.now()
      });
    } else {
      const exists = db.requests.some(r =>
        r.from.toLowerCase() === fromL && r.to.toLowerCase() === toL
      );
      if (!exists) {
        db.requests.push({
          from: fromUser,
          to: toUser,
          timestamp: Date.now()
        });
      }
    }
  }

  if (action === 'accept-request') {
    const matchedReq = db.requests.find(r => {
      const rf = r.from.toLowerCase();
      const rt = r.to.toLowerCase();
      return (rf === fromL && rt === toL) || (rf === toL && rt === fromL);
    });
    db.requests = db.requests.filter(r => {
      const rf = r.from.toLowerCase();
      const rt = r.to.toLowerCase();
      return !((rf === fromL && rt === toL) || (rf === toL && rt === fromL));
    });
    const exists = db.friends.some(f =>
      (f.user1.toLowerCase() === fromL && f.user2.toLowerCase() === toL) ||
      (f.user1.toLowerCase() === toL && f.user2.toLowerCase() === fromL)
    );
    if (!exists && (matchedReq || (fromUser && toUser))) {
      db.friends.push({
        user1: matchedReq ? matchedReq.to : fromUser,
        user2: matchedReq ? matchedReq.from : toUser,
        timestamp: Date.now()
      });
    }
  }

  if (action === 'decline-request' || action === 'cancel-request') {
    db.requests = db.requests.filter(r => {
      const rf = r.from.toLowerCase();
      const rt = r.to.toLowerCase();
      return !((rf === fromL && rt === toL) || (rf === toL && rt === fromL));
    });
  }

  if (action === 'delete-friend') {
    db.friends = db.friends.filter(f => {
      const u1L = f.user1.toLowerCase();
      const u2L = f.user2.toLowerCase();
      return !((u1L === fromL && u2L === toL) || (u1L === toL && u2L === fromL));
    });
  }

  const sanitized = sanitizeFriendsDb(db);
  await pushCloudFriendsData(sanitized);
  return sanitized;
});

ipcMain.handle('friends-send-message', async (event, { fromUser, toUser, text }) => {
  const db = await fetchCloudFriendsData();
  db.messages.push({
    from: fromUser,
    to: toUser,
    message: text,
    timestamp: Date.now()
  });

  if (db.messages.length > 1000) {
    db.messages = db.messages.slice(db.messages.length - 1000);
  }

  const sanitized = sanitizeFriendsDb(db);
  await pushCloudFriendsData(sanitized);
  return sanitized;
});

// ── Live GIF Search via Tenor ──
ipcMain.handle('search-gifs', async (event, query) => {
  if (!query || typeof query !== 'string') return [];
  const cleanQ = query.trim().replace(/[^a-zA-Z0-9_\-\s]/g, '').slice(0, 50);
  if (!cleanQ) return [];

  const blocked = ['nsfw', 'porn', 'xxx', 'hentai', 'nude', 'sexy', 'boobs', 'penis', 'erotic', 'r18', 'gore', 'blood', 'lewd', 'rule34', 'ecchi', 'sex'];
  const lowerQ = cleanQ.toLowerCase();
  if (blocked.some(b => lowerQ.includes(b))) return [];

  try {
    const formattedTerm = encodeURIComponent(cleanQ.toLowerCase().replace(/\s+/g, '-')) + '-gifs';
    const url = `https://tenor.com/search/${formattedTerm}`;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 4000);
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept-Language': 'fr-FR,fr;q=0.9,en-US;q=0.8,en;q=0.7'
      },
      signal: controller.signal
    });
    clearTimeout(timeoutId);
    if (!res.ok) return [];
    const html = await res.text();
    const matches = html.match(/https:\/\/media\.tenor\.com\/[a-zA-Z0-9_\-\/]+\.gif/g) || [];
    const unique = Array.from(new Set(matches)).slice(0, 40);
    return unique.map(u => ({
      url: u,
      category: 'Populaire',
      tags: [cleanQ.toLowerCase()]
    }));
  } catch (err) {
    return [];
  }
});
