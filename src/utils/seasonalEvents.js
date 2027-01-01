export function getEasterSunday(year) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31) - 1;
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month, day);
}

export function getActiveSeasonalEvent(now = new Date()) {
  const year = now.getFullYear();
  const month = now.getMonth();
  const day = now.getDate();

  const todayMid = new Date(year, month, day).getTime();
  const easterMid = getEasterSunday(year).getTime();
  const diffDaysFromEaster = Math.round((todayMid - easterMid) / 86400000);

  // Tout le mois de décembre : Flocons
  if (month === 11) {
    return { key: 'christmas', label: 'Décembre (Hiver & Flocons)' };
  }

  // Tout le mois d'octobre : Toiles d'araignée & Halloween
  if (month === 9) {
    return { key: 'halloween', label: 'Octobre (Toiles & Araignées)' };
  }

  // 1er - 7 janvier : Nouvel An
  if (month === 0 && day <= 7) {
    return { key: 'newyear', label: 'Nouvel An (Feux & Étoiles)' };
  }

  // 10 - 16 février : Saint-Valentin
  if (month === 1 && day >= 10 && day <= 16) {
    return { key: 'valentine', label: 'Saint-Valentin (Cœurs)' };
  }

  // Carnaval / Mardi Gras (48 à 45 jours avant Pâques)
  if (diffDaysFromEaster >= -48 && diffDaysFromEaster <= -45) {
    return { key: 'carnival', label: 'Carnaval (Confettis)' };
  }

  // Pâques : du jeudi saint (-3j) au mercredi suivant (+3j)
  if (diffDaysFromEaster >= -3 && diffDaysFromEaster <= 3) {
    return { key: 'easter', label: 'Pâques (Œufs & Lapin)' };
  }

  // Printemps & Cerisiers (20 mars - 20 avril, hors Pâques)
  if ((month === 2 && day >= 20) || (month === 3 && day <= 20)) {
    return { key: 'spring', label: 'Printemps (Fleurs de cerisier)' };
  }

  // Fête de la Musique (19 - 23 juin)
  if (month === 5 && day >= 19 && day <= 23) {
    return { key: 'music', label: 'Fête de la Musique (Notes)' };
  }

  // Été & 14 Juillet (1er juillet - 20 août)
  if ((month === 6 && day >= 1) || (month === 7 && day <= 20)) {
    const isBastille = month === 6 && day >= 13 && day <= 15;
    return {
      key: isBastille ? 'bastille' : 'summer',
      label: isBastille ? '14 Juillet (Feux d’artifice)' : 'Été (Lucioles d’or)'
    };
  }

  // Automne (1er - 22 novembre)
  if (month === 10 && day <= 22) {
    return { key: 'autumn', label: 'Automne (Feuilles)' };
  }

  return { key: 'none', label: 'Aucun événement actif aujourd’hui' };
}
