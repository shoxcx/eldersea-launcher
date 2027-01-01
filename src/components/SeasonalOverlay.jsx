import { useEffect, useRef, useState } from 'react';
import { useSettingsStore } from '../store/useStore';
import { getActiveSeasonalEvent } from '../utils/seasonalEvents';

const CORNER_EGGS = [
  { id: 1, side: 'left', offset: '20px', tilt: -11, primary: '#f9a8d4', accent: '#fdf2f8' },
  { id: 2, side: 'left', offset: '58px', tilt: 9, primary: '#93c5fd', accent: '#eff6ff' },
  { id: 3, side: 'right', offset: '58px', tilt: -8, primary: '#fde68a', accent: '#fefce8' },
  { id: 4, side: 'right', offset: '20px', tilt: 12, primary: '#86efac', accent: '#f0fdf4' }
];

// Vitesses douces et naturelles pour les 4 lapins de Pâques
const BUNNY_ROSTER = [
  {
    id: 'flocon',
    fur: '#f7f8fa',
    furShadow: '#dfe3ea',
    innerEar: '#f9a8d4',
    nose: '#f472b6',
    scale: 1,
    speed: 0.4,
    hopHeight: 13,
    hopRate: 0.072,
    startX: 165,
    startDir: 1,
    bandana: null,
    lopEar: false,
    quips: ['Boing !', 'Coucou !', 'Joyeuses Pâques !']
  },
  {
    id: 'mousse',
    fur: '#dba26f',
    furShadow: '#ba7e4b',
    innerEar: '#f5ccb0',
    nose: '#9f1239',
    scale: 0.94,
    speed: 0.32,
    hopHeight: 15,
    hopRate: 0.062,
    startX: 460,
    startDir: -1,
    bandana: '#ef4444',
    lopEar: true,
    quips: ['À l’abordage !', 'Un œuf par ici !', 'Yarr boing !']
  },
  {
    id: 'noisette',
    fur: '#cbd5e1',
    furShadow: '#94a3b8',
    innerEar: '#fbcfe8',
    nose: '#ec4899',
    scale: 0.76,
    speed: 0.56,
    hopHeight: 10,
    hopRate: 0.095,
    startX: 760,
    startDir: 1,
    bandana: null,
    lopEar: false,
    quips: ['Zouu !', '*hop hop*', 'Trop bien !']
  },
  {
    id: 'cacao',
    fur: '#8b5e3c',
    furShadow: '#684428',
    innerEar: '#e7c6a5',
    nose: '#fda4af',
    scale: 1.05,
    speed: 0.28,
    hopHeight: 11,
    hopRate: 0.056,
    startX: 310,
    startDir: 1,
    bandana: '#38bdf8',
    lopEar: true,
    quips: ['*grignote*', 'Chocolat !', 'Hmm ?']
  }
];

function getCelebrationYear(now = new Date()) {
  return now.getMonth() === 11 ? now.getFullYear() + 1 : now.getFullYear();
}

function seededVal(seed) {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

// Organic irregular cobweb geometry anchored cleanly to BOTH walls (y=66 header edge & side=0/width edge)
function buildOrganicWeb(seed) {
  const rayAngles = [
    0.0,
    0.16 + seededVal(seed + 1) * 0.1,
    0.42 + seededVal(seed + 2) * 0.14,
    0.72 + seededVal(seed + 3) * 0.14,
    1.04 + seededVal(seed + 4) * 0.15,
    1.32 + seededVal(seed + 5) * 0.1,
    Math.PI / 2
  ];

  const rays = rayAngles.map((ang, i) => ({
    angle: ang,
    len:
      i === 0
        ? 165 + seededVal(seed + i * 3 + 10) * 48
        : i === rayAngles.length - 1
          ? 145 + seededVal(seed + i * 3 + 11) * 45
          : 122 + seededVal(seed + i * 3 + 12) * 68,
    curve: (seededVal(seed + i * 5 + 20) - 0.5) * 18
  }));

  const rings = [24, 48, 76, 108, 142].map((baseR, ri) => ({
    segments: rayAngles.slice(0, -1).map((_, si) => {
      const k = seed + ri * 17 + si * 7;
      return {
        rStart: Math.min(rays[si].len - 6, baseR * (0.86 + seededVal(k + 1) * 0.28)),
        rEnd: Math.min(rays[si + 1].len - 6, baseR * (0.86 + seededVal(k + 2) * 0.28)),
        sag: 0.72 + seededVal(k + 3) * 0.18,
        skip: ri === 4 && seededVal(k + 4) > 0.68
      };
    })
  }));

  const wisps = Array.from({ length: 4 }, (_, wi) => {
    const k = seed + wi * 23 + 90;
    return {
      xOff: 18 + seededVal(k + 1) * 115,
      yLen: 14 + seededVal(k + 2) * 26,
      drift: (seededVal(k + 3) - 0.5) * 10
    };
  });

  return { rays, rings, wisps };
}

const LEFT_WEB = buildOrganicWeb(11);
const RIGHT_WEB = buildOrganicWeb(73);

function playSeaChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [523.25, 659.25, 783.99, 880.0, 1046.5];
    const now = ctx.currentTime;
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.09);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.09);
      gain.gain.exponentialRampToValueAtTime(0.055, now + idx * 0.09 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.09 + 0.42);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.09);
      osc.stop(now + idx * 0.09 + 0.45);
    });
    setTimeout(() => ctx.close().catch(() => {}), 1400);
  } catch {
    // Ignore audio context restriction errors
  }
}

function sampleFireworkTextPoints(text, centerX, centerY, maxWidth, baseFont = 44) {
  const off = document.createElement('canvas');
  const cw = Math.max(320, Math.min(720, Math.floor(maxWidth)));
  const ch = 104;
  off.width = cw;
  off.height = ch;
  const octx = off.getContext('2d');
  if (!octx) return [];

  let fontSize = baseFont;
  octx.font = `700 ${fontSize}px "Space Grotesk", "Inter", "Segoe UI", sans-serif`;
  const measured = octx.measureText(text).width;
  if (measured > cw * 0.9) {
    fontSize = Math.max(22, Math.floor((fontSize * (cw * 0.9)) / measured));
    octx.font = `700 ${fontSize}px "Space Grotesk", "Inter", "Segoe UI", sans-serif`;
  }

  octx.fillStyle = '#ffffff';
  octx.textAlign = 'center';
  octx.textBaseline = 'middle';
  octx.fillText(text, cw / 2, ch / 2);

  const img = octx.getImageData(0, 0, cw, ch).data;
  const palette = ['#fde68a', '#ffffff', '#fbbf24', '#fef08a', '#fed7aa'];
  const raw = [];
  const step = 3;

  for (let y = 0; y < ch; y += step) {
    for (let x = 0; x < cw; x += step) {
      const alpha = img[(y * cw + x) * 4 + 3];
      if (alpha > 110) {
        raw.push({
          tx: centerX + (x - cw / 2) + (Math.random() - 0.5) * 1.1,
          ty: centerY + (y - ch / 2) + (Math.random() - 0.5) * 1.1,
          color: palette[Math.floor(Math.random() * palette.length)]
        });
      }
    }
  }

  if (raw.length <= 680) return raw;
  const stride = Math.ceil(raw.length / 680);
  return raw.filter((_, idx) => idx % stride === 0);
}

function drawCrystalFlake(ctx, r) {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const angle = (i * Math.PI) / 3;
    const x1 = Math.cos(angle) * r;
    const y1 = Math.sin(angle) * r;
    ctx.moveTo(0, 0);
    ctx.lineTo(x1, y1);
    const bx = Math.cos(angle) * (r * 0.58);
    const by = Math.sin(angle) * (r * 0.58);
    const bLen = r * 0.34;
    ctx.moveTo(bx, by);
    ctx.lineTo(bx + Math.cos(angle + 0.55) * bLen, by + Math.sin(angle + 0.55) * bLen);
    ctx.moveTo(bx, by);
    ctx.lineTo(bx + Math.cos(angle - 0.55) * bLen, by + Math.sin(angle - 0.55) * bLen);
  }
  ctx.stroke();
}

function drawHeart(ctx, r) {
  ctx.beginPath();
  const s = r * 0.85;
  ctx.moveTo(0, s * 0.35);
  ctx.bezierCurveTo(s * 0.5, -s * 0.45, s * 1.3, s * 0.2, 0, s * 1.15);
  ctx.bezierCurveTo(-s * 1.3, s * 0.2, -s * 0.5, -s * 0.45, 0, s * 0.35);
  ctx.fill();
}

function drawPetal(ctx, r, tilt) {
  ctx.beginPath();
  ctx.scale(1, Math.max(0.32, Math.abs(Math.cos(tilt))));
  ctx.moveTo(0, -r);
  ctx.quadraticCurveTo(r * 0.9, -r * 0.2, 0, r);
  ctx.quadraticCurveTo(-r * 0.9, -r * 0.2, 0, -r);
  ctx.fill();
}

function drawLeaf(ctx, r, tilt, maple = false) {
  ctx.beginPath();
  ctx.scale(1, Math.max(0.32, Math.abs(Math.cos(tilt))));
  if (maple) {
    ctx.moveTo(0, -r * 1.15);
    ctx.lineTo(r * 0.32, -r * 0.45);
    ctx.lineTo(r * 0.98, -r * 0.35);
    ctx.lineTo(r * 0.52, r * 0.12);
    ctx.lineTo(r * 0.72, r * 0.78);
    ctx.lineTo(0, r * 0.46);
    ctx.lineTo(-r * 0.72, r * 0.78);
    ctx.lineTo(-r * 0.52, r * 0.12);
    ctx.lineTo(-r * 0.98, -r * 0.35);
    ctx.lineTo(-r * 0.32, -r * 0.45);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.moveTo(0, -r * 1.15);
    ctx.quadraticCurveTo(r * 0.95, -r * 0.1, 0, r * 1.15);
    ctx.quadraticCurveTo(-r * 0.95, -r * 0.1, 0, -r * 1.15);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.85);
    ctx.lineTo(0, r * 0.85);
    ctx.stroke();
  }
}

function drawNote(ctx, r, doubleNote = false) {
  if (doubleNote) {
    ctx.beginPath();
    ctx.ellipse(-r * 0.45, r * 0.48, r * 0.3, r * 0.22, -0.3, 0, Math.PI * 2);
    ctx.ellipse(r * 0.32, r * 0.36, r * 0.3, r * 0.22, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-r * 0.18, r * 0.4);
    ctx.lineTo(-r * 0.18, -r * 0.7);
    ctx.lineTo(r * 0.58, -r * 0.84);
    ctx.lineTo(r * 0.58, r * 0.28);
    ctx.stroke();
    return;
  }
  ctx.beginPath();
  ctx.ellipse(-r * 0.25, r * 0.45, r * 0.38, r * 0.28, -0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(r * 0.08, r * 0.35);
  ctx.lineTo(r * 0.08, -r * 0.85);
  ctx.quadraticCurveTo(r * 0.65, -r * 0.55, r * 0.55, -r * 0.15);
  ctx.stroke();
}

function drawStarSpark(ctx, r) {
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.quadraticCurveTo(0, 0, r, 0);
  ctx.quadraticCurveTo(0, 0, 0, r);
  ctx.quadraticCurveTo(0, 0, -r, 0);
  ctx.quadraticCurveTo(0, 0, 0, -r);
  ctx.fill();
}

function drawBat(ctx, r, flapPhase) {
  const wingY = Math.sin(flapPhase) * (r * 0.45);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(-r * 0.6, -r * 0.55 + wingY, -r * 1.35, wingY * 0.8);
  ctx.quadraticCurveTo(-r * 0.75, r * 0.32, -r * 0.22, r * 0.2);
  ctx.lineTo(0, r * 0.38);
  ctx.lineTo(r * 0.22, r * 0.2);
  ctx.quadraticCurveTo(r * 0.75, r * 0.32, r * 1.35, wingY * 0.8);
  ctx.quadraticCurveTo(r * 0.6, -r * 0.55 + wingY, 0, 0);
  ctx.fill();
}

function drawButterfly(ctx, r, flapPhase) {
  const wingScale = 0.35 + 0.65 * Math.abs(Math.sin(flapPhase));
  ctx.beginPath();
  ctx.ellipse(-r * 0.55 * wingScale, -r * 0.25, r * 0.65 * wingScale, r * 0.42, -0.35, 0, Math.PI * 2);
  ctx.ellipse(-r * 0.42 * wingScale, r * 0.32, r * 0.45 * wingScale, r * 0.3, 0.3, 0, Math.PI * 2);
  ctx.ellipse(r * 0.55 * wingScale, -r * 0.25, r * 0.65 * wingScale, r * 0.42, 0.35, 0, Math.PI * 2);
  ctx.ellipse(r * 0.42 * wingScale, r * 0.32, r * 0.45 * wingScale, r * 0.3, -0.3, 0, Math.PI * 2);
  ctx.fill();
}

function drawSleigh(ctx) {
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
  ctx.fillStyle = 'rgba(254, 240, 138, 0.92)';
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';
  // Runner + sleigh body
  ctx.beginPath();
  ctx.moveTo(-26, 8);
  ctx.lineTo(6, 8);
  ctx.quadraticCurveTo(13, 8, 15, 3);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-24, 6);
  ctx.lineTo(-22, -4);
  ctx.quadraticCurveTo(-10, -2, -2, -6);
  ctx.lineTo(8, 2);
  ctx.lineTo(6, 6);
  ctx.closePath();
  ctx.fill();
  // Reins + leaping reindeer silhouette
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.52)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(6, -1);
  ctx.lineTo(25, -4);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.beginPath();
  ctx.ellipse(27, -2, 6, 3.2, -0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(34, -6, 2.3, 0, Math.PI * 2);
  ctx.fill();
  // Tiny glowing nose
  ctx.fillStyle = '#f87171';
  ctx.beginPath();
  ctx.arc(36.5, -5.8, 1.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawOrganicCornerWeb(ctx, web, corner, width, height, swayOffset, pointer) {
  const originX = corner === 'left' ? 0 : width;
  const originY = 66;
  const dir = corner === 'left' ? 1 : -1;

  const distToCorner = Math.hypot(pointer.x - originX, pointer.y - originY);
  const pointerTremor = distToCorner < 190 ? ((190 - distToCorner) / 190) * Math.sin(swayOffset * 6) * 3.5 : 0;

  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 1;
  ctx.lineCap = 'round';

  for (let i = 0; i < web.rays.length; i++) {
    const ray = web.rays[i];
    const ex = originX + dir * Math.cos(ray.angle) * ray.len;
    const ey = originY + Math.sin(ray.angle) * ray.len;
    const midX = originX + dir * Math.cos(ray.angle) * (ray.len * 0.5);
    const midY = originY + Math.sin(ray.angle) * (ray.len * 0.5) + ray.curve + pointerTremor;

    ctx.beginPath();
    ctx.moveTo(originX, originY);
    if (i === 0) {
      ctx.lineTo(ex, originY);
    } else if (i === web.rays.length - 1) {
      ctx.lineTo(originX, Math.min(height, ey));
    } else {
      ctx.quadraticCurveTo(midX, midY, ex, ey);
    }
    ctx.stroke();
  }

  for (let ri = 0; ri < web.rings.length; ri++) {
    const ring = web.rings[ri];
    ctx.strokeStyle = `rgba(255, 255, 255, ${0.15 - ri * 0.014})`;
    for (let si = 0; si < ring.segments.length; si++) {
      const seg = ring.segments[si];
      if (seg.skip) continue;
      const a1 = web.rays[si].angle;
      const a2 = web.rays[si + 1].angle;
      const breath = Math.sin(swayOffset + ri * 0.6 + si * 0.4) * 1.4 + pointerTremor;
      const x1 = originX + dir * Math.cos(a1) * seg.rStart;
      const y1 = originY + Math.sin(a1) * seg.rStart;
      const x2 = originX + dir * Math.cos(a2) * seg.rEnd;
      const y2 = originY + Math.sin(a2) * seg.rEnd;
      const midA = (a1 + a2) * 0.5;
      const sagR = ((seg.rStart + seg.rEnd) * 0.5) * seg.sag;
      const cx = originX + dir * Math.cos(midA) * sagR + breath * 0.4;
      const cy = originY + Math.sin(midA) * sagR + Math.abs(breath) * 0.45;

      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.quadraticCurveTo(cx, cy, x2, y2);
      ctx.stroke();
    }
  }

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.11)';
  for (const w of web.wisps) {
    const wx = originX + dir * w.xOff;
    const wy = originY + 2;
    ctx.beginPath();
    ctx.moveTo(wx, wy);
    ctx.quadraticCurveTo(
      wx + dir * (w.drift + Math.sin(swayOffset * 1.4 + w.xOff) * 4),
      wy + w.yLen * 0.5,
      wx + dir * (w.drift * 1.3 + pointerTremor),
      wy + w.yLen
    );
    ctx.stroke();
  }

  ctx.restore();
}

// Positions et camouflages adaptés à chaque thème (pas tous au même coin !)
const EASTER_EGG_META = {
  christmas: {
    pos: { top: '74px', left: '14px' },
    vAlign: 'top',
    hAlign: 'left',
    quip: 'Ho ho ho ! Traîneau en vue !',
    aria: 'Bonhomme de givre caché'
  },
  halloween: {
    pos: { top: '124px', right: '22px' },
    vAlign: 'top',
    hAlign: 'right',
    quip: 'L’équipage fantôme se réveille !',
    aria: 'Yeux fantômes cachés dans la toile'
  },
  newyear: {
    pos: { top: '86px', right: '116px' },
    vAlign: 'top',
    hAlign: 'right',
    quip: 'Minuit ! Grand final !',
    aria: 'Étoile de minuit cachée'
  },
  valentine: {
    pos: { bottom: '82px', left: '14px' },
    vAlign: 'bottom',
    hAlign: 'left',
    quip: 'Coup de foudre en haute mer !',
    aria: 'Flèche de Cupidon cachée'
  },
  carnival: {
    pos: { top: '52%', right: '10px' },
    vAlign: 'bottom',
    hAlign: 'right',
    quip: 'Place au bal masqué !',
    aria: 'Masque de carnaval caché'
  },
  easter: {
    pos: { bottom: '48px', right: '40px' },
    vAlign: 'bottom',
    hAlign: 'right',
    quip: 'Carotte d’or ! Fête des lapins !',
    aria: 'Carotte d’or cachée'
  },
  spring: {
    pos: { top: '164px', left: '12px' },
    vAlign: 'top',
    hAlign: 'left',
    quip: 'Brise de cerisiers d’ElderSea...',
    aria: 'Papillon caché'
  },
  music: {
    pos: { bottom: '124px', right: '12px' },
    vAlign: 'bottom',
    hAlign: 'right',
    quip: 'Mélodie des sept mers ♪',
    aria: 'Vinyle caché'
  },
  bastille: {
    pos: { top: '92px', left: '138px' },
    vAlign: 'top',
    hAlign: 'left',
    quip: 'Vive le 14 Juillet !',
    aria: 'Étincelle tricolore cachée'
  },
  summer: {
    pos: { bottom: '18px', left: '18px' },
    vAlign: 'bottom',
    hAlign: 'left',
    quip: 'Étoile filante sur l’océan...',
    aria: 'Bouteille à la mer cachée'
  },
  autumn: {
    pos: { top: '62%', left: '12px' },
    vAlign: 'bottom',
    hAlign: 'left',
    quip: 'Vent d’automne sur le pont !',
    aria: 'Gland doré caché'
  }
};

const renderEasterEggIcon = (key) => {
  switch (key) {
    case 'christmas':
      return (
        <svg width="20" height="22" viewBox="0 0 28 30" fill="none">
          <circle cx="14" cy="21" r="6.5" fill="#e2e8f0" />
          <circle cx="14" cy="11.5" r="4.4" fill="#ffffff" />
          <rect x="9.5" y="5.5" width="9" height="1.6" rx="0.8" fill="#cbd5e1" />
          <rect x="11" y="2.2" width="6" height="3.8" rx="0.8" fill="#cbd5e1" />
          <circle cx="12.5" cy="11" r="0.8" fill="#0f172a" />
          <circle cx="15.5" cy="11" r="0.8" fill="#0f172a" />
          <path d="M14 12.2 L18 13 L14 13.8 Z" fill="#fb923c" />
        </svg>
      );
    case 'halloween':
      return (
        <svg width="22" height="18" viewBox="0 0 28 22" fill="none">
          <path d="M5 11 Q8.5 7 12 11 Q8.5 14 5 11 Z" fill="#fdba74" />
          <path d="M16 11 Q19.5 7 23 11 Q19.5 14 16 11 Z" fill="#fdba74" />
          <circle cx="8.5" cy="10.8" r="1.1" fill="#090a0d" />
          <circle cx="19.5" cy="10.8" r="1.1" fill="#090a0d" />
        </svg>
      );
    case 'newyear':
      return (
        <svg width="20" height="20" viewBox="0 0 30 30" fill="none">
          <path d="M15 3 L17 12 L26 14 L17 16 L15 25 L13 16 L4 14 L13 12 Z" fill="#fde68a" />
          <circle cx="24" cy="6" r="1.2" fill="#ffffff" />
        </svg>
      );
    case 'valentine':
      return (
        <svg width="20" height="20" viewBox="0 0 28 28" fill="none">
          <path d="M6 22 L22 6" stroke="#fde68a" strokeWidth="1.5" strokeLinecap="round" />
          <path d="M17.5 6 L22 6 L22 10.5" stroke="#fde68a" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M14 11.5 C16.2 8.5 20.5 11.5 14 18 C7.5 11.5 11.8 8.5 14 11.5 Z" fill="#f472b6" />
        </svg>
      );
    case 'carnival':
      return (
        <svg width="24" height="17" viewBox="0 0 32 22" fill="none">
          <path d="M3 10 C4 4 12 4 16 8 C20 4 28 4 29 10 C29 16 22 18 16 14 C10 18 3 16 3 10 Z" fill="#f472b6" stroke="#fde68a" strokeWidth="1.3" />
          <ellipse cx="10.5" cy="10.5" rx="3" ry="1.8" fill="#090a0d" />
          <ellipse cx="21.5" cy="10.5" rx="3" ry="1.8" fill="#090a0d" />
        </svg>
      );
    case 'easter':
      return (
        <svg width="18" height="20" viewBox="0 0 26 28" fill="none">
          <path d="M13 7 C11 3 8 3 11 7 M13 7 C13 2 16 2 14.5 7 M14 7 C17 3.5 19 5.5 15.5 8" stroke="#86efac" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M9.5 8.5 C9.5 7.2 16.5 7.2 16.5 8.5 L13.6 24.5 C13.3 25.6 12.7 25.6 12.4 24.5 Z" fill="#fbbf24" stroke="#fef08a" strokeWidth="1" />
        </svg>
      );
    case 'spring':
      return (
        <svg width="20" height="18" viewBox="0 0 28 24" fill="none">
          <ellipse cx="9.5" cy="9.5" rx="6" ry="4.5" transform="rotate(-24 9.5 9.5)" fill="#fbcfe8" />
          <ellipse cx="18.5" cy="9.5" rx="6" ry="4.5" transform="rotate(24 18.5 9.5)" fill="#fbcfe8" />
          <ellipse cx="10.5" cy="15.5" rx="4.2" ry="3.2" transform="rotate(20 10.5 15.5)" fill="#f9a8d4" />
          <ellipse cx="17.5" cy="15.5" rx="4.2" ry="3.2" transform="rotate(-20 17.5 15.5)" fill="#f9a8d4" />
          <rect x="13.2" y="6.5" width="1.6" height="11" rx="0.8" fill="#ffffff" />
        </svg>
      );
    case 'music':
      return (
        <svg width="20" height="20" viewBox="0 0 28 28" fill="none">
          <circle cx="14" cy="14" r="10.5" fill="#181b22" stroke="#a5f3fc" strokeWidth="1.4" />
          <circle cx="14" cy="14" r="6.8" stroke="rgba(255,255,255,0.28)" strokeWidth="0.9" strokeDasharray="6 4" />
          <circle cx="14" cy="14" r="3" fill="#c4b5fd" />
          <circle cx="14" cy="14" r="1" fill="#090a0d" />
        </svg>
      );
    case 'bastille':
      return (
        <svg width="20" height="20" viewBox="0 0 28 28" fill="none">
          <path d="M14 3 L16.2 10.5 L24 12 L16.2 14 L14 22 L11.8 14 L4 12 L11.8 10.5 Z" fill="#ffffff" />
          <circle cx="7" cy="6" r="2" fill="#60a5fa" />
          <circle cx="21" cy="19" r="2" fill="#f87171" />
        </svg>
      );
    case 'summer':
      return (
        <svg width="20" height="20" viewBox="0 0 28 28" fill="none">
          <rect x="12" y="4" width="4" height="3.2" rx="0.8" fill="#d97706" />
          <path d="M11 7.2 H17 L19 12.5 V21 C19 22.8 17.6 24 16 24 H12 C10.4 24 9 22.8 9 21 V12.5 Z" fill="rgba(147, 197, 253, 0.28)" stroke="#fde68a" strokeWidth="1.3" />
          <rect x="12.2" y="13.5" width="3.6" height="6.8" rx="0.6" transform="rotate(-12 14 17)" fill="#fef08a" />
        </svg>
      );
    case 'autumn':
    default:
      return (
        <svg width="19" height="21" viewBox="0 0 26 28" fill="none">
          <path d="M13 3 V6.5" stroke="#fbbf24" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M6.5 11.5 C6.5 7.5 19.5 7.5 19.5 11.5 Z" fill="#b45309" stroke="#fbbf24" strokeWidth="1" />
          <path d="M8 12 H18 V16.5 C18 20.5 15.5 23 13 24 C10.5 23 8 20.5 8 16.5 Z" fill="#fb923c" />
        </svg>
      );
  }
};

const SeasonalOverlay = () => {
  const { seasonalMode } = useSettingsStore();
  const [autoEvent, setAutoEvent] = useState(() => getActiveSeasonalEvent(new Date()));
  const [celebrationYear, setCelebrationYear] = useState(() => getCelebrationYear(new Date()));
  const canvasRef = useRef(null);

  const [spiderState, setSpiderState] = useState({
    leftZipped: false,
    rightZipped: false,
    leftDrop: 52,
    rightDrop: 68
  });
  const [poppedEggs, setPoppedEggs] = useState({});
  const [boingingBunnies, setBoingingBunnies] = useState({});
  const [bunnyQuips, setBunnyQuips] = useState({});
  const [eggQuip, setEggQuip] = useState('');
  const [eggBoing, setEggBoing] = useState(false);

  const bunnyTracksRef = useRef({});
  const bunnyBtnsRef = useRef({});
  const spiderClicksRef = useRef(0);
  const bunnyPhysicsRef = useRef(
    BUNNY_ROSTER.map((b, idx) => ({
      id: b.id,
      x: b.startX,
      targetX: b.startX + b.startDir * (140 + idx * 55),
      dir: b.startDir,
      hopPhase: idx * 1.4,
      boost: 0,
      pauseFrames: idx * 18,
      sniffPhase: idx * 1.1,
      hopCount: 0,
      speed: b.speed,
      hopHeight: b.hopHeight,
      hopRate: b.hopRate,
      scale: b.scale
    }))
  );
  const timersRef = useRef({ left: null, right: null, eggQuip: null, quips: {} });

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      if (timers.left) clearTimeout(timers.left);
      if (timers.right) clearTimeout(timers.right);
      if (timers.eggQuip) clearTimeout(timers.eggQuip);
      Object.values(timers.quips).forEach((id) => clearTimeout(id));
    };
  }, []);

  useEffect(() => {
    const syncDate = () => {
      const now = new Date();
      setAutoEvent(getActiveSeasonalEvent(now));
      setCelebrationYear(getCelebrationYear(now));
    };
    const timer = setInterval(syncDate, 60000);
    window.addEventListener('focus', syncDate);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', syncDate);
    };
  }, []);

  const activeKey = seasonalMode && seasonalMode !== 'auto' ? seasonalMode : autoEvent.key;

  useEffect(() => {
    if (!activeKey || activeKey === 'off' || activeKey === 'none') return undefined;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined;

    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const pointer = { x: -9999, y: -9999, vx: 0, vy: 0, lastX: -9999, lastY: -9999 };
    const ambient = [];
    const bursts = [];
    const ripples = [];
    const specialFlyers = [];
    const textSparks = [];
    const rockets = [];

    let textSpotIndex = 0;
    const NEW_YEAR_PALETTES = [
      ['#fde68a', '#ffffff', '#fbbf24'],
      ['#93c5fd', '#e0f2fe', '#ffffff'],
      ['#fda4af', '#fde68a', '#ffffff'],
      ['#c4b5fd', '#e0e7ff', '#fde68a'],
      ['#6ee7b7', '#fde68a', '#ffffff']
    ];

    const NEW_YEAR_TEXT_SPOTS = [
      { xRatio: 0.5, yRatio: 0.19, maxW: 650, font: 44 },
      { xRatio: 0.34, yRatio: 0.18, maxW: 440, font: 32 },
      { xRatio: 0.66, yRatio: 0.2, maxW: 460, font: 34 },
      { xRatio: 0.5, yRatio: 0.21, maxW: 680, font: 48 }
    ];

    const getNewYearPoints = (yearVal, spotIdx = 0) => {
      const spot = NEW_YEAR_TEXT_SPOTS[spotIdx % NEW_YEAR_TEXT_SPOTS.length];
      const label = `Bonne année ${yearVal}`;
      const cx = Math.max(200, Math.min(width - 200, width * spot.xRatio));
      const cy = Math.max(120, Math.min(180, height * spot.yRatio));
      const pts = sampleFireworkTextPoints(
        label,
        cx,
        cy,
        Math.min(width * 0.66, spot.maxW),
        spot.font
      );
      return { pts, cx, cy, font: spot.font };
    };

    const spawnFireworkShell = (fx, fy, tier = 'medium', customPalette = null) => {
      const palette =
        customPalette || NEW_YEAR_PALETTES[Math.floor(Math.random() * NEW_YEAR_PALETTES.length)];
      const styles = ['peony', 'willow', 'doubleRing', 'crackle'];
      const shellStyle = styles[Math.floor(Math.random() * styles.length)];
      const profiles = {
        small: { count: 16, minSpd: 1.3, maxSpd: 2.5, minR: 1.4, maxR: 2.2, rippleR: 46, decay: 0.017, inner: 0 },
        medium: { count: 28, minSpd: 2.0, maxSpd: 3.9, minR: 1.8, maxR: 2.8, rippleR: 78, decay: 0.013, inner: 0 },
        large: { count: 44, minSpd: 2.6, maxSpd: 5.4, minR: 2.1, maxR: 3.4, rippleR: 115, decay: 0.01, inner: 14 },
        grand: { count: 58, minSpd: 3.1, maxSpd: 6.4, minR: 2.3, maxR: 3.8, rippleR: 146, decay: 0.009, inner: 20 }
      };
      const cfg = profiles[tier] || profiles.medium;
      const isWillow = shellStyle === 'willow';
      const isCrackle = shellStyle === 'crackle';

      ripples.push({
        x: fx,
        y: fy,
        r: 5,
        maxR: cfg.rippleR,
        alpha: tier === 'grand' ? 0.56 : 0.42,
        color: palette[0]
      });

      for (let i = 0; i < cfg.count; i++) {
        if (bursts.length > 440) bursts.shift();
        const angle = (Math.PI * 2 * i) / cfg.count + (Math.random() - 0.5) * 0.36;
        const speed = (cfg.minSpd + Math.random() * (cfg.maxSpd - cfg.minSpd)) * (isWillow ? 0.88 : 1);
        bursts.push({
          x: fx,
          y: fy,
          px: fx,
          py: fy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - (isWillow ? 0.7 : 0.45),
          r: cfg.minR + Math.random() * (cfg.maxR - cfg.minR),
          life: isWillow ? 1.28 : 1.05,
          decay: (isWillow ? cfg.decay * 0.74 : cfg.decay) + Math.random() * 0.006,
          gravity: isWillow ? 0.068 : tier === 'grand' || tier === 'large' ? 0.048 : 0.056,
          twinkle: isCrackle ? Math.random() * Math.PI * 2 : 0,
          kind: 'firework',
          color: isWillow ? '#fde68a' : palette[i % palette.length]
        });
      }

      const innerCount = cfg.inner || (shellStyle === 'doubleRing' ? 14 : 0);
      if (innerCount > 0) {
        const innerColor = palette[1] || '#ffffff';
        for (let i = 0; i < innerCount; i++) {
          if (bursts.length > 440) bursts.shift();
          const angle = (Math.PI * 2 * i) / innerCount + (Math.random() - 0.5) * 0.24;
          const speed = cfg.minSpd * 0.55 + Math.random() * 1.1;
          bursts.push({
            x: fx,
            y: fy,
            px: fx,
            py: fy,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed - 0.25,
            r: 1.5 + Math.random() * 1.1,
            life: 0.95,
            decay: 0.015 + Math.random() * 0.006,
            gravity: 0.042,
            twinkle: 0,
            kind: 'firework',
            color: innerColor
          });
        }
      }
    };

    const launchSkyFirework = (tx, ty, tier = 'medium', palette = null, instant = false) => {
      const col = (palette && palette[0]) || '#fde68a';
      if (instant) {
        spawnFireworkShell(tx, ty, tier, palette);
        return;
      }
      rockets.push({
        type: 'shell',
        x: tx + (Math.random() - 0.5) * 90,
        y: height + 10,
        tx,
        ty,
        curveX: (Math.random() - 0.5) * 64,
        age: 0,
        duration: tier === 'grand' ? 34 : tier === 'large' ? 28 : 21 + Math.floor(Math.random() * 10),
        tier,
        palette,
        trailColor: col,
        trail: []
      });
    };

    const detonateTextFirework = (yearVal = celebrationYear, spotIdx = 0) => {
      const { pts, cx, cy, font } = getNewYearPoints(yearVal, spotIdx);
      textSparks.length = 0;

      ripples.push({
        x: cx,
        y: cy,
        r: 8,
        maxR: font >= 44 ? 142 : 102,
        alpha: 0.55,
        color: '#fde68a'
      });

      for (let i = 0; i < pts.length; i++) {
        const pt = pts[i];
        const scatterAngle = Math.random() * Math.PI * 2;
        const scatterR = Math.random() * 20;
        textSparks.push({
          sx: cx + Math.cos(scatterAngle) * scatterR,
          sy: cy + Math.sin(scatterAngle) * scatterR,
          tx: pt.tx,
          ty: pt.ty,
          x: cx,
          y: cy,
          color: pt.color,
          r: (font >= 44 ? 1.45 : 1.2) + Math.random() * 1.1,
          phase: Math.random() * Math.PI * 2,
          age: 0,
          formFrames: 22 + Math.floor(Math.random() * 12),
          holdFrames: 180 + Math.floor(Math.random() * 35),
          fadeFrames: 68 + Math.floor(Math.random() * 26),
          driftX: (Math.random() - 0.5) * 0.16,
          driftY: 0.04 + Math.random() * 0.08
        });
      }
    };

    const launchTextFireworkRocket = (yearVal = celebrationYear, instant = false, forcedSpot = null) => {
      const spotIdx = forcedSpot !== null ? forcedSpot : textSpotIndex++;
      const { cx, cy } = getNewYearPoints(yearVal, spotIdx);
      if (instant) {
        detonateTextFirework(yearVal, spotIdx);
        return;
      }
      rockets.push({
        type: 'text',
        x: cx + (Math.random() - 0.5) * 28,
        y: Math.min(height - 20, height * 0.72),
        tx: cx,
        ty: cy,
        age: 0,
        duration: 26,
        yearVal,
        spotIdx,
        trailColor: '#fde68a',
        trail: []
      });
    };

    const makeAmbient = (randomY = true) => {
      const depth = 0.48 + Math.random() * 0.88;
      const phaseSpeed = 0.014 + Math.random() * 0.026;
      const swayAmp = (0.18 + Math.random() * 0.52) * depth;

      if (activeKey === 'christmas') {
        const roll = Math.random();
        const variant = roll < 0.28 ? 'crystal' : roll < 0.38 ? 'glint' : 'soft';
        return {
          x: Math.random() * width,
          y: randomY ? Math.random() * height : -14 - Math.random() * 24,
          vx: (Math.random() - 0.5) * 0.28,
          vy: (0.28 + Math.random() * 0.68) * depth,
          r:
            variant === 'crystal'
              ? (4.2 + Math.random() * 4.6) * depth
              : variant === 'glint'
                ? (3 + Math.random() * 2.5) * depth
                : (1.4 + Math.random() * 2.6) * depth,
          alpha: (variant === 'glint' ? 0.14 + Math.random() * 0.22 : 0.16 + Math.random() * 0.32) * Math.min(1.1, depth),
          depth,
          phase: Math.random() * Math.PI * 2,
          phaseSpeed,
          swayAmp,
          rot: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 0.02,
          variant
        };
      }
      if (activeKey === 'halloween') {
        const isBat = Math.random() < 0.34;
        const fromRight = Math.random() < 0.46;
        return {
          x: isBat
            ? fromRight
              ? width + 30 + Math.random() * 140
              : -30 - Math.random() * 140
            : Math.random() * width,
          y: isBat ? 84 + Math.random() * (height * 0.58) : Math.random() * height,
          vx: isBat ? (fromRight ? -1 : 1) * (0.7 + Math.random() * 1.15) * depth : (Math.random() - 0.5) * 0.26,
          vy: isBat ? (Math.random() - 0.5) * 0.42 : -(0.12 + Math.random() * 0.34) * depth,
          r: isBat ? (5.8 + Math.random() * 4.8) * depth : (1.5 + Math.random() * 2.6) * depth,
          alpha: isBat ? 0.24 + Math.random() * 0.32 : 0.14 + Math.random() * 0.28,
          depth,
          phase: Math.random() * Math.PI * 2,
          phaseSpeed: isBat ? 0.03 + Math.random() * 0.04 : phaseSpeed,
          swayAmp,
          flapSpeed: 3.2 + Math.random() * 2.6,
          bat: isBat,
          color: Math.random() < 0.5 ? '#c4b5fd' : '#fdba74'
        };
      }
      if (activeKey === 'valentine') {
        const isPair = Math.random() < 0.22;
        const isSoft = !isPair && Math.random() < 0.32;
        return {
          x: Math.random() * width,
          y: randomY ? Math.random() * height : height + 18 + Math.random() * 24,
          vx: (Math.random() - 0.5) * 0.34,
          vy: -(0.28 + Math.random() * 0.62) * depth,
          r: (3.6 + Math.random() * 5.2) * depth,
          alpha: (isSoft ? 0.12 + Math.random() * 0.16 : 0.16 + Math.random() * 0.28) * Math.min(1.1, depth),
          depth,
          phase: Math.random() * Math.PI * 2,
          phaseSpeed,
          swayAmp: swayAmp * 1.15,
          rot: (Math.random() - 0.5) * 0.55,
          vRot: (Math.random() - 0.5) * 0.008,
          isPair,
          isSoft,
          color: Math.random() < 0.55 ? '#f472b6' : Math.random() < 0.8 ? '#fda4af' : '#fbcfe8'
        };
      }
      if (activeKey === 'spring') {
        const isButterfly = Math.random() < 0.1;
        const cols = ['#fbcfe8', '#f9a8d4', '#fce7f3', '#fef08a'];
        return {
          x: Math.random() * width,
          y: randomY ? Math.random() * height : -16 - Math.random() * 24,
          vx: (isButterfly ? (Math.random() < 0.5 ? -1 : 1) * (0.45 + Math.random() * 0.55) : 0.2 + Math.random() * 0.52) * depth,
          vy: (isButterfly ? (Math.random() - 0.5) * 0.35 : 0.34 + Math.random() * 0.64) * depth,
          r: (isButterfly ? 5.2 + Math.random() * 3.2 : 3.8 + Math.random() * 4.4) * depth,
          alpha: (0.22 + Math.random() * 0.3) * Math.min(1.1, depth),
          depth,
          phase: Math.random() * Math.PI * 2,
          phaseSpeed,
          swayAmp: swayAmp * 1.3,
          rot: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 0.036,
          tilt: Math.random() * Math.PI,
          tiltSpeed: 0.02 + Math.random() * 0.04,
          isButterfly,
          color: cols[Math.floor(Math.random() * cols.length)]
        };
      }
      if (activeKey === 'music') {
        const roll = Math.random();
        const variant = roll < 0.45 ? 'single' : roll < 0.78 ? 'double' : 'orb';
        const cols = ['#e2e8f0', '#a5f3fc', '#c4b5fd'];
        return {
          x: Math.random() * width,
          y: randomY ? Math.random() * height : height + 20,
          vx: (Math.random() - 0.5) * 0.42,
          vy: -(0.28 + Math.random() * 0.58) * depth,
          r: (variant === 'orb' ? 2.5 + Math.random() * 3 : 5.4 + Math.random() * 3.8) * depth,
          alpha: (0.18 + Math.random() * 0.3) * Math.min(1.1, depth),
          depth,
          phase: Math.random() * Math.PI * 2,
          phaseSpeed,
          swayAmp: swayAmp * 1.35,
          rot: (Math.random() - 0.5) * 0.25,
          variant,
          color: cols[Math.floor(Math.random() * cols.length)]
        };
      }
      if (activeKey === 'autumn') {
        const colors = ['#fb923c', '#f59e0b', '#ef4444', '#d97706', '#fbbf24'];
        return {
          x: Math.random() * width,
          y: randomY ? Math.random() * height : -20 - Math.random() * 24,
          vx: (0.18 + Math.random() * 0.55) * depth,
          vy: (0.38 + Math.random() * 0.65) * depth,
          r: (4.6 + Math.random() * 5.2) * depth,
          alpha: (0.2 + Math.random() * 0.32) * Math.min(1.1, depth),
          depth,
          phase: Math.random() * Math.PI * 2,
          phaseSpeed,
          swayAmp: swayAmp * 1.6,
          rot: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 0.032,
          tilt: Math.random() * Math.PI,
          tiltSpeed: 0.022 + Math.random() * 0.038,
          maple: Math.random() < 0.45,
          color: colors[Math.floor(Math.random() * colors.length)]
        };
      }
      if (activeKey === 'carnival') {
        const colors = ['#f472b6', '#60a5fa', '#fbbf24', '#34d399', '#c084fc'];
        const shapes = ['rect', 'ribbon', 'circle', 'star'];
        return {
          x: Math.random() * width,
          y: randomY ? Math.random() * height : -14 - Math.random() * 20,
          vx: (Math.random() - 0.5) * 0.6,
          vy: (0.45 + Math.random() * 0.85) * depth,
          r: (3.2 + Math.random() * 3.4) * depth,
          alpha: (0.26 + Math.random() * 0.34) * Math.min(1.1, depth),
          depth,
          phase: Math.random() * Math.PI * 2,
          phaseSpeed,
          swayAmp: swayAmp * 1.35,
          rot: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 0.08,
          flipPhase: Math.random() * Math.PI * 2,
          flipSpeed: 0.05 + Math.random() * 0.1,
          shape: shapes[Math.floor(Math.random() * shapes.length)],
          color: colors[Math.floor(Math.random() * colors.length)]
        };
      }
      if (activeKey === 'summer' || activeKey === 'newyear' || activeKey === 'bastille') {
        const angle = Math.random() * Math.PI * 2;
        const speed = (0.2 + Math.random() * 0.45) * depth;
        return {
          x: Math.random() * width,
          y: randomY ? Math.random() * height : Math.random() * height,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          angle,
          baseSpeed: speed,
          turnRate: (Math.random() - 0.5) * 0.04,
          hoverFrames: 0,
          r: (1.5 + Math.random() * 2.5) * depth,
          alpha: 0.16 + Math.random() * 0.38,
          depth,
          phase: Math.random() * Math.PI * 2,
          phaseSpeed: 0.014 + Math.random() * 0.028,
          swayAmp,
          flashCycle: 140 + Math.random() * 220,
          flashClock: Math.random() * 240,
          color:
            activeKey === 'bastille' && Math.random() < 0.35
              ? '#93c5fd'
              : activeKey === 'newyear' && Math.random() < 0.3
                ? '#e2e8f0'
                : '#fde68a'
        };
      }
      const easterColors = ['#f9a8d4', '#93c5fd', '#fde68a', '#86efac', '#ffffff'];
      return {
        x: Math.random() * width,
        y: randomY ? Math.random() * height : height + 12,
        vx: (Math.random() - 0.5) * 0.42,
        vy: -(0.14 + Math.random() * 0.36) * depth,
        r: (1.7 + Math.random() * 2.5) * depth,
        alpha: 0.16 + Math.random() * 0.28,
        depth,
        phase: Math.random() * Math.PI * 2,
        phaseSpeed,
        swayAmp: swayAmp * 1.25,
        color: easterColors[Math.floor(Math.random() * easterColors.length)]
      };
    };

    const targetCount =
      activeKey === 'christmas'
        ? 54
        : activeKey === 'halloween'
          ? 24
          : activeKey === 'easter'
            ? 24
            : activeKey === 'valentine'
              ? 26
              : activeKey === 'summer'
                ? 30
                : 28;

    for (let i = 0; i < targetCount; i++) {
      ambient.push(makeAmbient(true));
    }

    const spawnBurst = (bx, by, count = 16, customColors = null, forcedKind = null) => {
      const paletteByTheme = {
        christmas: ['#ffffff', '#e2e8f0', '#bfdbfe'],
        halloween: ['#c4b5fd', '#fb923c', '#f8fafc'],
        easter: ['#f9a8d4', '#93c5fd', '#fde68a', '#86efac'],
        valentine: ['#f472b6', '#fda4af', '#ffffff'],
        newyear: ['#fde68a', '#f8fafc', '#93c5fd'],
        bastille: ['#60a5fa', '#ffffff', '#f87171'],
        spring: ['#fbcfe8', '#f9a8d4', '#ffffff'],
        music: ['#a5f3fc', '#e2e8f0', '#c4b5fd'],
        summer: ['#fde68a', '#fdba74', '#ffffff'],
        autumn: ['#fb923c', '#fbbf24', '#f87171'],
        carnival: ['#f472b6', '#60a5fa', '#fbbf24', '#34d399']
      };
      const palette = customColors || paletteByTheme[activeKey] || ['#ffffff'];

      if (activeKey === 'music' || activeKey === 'newyear' || activeKey === 'bastille') {
        ripples.push({
          x: bx,
          y: by,
          r: 4,
          maxR: activeKey === 'music' ? 68 : 82,
          alpha: 0.48,
          color: palette[0]
        });
      }

      for (let i = 0; i < count; i++) {
        if (bursts.length > 260) bursts.shift();
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
        const speed = 1.6 + Math.random() * 3.8;
        bursts.push({
          x: bx,
          y: by,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - (activeKey === 'newyear' || activeKey === 'bastille' ? 0.85 : 0.4),
          r: 2 + Math.random() * 2.8,
          life: 1,
          decay: 0.013 + Math.random() * 0.013,
          gravity: activeKey === 'valentine' ? -0.02 : 0.06,
          kind:
            forcedKind ||
            (activeKey === 'valentine'
              ? 'heart'
              : activeKey === 'music'
                ? 'note'
                : activeKey === 'christmas'
                  ? 'crystal'
                  : 'dot'),
          color: palette[i % palette.length]
        });
      }
    };

    const triggerThemeEasterEgg = (themeKey, ox, oy, yearVal) => {
      if (themeKey === 'christmas') {
        specialFlyers.push({
          kind: 'sleigh',
          x: -90,
          y: 118,
          vx: 3.1,
          vy: 0,
          phase: 0,
          life: 1
        });
        spawnBurst(ox, oy, 26, ['#ffffff', '#bfdbfe', '#fde68a'], 'crystal');
      } else if (themeKey === 'halloween') {
        spawnBurst(ox, oy, 24, ['#f97316', '#c4b5fd', '#fef08a'], 'dot');
        const dirX = ox > width * 0.5 ? -1 : 1;
        for (let i = 0; i < 14; i++) {
          specialFlyers.push({
            kind: 'bat',
            x: ox + (Math.random() - 0.5) * 30,
            y: oy + (Math.random() - 0.5) * 24,
            vx: dirX * (2.0 + Math.random() * 3.4),
            vy: (Math.random() - 0.32) * 2.2,
            r: 7 + Math.random() * 5,
            phase: Math.random() * Math.PI * 2,
            life: 1
          });
        }
      } else if (themeKey === 'newyear') {
        launchTextFireworkRocket(yearVal || celebrationYear, true, 3);
        const salutes = [
          [width * 0.14, 145, 'large', ['#fde68a', '#ffffff', '#fbbf24']],
          [width * 0.86, 138, 'grand', ['#93c5fd', '#e0f2fe', '#ffffff']],
          [width * 0.28, 255, 'small', ['#fda4af', '#fde68a', '#ffffff']],
          [width * 0.72, 240, 'medium', ['#c4b5fd', '#e0e7ff', '#fde68a']],
          [width * 0.42, 330, 'small', ['#6ee7b7', '#fde68a', '#ffffff']],
          [width * 0.62, 110, 'medium', ['#fde68a', '#ffffff', '#fb923c']]
        ];
        salutes.forEach(([fx, fy, tier, cols]) => spawnFireworkShell(fx, fy, tier, cols));
      } else if (themeKey === 'valentine') {
        const cx = width * 0.5;
        const cy = Math.max(175, height * 0.32);
        for (let i = 0; i < 36; i++) {
          const t = (Math.PI * 2 * i) / 36;
          const hx = 16 * Math.pow(Math.sin(t), 3);
          const hy = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
          bursts.push({
            x: cx,
            y: cy,
            vx: hx * 0.24,
            vy: hy * 0.24,
            r: 4 + Math.random() * 2.5,
            life: 1.15,
            decay: 0.011,
            gravity: -0.008,
            kind: 'heart',
            color: i % 3 === 0 ? '#ffffff' : i % 2 === 0 ? '#f472b6' : '#fda4af'
          });
        }
        spawnBurst(ox, oy, 16, ['#f472b6', '#fde68a', '#ffffff'], 'heart');
      } else if (themeKey === 'carnival') {
        const colors = ['#f472b6', '#60a5fa', '#fbbf24', '#34d399', '#c084fc'];
        for (let side = 0; side < 2; side++) {
          const sx = side === 0 ? 28 : width - 28;
          const dir = side === 0 ? 1 : -1;
          for (let i = 0; i < 28; i++) {
            bursts.push({
              x: sx,
              y: height - 24,
              vx: dir * (2.8 + Math.random() * 5.2),
              vy: -(6.5 + Math.random() * 5.5),
              r: 3.5 + Math.random() * 2.8,
              life: 1.3,
              decay: 0.011,
              gravity: 0.12,
              kind: 'confetti',
              color: colors[i % colors.length]
            });
          }
        }
      } else if (themeKey === 'easter') {
        bunnyPhysicsRef.current.forEach((bp) => {
          bp.pauseFrames = 0;
          bp.boost = 1.6;
          bp.hopPhase = 0.25;
          spawnBurst(bp.x + 21, height - 34, 14, ['#fde68a', '#f9a8d4', '#93c5fd', '#86efac'], 'dot');
        });
        spawnBurst(ox, oy, 22, ['#fbbf24', '#fef08a', '#ffffff'], 'dot');
      } else if (themeKey === 'spring') {
        const cols = ['#fbcfe8', '#f9a8d4', '#fde68a', '#c4b5fd'];
        const dirX = ox > width * 0.5 ? -1 : 1;
        for (let i = 0; i < 12; i++) {
          specialFlyers.push({
            kind: 'butterfly',
            x: ox + dirX * Math.random() * 28,
            y: oy + (Math.random() - 0.5) * 26,
            vx: dirX * (1.4 + Math.random() * 2.4),
            vy: (Math.random() - 0.42) * 1.9,
            r: 7 + Math.random() * 4,
            color: cols[i % cols.length],
            phase: Math.random() * Math.PI * 2,
            life: 1
          });
        }
        spawnBurst(ox, oy, 20, ['#fbcfe8', '#f9a8d4', '#ffffff'], 'petal');
      } else if (themeKey === 'music') {
        [0.28, 0.5, 0.72].forEach((ratio, idx) => {
          ripples.push({
            x: width * ratio,
            y: height * (0.28 + idx * 0.08),
            r: 8,
            maxR: 110,
            alpha: 0.55,
            color: idx === 1 ? '#c4b5fd' : '#a5f3fc'
          });
          spawnBurst(width * ratio, height * (0.28 + idx * 0.08), 10, ['#a5f3fc', '#c4b5fd', '#ffffff'], 'note');
        });
      } else if (themeKey === 'bastille') {
        spawnFireworkShell(width * 0.25, 155, 'large', ['#3b82f6', '#93c5fd', '#ffffff']);
        spawnFireworkShell(width * 0.5, 130, 'grand', ['#ffffff', '#e2e8f0', '#fde68a']);
        spawnFireworkShell(width * 0.75, 155, 'large', ['#ef4444', '#fca5a5', '#ffffff']);
      } else if (themeKey === 'summer') {
        specialFlyers.push({
          kind: 'shootingStar',
          x: width * 0.85,
          y: 88,
          vx: -7.2,
          vy: 2.3,
          trail: [],
          life: 1
        });
        spawnBurst(ox, oy, 24, ['#fde68a', '#fbbf24', '#ffffff'], 'dot');
      } else if (themeKey === 'autumn') {
        const cols = ['#fb923c', '#f59e0b', '#f87171', '#fde68a'];
        for (let i = 0; i < 32; i++) {
          bursts.push({
            x: width + 10 - Math.random() * 80,
            y: 90 + Math.random() * (height * 0.7),
            vx: -(3.2 + Math.random() * 4.2),
            vy: (Math.random() - 0.3) * 2.2,
            r: 5 + Math.random() * 4,
            life: 1.4,
            decay: 0.01,
            gravity: 0.02,
            kind: 'leaf',
            color: cols[i % cols.length]
          });
        }
      }
    };

    const onMouseMove = (e) => {
      const nx = e.clientX;
      const ny = e.clientY;
      if (pointer.lastX > -900) {
        pointer.vx = Math.max(-18, Math.min(18, nx - pointer.lastX));
        pointer.vy = Math.max(-18, Math.min(18, ny - pointer.lastY));
      }
      pointer.x = nx;
      pointer.y = ny;
      pointer.lastX = nx;
      pointer.lastY = ny;

      if (activeKey === 'easter') {
        bunnyPhysicsRef.current.forEach((bp) => {
          const dy = Math.abs(ny - (height - 26));
          const dx = Math.abs(nx - (bp.x + 20));
          if (dy < 46 && dx < 64 && bp.boost < 0.45) {
            bp.pauseFrames = 0;
            bp.boost = 0.85;
            if ((nx < bp.x + 20 && bp.dir < 0) || (nx > bp.x + 20 && bp.dir > 0)) {
              bp.dir *= -1;
            }
          }
        });
      }
    };

    const onMouseDown = (e) => {
      if (e.target?.closest?.('button, a, input, select, textarea, .modal-card')) return;
      spawnBurst(e.clientX, e.clientY, 14);
    };

    const onCustomBurst = (e) => {
      const d = e.detail || {};
      spawnBurst(d.x ?? width / 2, d.y ?? height / 2, d.count ?? 18, d.colors || null);
    };

    const onEasterEggEvent = (e) => {
      const d = e.detail || {};
      triggerThemeEasterEgg(d.theme || activeKey, d.x ?? width - 40, d.y ?? height - 40, d.year);
    };

    window.addEventListener('resize', resize);
    window.addEventListener('mousemove', onMouseMove, { passive: true });
    window.addEventListener('mousedown', onMouseDown, { passive: true });
    window.addEventListener('seasonal-burst', onCustomBurst);
    window.addEventListener('seasonal-easter-egg', onEasterEggEvent);

    let rafId = 0;
    let tick = 0;
    let fireworkTimer = activeKey === 'newyear' ? 34 : 0;
    let nextFireworkGap = 38;
    let newYearTextTimer = activeKey === 'newyear' ? 375 : 0;
    let ambientEventTimer = 0;
    let nextAmbientEventGap = 280 + Math.floor(Math.random() * 320);

    // Vent naturel dynamique (rafales irrégulières + accalmies)
    const wind = {
      current: 0.15,
      target: 0.25,
      lift: 0,
      gustTimer: 0,
      nextGust: 150 + Math.floor(Math.random() * 220)
    };

    if (activeKey === 'newyear') {
      launchSkyFirework(width * 0.18, Math.max(115, height * 0.2), 'large', NEW_YEAR_PALETTES[0]);
      launchSkyFirework(width * 0.82, Math.max(125, height * 0.24), 'medium', NEW_YEAR_PALETTES[1]);
      launchSkyFirework(width * 0.7, Math.max(190, height * 0.36), 'small', NEW_YEAR_PALETTES[2]);
    }

    const frame = () => {
      tick += 0.018;
      ctx.clearRect(0, 0, width, height);

      // Mise à jour organique des rafales de vent
      wind.gustTimer += 1;
      if (wind.gustTimer >= wind.nextGust) {
        wind.gustTimer = 0;
        wind.nextGust = 170 + Math.floor(Math.random() * 280);
        if (activeKey === 'autumn') {
          wind.target = Math.random() < 0.28 ? -0.35 : 0.25 + Math.random() * 1.45;
          wind.lift = Math.random() < 0.35 ? -(0.18 + Math.random() * 0.28) : 0;
        } else if (activeKey === 'spring') {
          wind.target = 0.15 + Math.random() * 1.05;
          wind.lift = Math.random() < 0.3 ? -(0.12 + Math.random() * 0.2) : 0;
        } else if (activeKey === 'christmas') {
          wind.target = (Math.random() - 0.42) * 1.25;
          wind.lift = 0;
        } else {
          wind.target = (Math.random() - 0.5) * 0.85;
          wind.lift = 0;
        }
      }
      wind.current += (wind.target - wind.current) * 0.014;
      wind.lift *= 0.992;

      if (activeKey === 'halloween') {
        drawOrganicCornerWeb(ctx, LEFT_WEB, 'left', width, height, tick + wind.current * 0.4, pointer);
        drawOrganicCornerWeb(ctx, RIGHT_WEB, 'right', width, height, tick + 1.4 + wind.current * 0.4, pointer);
      }

      // Micro-événements spontanés naturels (étoile filante d'été, onde musicale, papillon printanier)
      ambientEventTimer += 1;
      if (ambientEventTimer >= nextAmbientEventGap) {
        ambientEventTimer = 0;
        nextAmbientEventGap = 320 + Math.floor(Math.random() * 440);
        if (activeKey === 'summer') {
          specialFlyers.push({
            kind: 'shootingStar',
            x: width * (0.55 + Math.random() * 0.4),
            y: 78 + Math.random() * 75,
            vx: -(5.5 + Math.random() * 3.2),
            vy: 1.5 + Math.random() * 1.6,
            trail: [],
            life: 0.95
          });
        } else if (activeKey === 'music') {
          ripples.push({
            x: width * (0.18 + Math.random() * 0.64),
            y: height * (0.2 + Math.random() * 0.5),
            r: 5,
            maxR: 62 + Math.random() * 42,
            alpha: 0.28,
            color: Math.random() < 0.5 ? '#a5f3fc' : '#c4b5fd'
          });
        }
      }

      if (activeKey === 'newyear') {
        newYearTextTimer += 1;
        if (newYearTextTimer >= 380) {
          newYearTextTimer = 0;
          launchTextFireworkRocket(celebrationYear, false);
        }

        fireworkTimer += 1;
        if (fireworkTimer >= nextFireworkGap) {
          fireworkTimer = 0;
          nextFireworkGap = Math.random() < 0.25 ? 16 + Math.floor(Math.random() * 18) : 34 + Math.floor(Math.random() * 58);
          const tiers = ['small', 'small', 'medium', 'medium', 'large', 'grand'];
          const burstBatch = Math.random() < 0.35 ? 2 : 1;
          for (let bi = 0; bi < burstBatch; bi++) {
            const tier = tiers[Math.floor(Math.random() * tiers.length)];
            const fx = width * (0.09 + Math.random() * 0.82);
            const fy = 95 + Math.random() * (height * 0.44);
            launchSkyFirework(fx, fy, tier);
          }
        }
      } else if (activeKey === 'bastille') {
        fireworkTimer += 1;
        if (fireworkTimer >= nextFireworkGap) {
          fireworkTimer = 0;
          nextFireworkGap = 58 + Math.floor(Math.random() * 72);
          const fx = width * (0.12 + Math.random() * 0.76);
          const fy = 98 + Math.random() * (height * 0.38);
          launchSkyFirework(fx, fy, Math.random() < 0.38 ? 'large' : 'medium', ['#60a5fa', '#ffffff', '#f87171']);
        }
      }

      if (activeKey === 'easter') {
        const minX = 104;
        const maxX = Math.max(minX + 60, width - 156);
        bunnyPhysicsRef.current.forEach((bp) => {
          bp.boost = Math.max(0, bp.boost - 0.025);
          bp.sniffPhase = (bp.sniffPhase || 0) + 0.08;

          let hopArc = 0;
          let idleSquash = 0;

          if (bp.pauseFrames > 0) {
            bp.pauseFrames -= 1;
            // Petit mouvement curieux / reniflage naturel à l'arrêt
            idleSquash = Math.sin(bp.sniffPhase * 1.4) * 0.032;
            if (bp.pauseFrames === 0) {
              // Choisit une nouvelle destination naturelle au hasard
              const span = maxX - minX;
              bp.targetX = minX + Math.random() * span;
              if (Math.abs(bp.targetX - bp.x) < 60) {
                bp.targetX = bp.x + (bp.x > minX + span * 0.5 ? -130 : 130);
              }
              bp.targetX = Math.max(minX, Math.min(maxX, bp.targetX));
              bp.dir = bp.targetX >= bp.x ? 1 : -1;
            }
          } else {
            const speed = bp.speed + bp.boost * 0.6;
            bp.x += bp.dir * speed;
            const prevSin = Math.sin(bp.hopPhase);
            bp.hopPhase += bp.hopRate + bp.boost * 0.028;
            const nextSin = Math.sin(bp.hopPhase);

            const reachedTarget =
              bp.targetX !== undefined &&
              ((bp.dir > 0 && bp.x >= bp.targetX) || (bp.dir < 0 && bp.x <= bp.targetX));

            if (prevSin * nextSin <= 0 && bp.boost < 0.15) {
              bp.hopCount = (bp.hopCount || 0) + 1;
              if (reachedTarget || bp.hopCount >= 4 + Math.floor(Math.random() * 5)) {
                bp.hopCount = 0;
                bp.pauseFrames = 38 + Math.floor(Math.random() * 88);
              } else if (Math.random() < 0.14) {
                // Changement spontané d'avis au milieu du trajet
                bp.dir *= -1;
                bp.targetX = Math.max(minX, Math.min(maxX, bp.x + bp.dir * (90 + Math.random() * 180)));
              }
            }

            if (bp.x <= minX) {
              bp.x = minX;
              bp.dir = 1;
              bp.targetX = minX + 100 + Math.random() * Math.max(80, (maxX - minX) * 0.65);
            } else if (bp.x >= maxX) {
              bp.x = maxX;
              bp.dir = -1;
              bp.targetX = maxX - 100 - Math.random() * Math.max(80, (maxX - minX) * 0.65);
            }
            hopArc = Math.abs(Math.sin(bp.hopPhase));
          }

          const jumpY = -hopArc * (bp.hopHeight + bp.boost * 3.2);
          const stretchY = (0.94 + hopArc * 0.12 + idleSquash) * bp.scale;
          const scaleX = (bp.dir > 0 ? 1 : -1) * (1.04 - hopArc * 0.06 - idleSquash * 0.5) * bp.scale;

          const trackEl = bunnyTracksRef.current[bp.id];
          const spriteEl = bunnyBtnsRef.current[bp.id];
          if (trackEl) {
            trackEl.style.transform = `translate3d(${bp.x.toFixed(1)}px, ${jumpY.toFixed(1)}px, 0)`;
          }
          if (spriteEl) {
            spriteEl.style.transform = `scale(${scaleX.toFixed(3)}, ${stretchY.toFixed(3)})`;
          }
        });
      }

      pointer.vx *= 0.9;
      pointer.vy *= 0.9;

      // Ambient particles with depth parallax & natural wind physics
      for (let i = 0; i < ambient.length; i++) {
        const p = ambient[i];
        p.phase += p.phaseSpeed || 0.025;

        if (activeKey === 'summer' || activeKey === 'newyear' || activeKey === 'bastille') {
          p.flashClock = (p.flashClock || 0) + 1;
          if (p.hoverFrames > 0) {
            p.hoverFrames -= 1;
            p.x += Math.sin(p.phase * 1.3) * 0.14;
            p.y += Math.cos(p.phase * 1.1) * 0.14;
          } else {
            if (Math.random() < 0.015) {
              p.turnRate = (Math.random() - 0.5) * 0.055;
            }
            if (activeKey === 'summer' && Math.random() < 0.005) {
              p.hoverFrames = 24 + Math.floor(Math.random() * 48);
            }
            p.angle = (p.angle || 0) + (p.turnRate || 0);
            const spd = p.baseSpeed || 0.35;
            p.x += Math.cos(p.angle) * spd;
            p.y += Math.sin(p.angle) * spd;
          }

          const dx = pointer.x - p.x;
          const dy = pointer.y - p.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 150 && dist > 26) {
            p.x += (dx / dist) * 0.55;
            p.y += (dy / dist) * 0.55;
          }
        } else {
          const d = p.depth || 1;
          const windForce = p.bat ? 0 : wind.current * d * (activeKey === 'autumn' || activeKey === 'spring' ? 0.95 : 0.55);
          const sway = Math.sin(p.phase) * (p.swayAmp || 0.35) + Math.sin(p.phase * 0.43) * 0.18;
          p.x += p.vx + sway + windForce;
          p.y += p.vy + (p.bat ? Math.sin(p.phase * 1.3) * 0.45 : wind.lift * d);

          const dx = p.x - pointer.x;
          const dy = p.y - pointer.y;
          const distSq = dx * dx + dy * dy;
          if (distSq < 16000 && distSq > 4) {
            const dist = Math.sqrt(distSq);
            const force = (1 - dist / 126) * (p.bat ? 2.4 : 1.55) * d;
            p.x += (dx / dist) * force + pointer.vx * 0.08;
            p.y += (dy / dist) * force + pointer.vy * 0.08;
          }
        }

        if (p.vRot) p.rot += p.vRot + wind.current * 0.008;
        if (p.tilt !== undefined) p.tilt += p.tiltSpeed || 0.03;
        if (p.flipPhase !== undefined) p.flipPhase += p.flipSpeed || 0.08;

        if (p.bat) {
          if (p.vx > 0 && p.x > width + 55) {
            Object.assign(p, makeAmbient(false), { bat: true });
          } else if (p.vx < 0 && p.x < -55) {
            Object.assign(p, makeAmbient(false), { bat: true });
          }
        } else {
          if (p.y > height + 28) Object.assign(p, makeAmbient(false), { y: -16 });
          else if (p.y < -32) Object.assign(p, makeAmbient(false), { y: height + 18 });
          if (p.x > width + 28) p.x = -22;
          else if (p.x < -28) p.x = width + 22;
        }

        ctx.save();
        ctx.globalAlpha = p.alpha;
        ctx.translate(p.x, p.y);
        if (p.rot) ctx.rotate(p.rot);

        if (activeKey === 'christmas') {
          if (p.variant === 'crystal') {
            ctx.strokeStyle = '#e2e8f0';
            ctx.lineWidth = 1.05;
            drawCrystalFlake(ctx, p.r);
          } else if (p.variant === 'glint') {
            ctx.globalAlpha = p.alpha * (0.4 + 0.6 * Math.abs(Math.sin(p.phase * 2.2)));
            ctx.fillStyle = '#ffffff';
            drawStarSpark(ctx, p.r);
          } else {
            const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, p.r * 1.45);
            grad.addColorStop(0, 'rgba(255,255,255,0.95)');
            grad.addColorStop(1, 'rgba(255,255,255,0)');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(0, 0, p.r * 1.45, 0, Math.PI * 2);
            ctx.fill();
          }
        } else if (activeKey === 'halloween') {
          if (p.bat) {
            ctx.fillStyle = '#e2e8f0';
            drawBat(ctx, p.r, p.phase * (p.flapSpeed || 3.8));
          } else {
            ctx.globalAlpha = p.alpha * (0.45 + 0.55 * Math.sin(p.phase * 2.4));
            const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, p.r * 2.4);
            grad.addColorStop(0, p.color);
            grad.addColorStop(1, 'rgba(255,255,255,0)');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(0, 0, p.r * 2.4, 0, Math.PI * 2);
            ctx.fill();
          }
        } else if (activeKey === 'valentine') {
          const pulse = 0.92 + 0.1 * Math.sin(p.phase * 2);
          ctx.scale(pulse, pulse);
          ctx.fillStyle = p.color;
          if (p.isPair) {
            ctx.save();
            ctx.translate(-p.r * 0.6, Math.sin(p.phase) * 2.5);
            drawHeart(ctx, p.r * 0.72);
            ctx.restore();
            ctx.save();
            ctx.translate(p.r * 0.65, -Math.sin(p.phase) * 2.5);
            ctx.fillStyle = '#ffffff';
            ctx.globalAlpha = p.alpha * 0.75;
            drawHeart(ctx, p.r * 0.54);
            ctx.restore();
          } else {
            drawHeart(ctx, p.r);
          }
        } else if (activeKey === 'spring') {
          ctx.fillStyle = p.color;
          if (p.isButterfly) {
            drawButterfly(ctx, p.r, p.phase * 4.2);
          } else {
            drawPetal(ctx, p.r, p.tilt);
          }
        } else if (activeKey === 'autumn') {
          ctx.fillStyle = p.color;
          ctx.strokeStyle = 'rgba(255,255,255,0.24)';
          ctx.lineWidth = 0.8;
          drawLeaf(ctx, p.r, p.tilt, p.maple);
        } else if (activeKey === 'music') {
          ctx.fillStyle = p.color;
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 1.35;
          if (p.variant === 'orb') {
            ctx.globalAlpha = p.alpha * (0.45 + 0.55 * Math.sin(p.phase * 2.4));
            ctx.beginPath();
            ctx.arc(0, 0, p.r, 0, Math.PI * 2);
            ctx.fill();
          } else {
            drawNote(ctx, p.r, p.variant === 'double');
          }
        } else if (activeKey === 'carnival') {
          ctx.fillStyle = p.color;
          ctx.scale(1, Math.max(0.2, Math.abs(Math.cos(p.flipPhase || 0))));
          if (p.shape === 'circle') {
            ctx.beginPath();
            ctx.arc(0, 0, p.r * 0.7, 0, Math.PI * 2);
            ctx.fill();
          } else if (p.shape === 'star') {
            drawStarSpark(ctx, p.r * 1.15);
          } else if (p.shape === 'ribbon') {
            ctx.fillRect(-p.r * 1.3, -p.r * 0.35, p.r * 2.6, p.r * 0.7);
          } else {
            ctx.fillRect(-p.r, -p.r * 0.55, p.r * 2, p.r * 1.1);
          }
        } else {
          // Bioluminescence naturelle des lucioles d'été & scintillement asynchrone
          let glowFactor = 0.5 + 0.5 * Math.sin(p.phase * 2);
          if (activeKey === 'summer') {
            const cyclePos = (p.flashClock % (p.flashCycle || 180)) / (p.flashCycle || 180);
            glowFactor = cyclePos < 0.32 ? Math.sin((cyclePos / 0.32) * Math.PI) : 0.14;
          }
          ctx.globalAlpha = Math.max(0.06, glowFactor * p.alpha * 1.25);
          const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, p.r * 2.8);
          grad.addColorStop(0, p.color);
          grad.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(0, 0, p.r * 2.8, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Ascending firework rockets with organic slight curve
      for (let i = rockets.length - 1; i >= 0; i--) {
        const rk = rockets[i];
        rk.age += 1;
        const p = Math.min(1, rk.age / rk.duration);
        const ease = 1 - Math.pow(1 - p, 2.2);
        const arcOffset = Math.sin(p * Math.PI) * (rk.curveX || 0);
        const curX = rk.x + (rk.tx - rk.x) * ease + arcOffset;
        const curY = rk.y + (rk.ty - rk.y) * ease;
        rk.trail.push({ x: curX, y: curY });
        if (rk.trail.length > 10) rk.trail.shift();

        ctx.save();
        for (let ti = 0; ti < rk.trail.length; ti++) {
          const pt = rk.trail[ti];
          const a = ((ti + 1) / rk.trail.length) * 0.72;
          ctx.globalAlpha = a;
          ctx.fillStyle = rk.trailColor || '#fde68a';
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 1.1 + (ti / rk.trail.length) * 1.7, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();

        if (p >= 1) {
          rockets.splice(i, 1);
          if (rk.type === 'shell') {
            spawnFireworkShell(rk.tx, rk.ty, rk.tier, rk.palette);
          } else {
            detonateTextFirework(rk.yearVal, rk.spotIdx);
          }
        }
      }

      // New Year sparkling firework text particles ("Bonne année {année}")
      for (let i = textSparks.length - 1; i >= 0; i--) {
        const sp = textSparks[i];
        sp.age += 1;
        const total = sp.formFrames + sp.holdFrames + sp.fadeFrames;
        if (sp.age >= total) {
          textSparks.splice(i, 1);
          continue;
        }

        let alpha;
        if (sp.age <= sp.formFrames) {
          const p = sp.age / sp.formFrames;
          const ease = 1 - Math.pow(1 - p, 3);
          sp.x = sp.sx + (sp.tx - sp.sx) * ease;
          sp.y = sp.sy + (sp.ty - sp.sy) * ease;
          alpha = Math.min(1, p * 1.6);
        } else if (sp.age <= sp.formFrames + sp.holdFrames) {
          sp.x += sp.driftX * 0.25;
          sp.y += sp.driftY * 0.35;
          alpha = 0.74 + 0.26 * Math.sin(tick * 12 + sp.phase);
        } else {
          const fp = (sp.age - sp.formFrames - sp.holdFrames) / sp.fadeFrames;
          sp.x += sp.driftX * 1.5;
          sp.y += sp.driftY * (1.5 + fp * 4.2);
          alpha = Math.max(0, (1 - fp) * (0.65 + 0.35 * Math.sin(tick * 14 + sp.phase)));
        }

        ctx.save();
        ctx.globalAlpha = alpha * 0.42;
        ctx.fillStyle = sp.color;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.r * 2.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.globalAlpha = alpha;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.r * 0.72, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Special Easter Egg flyers (Santa sleigh, bat swarm, butterflies, shooting star)
      for (let i = specialFlyers.length - 1; i >= 0; i--) {
        const fl = specialFlyers[i];
        fl.phase = (fl.phase || 0) + 0.16;
        if (fl.kind === 'sleigh') {
          fl.x += fl.vx;
          fl.y = 114 + Math.sin(fl.phase * 0.35) * 10;
          if (Math.random() < 0.65) {
            bursts.push({
              x: fl.x - 24,
              y: fl.y + 6,
              vx: -0.7 + (Math.random() - 0.5) * 0.6,
              vy: 0.4 + Math.random() * 0.8,
              r: 1.8 + Math.random() * 1.8,
              life: 0.85,
              decay: 0.02,
              gravity: 0.015,
              kind: 'crystal',
              color: Math.random() < 0.5 ? '#fde68a' : '#ffffff'
            });
          }
          ctx.save();
          ctx.translate(fl.x, fl.y);
          drawSleigh(ctx);
          ctx.restore();
          if (fl.x > width + 110) specialFlyers.splice(i, 1);
        } else if (fl.kind === 'bat') {
          fl.x += fl.vx;
          fl.y += fl.vy + Math.sin(fl.phase) * 0.6;
          fl.life -= 0.008;
          ctx.save();
          ctx.globalAlpha = Math.max(0, Math.min(0.9, fl.life));
          ctx.translate(fl.x, fl.y);
          ctx.fillStyle = '#e2e8f0';
          drawBat(ctx, fl.r, fl.phase * 2.2);
          ctx.restore();
          if (fl.life <= 0 || fl.x < -60 || fl.x > width + 60 || fl.y < -40 || fl.y > height + 40) {
            specialFlyers.splice(i, 1);
          }
        } else if (fl.kind === 'butterfly') {
          fl.x += fl.vx;
          fl.y += fl.vy + Math.sin(fl.phase * 0.8) * 0.9;
          fl.life -= 0.007;
          ctx.save();
          ctx.globalAlpha = Math.max(0, Math.min(0.92, fl.life));
          ctx.translate(fl.x, fl.y);
          ctx.fillStyle = fl.color;
          drawButterfly(ctx, fl.r, fl.phase);
          ctx.restore();
          if (fl.life <= 0 || fl.x < -50 || fl.x > width + 50 || fl.y < -40 || fl.y > height + 40) {
            specialFlyers.splice(i, 1);
          }
        } else if (fl.kind === 'shootingStar') {
          fl.x += fl.vx;
          fl.y += fl.vy;
          fl.trail.push({ x: fl.x, y: fl.y });
          if (fl.trail.length > 22) fl.trail.shift();
          fl.life -= 0.011;
          ctx.save();
          for (let ti = 0; ti < fl.trail.length; ti++) {
            const pt = fl.trail[ti];
            const ratio = (ti + 1) / fl.trail.length;
            ctx.globalAlpha = Math.max(0, fl.life * ratio * 0.85);
            ctx.fillStyle = ti === fl.trail.length - 1 ? '#ffffff' : '#fde68a';
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, 0.9 + ratio * 2.4, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
          if (fl.life <= 0 || fl.x < -60) specialFlyers.splice(i, 1);
        }
      }

      // Expanding ripples
      for (let i = ripples.length - 1; i >= 0; i--) {
        const rp = ripples[i];
        rp.r += (rp.maxR - rp.r) * 0.11;
        rp.alpha *= 0.93;
        if (rp.alpha < 0.02) {
          ripples.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.strokeStyle = rp.color;
        ctx.globalAlpha = rp.alpha;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Burst particles
      for (let i = bursts.length - 1; i >= 0; i--) {
        const b = bursts[i];
        b.px = b.x;
        b.py = b.y;
        b.x += b.vx;
        b.y += b.vy;
        b.vy += b.gravity;
        b.vx *= b.kind === 'firework' ? 0.968 : 0.975;
        b.life -= b.decay;
        if (b.life <= 0) {
          bursts.splice(i, 1);
          continue;
        }
        ctx.save();
        const alpha = Math.max(0, Math.min(0.95, b.life * 0.9));
        if (b.kind === 'firework') {
          const crackleFactor =
            b.twinkle && b.life < 0.55
              ? 0.35 + 0.65 * Math.abs(Math.sin(tick * 28 + b.twinkle))
              : 1;
          const fwAlpha = alpha * crackleFactor;
          // Luminous firework streak + soft halo + bright center spark
          ctx.globalAlpha = fwAlpha * 0.52;
          ctx.strokeStyle = b.color;
          ctx.lineWidth = Math.max(1, b.r * 0.85);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(b.px, b.py);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();

          ctx.globalAlpha = fwAlpha * 0.34;
          ctx.fillStyle = b.color;
          ctx.beginPath();
          ctx.arc(b.x, b.y, b.r * 2.2, 0, Math.PI * 2);
          ctx.fill();

          ctx.globalAlpha = fwAlpha;
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(b.x, b.y, b.r * 0.65, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          continue;
        }

        ctx.globalAlpha = alpha;
        ctx.translate(b.x, b.y);
        ctx.fillStyle = b.color;
        ctx.strokeStyle = b.color;
        if (b.kind === 'heart') {
          drawHeart(ctx, b.r * 1.4);
        } else if (b.kind === 'crystal') {
          ctx.lineWidth = 1.1;
          drawCrystalFlake(ctx, b.r * 1.7);
        } else if (b.kind === 'note') {
          ctx.lineWidth = 1.3;
          drawNote(ctx, b.r * 1.8);
        } else if (b.kind === 'petal') {
          drawPetal(ctx, b.r * 1.4, b.life * 5);
        } else if (b.kind === 'leaf') {
          ctx.lineWidth = 0.8;
          drawLeaf(ctx, b.r * 1.2, b.life * 4);
        } else if (b.kind === 'confetti') {
          ctx.rotate(b.life * 8);
          ctx.fillRect(-b.r, -b.r * 0.5, b.r * 2, b.r);
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, b.r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('seasonal-burst', onCustomBurst);
      window.removeEventListener('seasonal-easter-egg', onEasterEggEvent);
    };
  }, [activeKey, celebrationYear]);

  const triggerHiddenEasterEgg = (themeKey, x, y) => {
    const meta = EASTER_EGG_META[themeKey];
    if (!meta) return;
    if (themeKey === 'music') {
      playSeaChime();
    }
    window.dispatchEvent(
      new CustomEvent('seasonal-easter-egg', {
        detail: { theme: themeKey, x, y, year: celebrationYear }
      })
    );
    const quipText =
      themeKey === 'newyear' ? `Minuit ! Bonne année ${celebrationYear} !` : meta.quip;
    setEggQuip(quipText);
    setEggBoing(false);
    requestAnimationFrame(() => setEggBoing(true));
    if (timersRef.current.eggQuip) clearTimeout(timersRef.current.eggQuip);
    timersRef.current.eggQuip = setTimeout(() => setEggQuip(''), 2400);
  };

  const handleSpiderInteract = (side, e) => {
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    window.dispatchEvent(
      new CustomEvent('seasonal-burst', {
        detail: {
          x: rect.left + rect.width / 2,
          y: rect.bottom - 10,
          count: 14,
          colors: ['#c4b5fd', '#fdba74', '#ffffff']
        }
      })
    );
    setSpiderState((prev) => ({ ...prev, [side]: true }));
    const timerKey = side === 'leftZipped' ? 'left' : 'right';
    if (timersRef.current[timerKey]) clearTimeout(timersRef.current[timerKey]);
    timersRef.current[timerKey] = setTimeout(() => {
      setSpiderState((prev) => ({ ...prev, [side]: false }));
    }, 1800);

    // Secret Halloween combo : 3 clics sur les araignées déclenchent aussi l'essaim !
    if (e.type === 'click') {
      spiderClicksRef.current += 1;
      if (spiderClicksRef.current >= 3) {
        spiderClicksRef.current = 0;
        triggerHiddenEasterEgg('halloween', rect.left + rect.width / 2, rect.bottom);
      }
    }
  };

  const handleEggClick = (egg, e) => {
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    window.dispatchEvent(
      new CustomEvent('seasonal-burst', {
        detail: {
          x: rect.left + rect.width / 2,
          y: rect.top + rect.height / 2,
          count: 18,
          colors: [egg.primary, egg.accent, '#ffffff']
        }
      })
    );
    setPoppedEggs((prev) => {
      const next = { ...prev, [egg.id]: !prev[egg.id] };
      if (CORNER_EGGS.every((item) => next[item.id])) {
        triggerHiddenEasterEgg('easter', rect.left + rect.width / 2, rect.top);
      }
      return next;
    });
  };

  const handleBunnyClick = (bunny, e) => {
    e.stopPropagation();
    const bp = bunnyPhysicsRef.current.find((item) => item.id === bunny.id);
    let quipIndex = 0;
    if (bp) {
      bp.pauseFrames = 0;
      bp.boost = 1.65;
      bp.hopPhase = 0.22;
      quipIndex = ((bp.quipIdx ?? -1) + 1) % bunny.quips.length;
      bp.quipIdx = quipIndex;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    window.dispatchEvent(
      new CustomEvent('seasonal-burst', {
        detail: {
          x: rect.left + rect.width / 2,
          y: rect.top + rect.height / 2,
          count: 20,
          colors: [bunny.fur, bunny.innerEar, '#fde68a', '#ffffff']
        }
      })
    );
    const quip = bunny.quips[quipIndex];
    setBunnyQuips((prev) => ({ ...prev, [bunny.id]: quip }));
    setBoingingBunnies((prev) => ({ ...prev, [bunny.id]: false }));
    requestAnimationFrame(() =>
      setBoingingBunnies((prev) => ({ ...prev, [bunny.id]: true }))
    );
    if (timersRef.current.quips[bunny.id]) clearTimeout(timersRef.current.quips[bunny.id]);
    timersRef.current.quips[bunny.id] = setTimeout(() => {
      setBunnyQuips((prev) => ({ ...prev, [bunny.id]: '' }));
    }, 1450);
  };

  useEffect(() => {
    if (activeKey !== 'halloween') return undefined;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined;

    let timerId = null;
    const scheduleMove = () => {
      timerId = setTimeout(() => {
        setSpiderState((prev) => ({
          ...prev,
          leftDrop: Math.random() < 0.55 ? 28 + Math.floor(Math.random() * 54) : prev.leftDrop,
          rightDrop: Math.random() < 0.55 ? 36 + Math.floor(Math.random() * 62) : prev.rightDrop
        }));
        scheduleMove();
      }, 2800 + Math.floor(Math.random() * 3400));
    };
    scheduleMove();
    return () => {
      if (timerId) clearTimeout(timerId);
    };
  }, [activeKey]);

  if (!activeKey || activeKey === 'off' || activeKey === 'none') {
    return null;
  }

  const eggMeta = EASTER_EGG_META[activeKey];

  return (
    <>
      <canvas ref={canvasRef} className="seasonal-canvas" aria-hidden="true" />

      {/* ── OCTOBRE : ARAIGNÉES INTERACTIVES ANCRÉES SOUS LE HEADER ── */}
      {activeKey === 'halloween' && (
        <>
          {[
            { side: 'left', key: 'leftZipped', dropKey: 'leftDrop', pos: '46px', sway: '4.7s' },
            { side: 'right', key: 'rightZipped', dropKey: 'rightDrop', pos: '72px', sway: '6.2s' }
          ].map((sp) => {
            const zipped = spiderState[sp.key];
            const dropLen = spiderState[sp.dropKey];
            return (
              <button
                key={sp.side}
                type="button"
                aria-label="Araignée interactive"
                onClick={(e) => handleSpiderInteract(sp.key, e)}
                onMouseEnter={(e) => handleSpiderInteract(sp.key, e)}
                className="seasonal-spider-interactive"
                style={{ [sp.side]: sp.pos, animationDuration: sp.sway }}
              >
                <div
                  className="seasonal-spider-thread"
                  style={{ height: zipped ? '10px' : `${dropLen}px` }}
                />
                <svg width="24" height="22" viewBox="0 0 32 30" fill="none">
                  <ellipse cx="16" cy="14" rx="5.2" ry="6.2" fill="#e2e8f0" fillOpacity="0.9" />
                  <circle cx="16" cy="21" r="3.2" fill="#ffffff" />
                  <circle cx="14.6" cy="21.4" r="0.95" fill="#090a0d" />
                  <circle cx="17.4" cy="21.4" r="0.95" fill="#090a0d" />
                  <path d="M11 11 C6 7, 3 10, 2 14 M11 14 C5 14, 3 18, 3 22 M11 17 C7 20, 5 24, 6 27 M21 11 C26 7, 29 10, 30 14 M21 14 C27 14, 29 18, 29 22 M21 17 C25 20, 27 24, 26 27" stroke="rgba(255,255,255,0.8)" strokeWidth="1.5" strokeLinecap="round" />
                </svg>
              </button>
            );
          })}
        </>
      )}

      {/* ── PÂQUES : ŒUFS CLIQUABLES + 4 LAPINS CALMES ET DISTINCTS ── */}
      {activeKey === 'easter' && (
        <>
          {CORNER_EGGS.map((egg) => {
            const cracked = !!poppedEggs[egg.id];
            return (
              <button
                key={egg.id}
                type="button"
                aria-label="Œuf de Pâques"
                onClick={(e) => handleEggClick(egg, e)}
                className={`seasonal-egg-btn ${cracked ? 'is-popped' : ''}`}
                style={{ [egg.side]: egg.offset, '--egg-tilt': `${egg.tilt}deg` }}
              >
                <svg width="26" height="32" viewBox="0 0 28 36" fill="none">
                  <path
                    d="M14 2C8 2 3 13 3 22C3 29.5 7.8 34 14 34C20.2 34 25 29.5 25 22C25 13 20 2 14 2Z"
                    fill={egg.primary}
                    fillOpacity="0.88"
                    stroke="rgba(255,255,255,0.55)"
                    strokeWidth="1.2"
                  />
                  <path d="M4.5 19 Q9 16 14 19 T23.5 19" stroke={egg.accent} strokeWidth="2.1" strokeLinecap="round" fill="none" />
                  <circle cx="10" cy="25" r="1.6" fill={egg.accent} />
                  <circle cx="18" cy="25" r="1.6" fill={egg.accent} />
                  {cracked && (
                    <path d="M7 13 L11 16 L15 12 L19 16 L22 13" stroke="#111317" strokeWidth="1.6" strokeLinecap="round" fill="none" />
                  )}
                </svg>
              </button>
            );
          })}

          {BUNNY_ROSTER.map((bunny) => {
            const quip = bunnyQuips[bunny.id];
            const isBoing = !!boingingBunnies[bunny.id];
            return (
              <div
                key={bunny.id}
                ref={(el) => {
                  bunnyTracksRef.current[bunny.id] = el;
                }}
                className="seasonal-bunny-wrapper"
              >
                {quip && <div className="seasonal-bunny-quip">{quip}</div>}
                <button
                  type="button"
                  aria-label={`Lapin de Pâques ${bunny.id}`}
                  onClick={(e) => handleBunnyClick(bunny, e)}
                  onAnimationEnd={() =>
                    setBoingingBunnies((prev) => ({ ...prev, [bunny.id]: false }))
                  }
                  className={`seasonal-bunny-btn ${isBoing ? 'is-boinging' : ''}`}
                >
                  <span
                    ref={(el) => {
                      bunnyBtnsRef.current[bunny.id] = el;
                    }}
                    className="seasonal-bunny-sprite"
                  >
                    <svg width="42" height="42" viewBox="0 0 48 48" fill="none">
                      <circle cx="10" cy="31" r="4" fill={bunny.furShadow} />
                      <ellipse cx="22" cy="31" rx="10" ry="8.5" fill={bunny.fur} />
                      <circle cx="30" cy="22" r="6.8" fill={bunny.fur} />
                      {bunny.lopEar ? (
                        <>
                          <ellipse cx="26" cy="17.5" rx="2.7" ry="7.4" transform="rotate(-38 26 17.5)" fill={bunny.furShadow} />
                          <ellipse cx="32.5" cy="10.8" rx="2.5" ry="7.4" transform="rotate(14 32.5 10.8)" fill={bunny.fur} />
                          <ellipse cx="32.5" cy="11.3" rx="1.15" ry="4.6" transform="rotate(14 32.5 11.3)" fill={bunny.innerEar} />
                        </>
                      ) : (
                        <>
                          <ellipse cx="27.5" cy="10.5" rx="2.6" ry="7.5" transform="rotate(-10 27.5 10.5)" fill={bunny.fur} />
                          <ellipse cx="27.5" cy="11" rx="1.2" ry="4.8" transform="rotate(-10 27.5 11)" fill={bunny.innerEar} />
                          <ellipse cx="32.5" cy="10.5" rx="2.6" ry="7.5" transform="rotate(14 32.5 10.5)" fill={bunny.fur} />
                          <ellipse cx="32.5" cy="11" rx="1.2" ry="4.8" transform="rotate(14 32.5 11)" fill={bunny.innerEar} />
                        </>
                      )}
                      {bunny.bandana && (
                        <path d="M24 26 Q29 29 34 26 L30 31 Z" fill={bunny.bandana} />
                      )}
                      <circle cx="32.8" cy="21" r="1.35" fill="#111317" />
                      <circle cx="36.2" cy="22.8" r="1.25" fill={bunny.nose} />
                      <ellipse cx="18" cy="39" rx="4.2" ry="2.2" fill={bunny.furShadow} />
                      <ellipse cx="28" cy="39" rx="4.2" ry="2.2" fill={bunny.fur} />
                    </svg>
                  </span>
                </button>
              </div>
            );
          })}
        </>
      )}

      {/* ── EASTER EGG CAMOUFLÉ PROPRE À CHAQUE THÈME (SANS TOOLTIP) ── */}
      {eggMeta && (
        <div
          className={`seasonal-secret-wrap is-${eggMeta.hAlign} is-${eggMeta.vAlign}`}
          style={eggMeta.pos}
        >
          {eggQuip && <div className="seasonal-secret-quip">{eggQuip}</div>}
          <button
            type="button"
            aria-label={eggMeta.aria}
            onClick={(e) => {
              e.stopPropagation();
              const rect = e.currentTarget.getBoundingClientRect();
              triggerHiddenEasterEgg(activeKey, rect.left + rect.width / 2, rect.top + rect.height / 2);
            }}
            onAnimationEnd={() => setEggBoing(false)}
            className={`seasonal-secret-egg ${eggBoing ? 'is-boinging' : ''}`}
          >
            {renderEasterEggIcon(activeKey)}
          </button>
        </div>
      )}

      <style dangerouslySetInnerHTML={{ __html: `
        .seasonal-canvas {
          position: fixed;
          inset: 0;
          z-index: 40;
          pointer-events: none;
        }

        .seasonal-spider-interactive {
          position: fixed;
          top: 66px;
          z-index: 42;
          background: none;
          border: none;
          padding: 0 6px 6px;
          display: flex;
          flex-direction: column;
          align-items: center;
          cursor: pointer;
          pointer-events: auto;
          transform-origin: top center;
          animation: seasonalSpiderSway 4.8s ease-in-out infinite;
        }

        .seasonal-spider-thread {
          width: 1px;
          background: rgba(255, 255, 255, 0.36);
          transition: height 0.45s cubic-bezier(0.34, 1.56, 0.64, 1);
        }

        @keyframes seasonalSpiderSway {
          0%, 100% { transform: rotate(-3deg); }
          50% { transform: rotate(3.5deg); }
        }

        .seasonal-egg-btn {
          position: fixed;
          bottom: 14px;
          z-index: 42;
          background: none;
          border: none;
          padding: 2px;
          cursor: pointer;
          pointer-events: auto;
          transform: rotate(var(--egg-tilt, 0deg));
          transition: transform 0.32s var(--ease-spring);
          filter: drop-shadow(0 6px 14px rgba(0, 0, 0, 0.45));
        }

        .seasonal-egg-btn:hover {
          transform: translateY(-5px) scale(1.16) rotate(calc(var(--egg-tilt, 0deg) * -1));
        }

        .seasonal-egg-btn.is-popped {
          animation: goofyBoing 0.52s var(--ease-spring);
        }

        .seasonal-bunny-wrapper {
          position: fixed;
          left: 0;
          bottom: 6px;
          z-index: 42;
          pointer-events: none;
          will-change: transform;
        }

        .seasonal-bunny-btn {
          background: none;
          border: none;
          padding: 0;
          cursor: pointer;
          pointer-events: auto;
          filter: drop-shadow(0 6px 14px rgba(0, 0, 0, 0.55));
          transition: transform 0.25s var(--ease-spring);
        }

        .seasonal-bunny-sprite {
          display: inline-block;
          transform-origin: center bottom;
        }

        .seasonal-bunny-btn:hover {
          transform: scale(1.12);
        }

        .seasonal-bunny-btn.is-boinging {
          animation: goofyBoing 0.65s var(--ease-spring);
        }

        .seasonal-bunny-quip {
          position: absolute;
          bottom: 44px;
          left: 50%;
          transform: translateX(-50%);
          background: rgba(18, 20, 26, 0.92);
          border: 1px solid rgba(255, 255, 255, 0.24);
          color: #ffffff;
          font-size: 11px;
          font-weight: 600;
          padding: 4px 9px;
          border-radius: 999px;
          white-space: nowrap;
          animation: jellyModalPop 0.25s var(--ease-spring);
        }

        .seasonal-secret-wrap {
          position: fixed;
          z-index: 42;
          pointer-events: none;
          display: flex;
          flex-direction: column;
          align-items: center;
        }

        .seasonal-secret-egg {
          background: none;
          border: none;
          padding: 4px;
          cursor: pointer;
          pointer-events: auto;
          opacity: 0.11;
          transform: scale(0.84);
          filter: saturate(0.22) brightness(0.72);
          transition: opacity 0.35s ease, transform 0.35s var(--ease-spring), filter 0.35s ease;
        }

        .seasonal-secret-egg:hover {
          opacity: 0.96;
          transform: scale(1.16) rotate(-6deg);
          filter: saturate(1.15) brightness(1.08) drop-shadow(0 6px 16px rgba(255, 255, 255, 0.28));
        }

        .seasonal-secret-egg.is-boinging {
          opacity: 1;
          filter: saturate(1.2) brightness(1.15);
          animation: goofyBoing 0.62s var(--ease-spring);
        }

        .seasonal-secret-quip {
          position: absolute;
          background: rgba(14, 16, 22, 0.94);
          border: 1px solid rgba(255, 255, 255, 0.24);
          color: #ffffff;
          font-size: 11px;
          font-weight: 600;
          padding: 5px 11px;
          border-radius: 999px;
          white-space: nowrap;
          box-shadow: 0 10px 26px rgba(0, 0, 0, 0.6);
          animation: jellyModalPop 0.28s var(--ease-spring);
        }

        .seasonal-secret-wrap.is-bottom .seasonal-secret-quip {
          bottom: 34px;
        }

        .seasonal-secret-wrap.is-top .seasonal-secret-quip {
          top: 34px;
        }

        .seasonal-secret-wrap.is-right .seasonal-secret-quip {
          right: 0;
        }

        .seasonal-secret-wrap.is-left .seasonal-secret-quip {
          left: 0;
        }

        @media (prefers-reduced-motion: reduce) {
          .seasonal-canvas,
          .seasonal-spider-interactive,
          .seasonal-egg-btn,
          .seasonal-bunny-wrapper,
          .seasonal-secret-wrap {
            display: none;
          }
        }
      `}} />
    </>
  );
};

export default SeasonalOverlay;
