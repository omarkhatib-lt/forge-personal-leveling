'use strict';

const AYAH_CACHE_KEY = 'forge_daily_ayah_v1';
const AYAH_REFERENCES = [
  '2:286', '2:152', '2:186', '3:139', '3:159', '3:173',
  '6:17', '8:46', '9:51', '10:62', '11:88', '12:87',
  '13:28', '14:7', '16:97', '17:80', '18:10', '20:114',
  '21:87', '25:74', '29:69', '33:41', '39:53', '40:60',
  '48:4', '50:16', '57:4', '64:11', '65:3', '94:5'
];

let dailyAyahState = {
  data: null,
  loading: false,
  error: ''
};

function dayOfYear(date = new Date()) {
  const start = new Date(date.getFullYear(), 0, 0);
  return Math.floor((date - start) / 86400000);
}

function dailyAyahReference() {
  return AYAH_REFERENCES[dayOfYear() % AYAH_REFERENCES.length];
}

function readAyahCache() {
  try {
    const raw = localStorage.getItem(AYAH_CACHE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (error) {
    return null;
  }
}

function hydrateDailyAyah() {
  if (dailyAyahState.data && dailyAyahState.data.cacheDate === todayKey()) return;
  const cache = readAyahCache();
  if (cache && cache.cacheDate === todayKey() && cache.data) {
    dailyAyahState.data = cache.data;
    dailyAyahState.error = '';
  }
}

async function ensureDailyAyah(force = false) {
  hydrateDailyAyah();
  if (!force && dailyAyahState.data) return dailyAyahState.data;
  if (dailyAyahState.loading) return null;

  dailyAyahState.loading = true;
  dailyAyahState.error = '';
  try {
    const reference = dailyAyahReference();
    const response = await fetch(`https://api.alquran.cloud/v1/ayah/${encodeURIComponent(reference)}/editions/quran-uthmani,en.sahih`, {
      cache: 'no-store'
    });
    if (!response.ok) throw new Error(`Ayah request failed (${response.status}).`);
    const json = await response.json();
    if (!json || json.code !== 200 || !Array.isArray(json.data)) throw new Error('Ayah response was empty.');
    const arabicEdition = json.data.find((item) => item.edition && item.edition.identifier === 'quran-uthmani') || json.data[0];
    const englishEdition = json.data.find((item) => item.edition && item.edition.identifier === 'en.sahih') || json.data[1] || json.data[0];
    const data = {
      reference,
      cacheDate: todayKey(),
      arabic: arabicEdition.text,
      english: englishEdition.text,
      surah: arabicEdition.surah ? arabicEdition.surah.englishName : '',
      surahArabic: arabicEdition.surah ? arabicEdition.surah.name : '',
      ayah: arabicEdition.numberInSurah
    };
    dailyAyahState.data = data;
    dailyAyahState.error = '';
    try {
      localStorage.setItem(AYAH_CACHE_KEY, JSON.stringify({ cacheDate: todayKey(), data }));
    } catch (error) {
      console.error('Could not cache daily ayah.', error);
    }
    if (currentView === 'deen') renderDeen();
    if (currentView === 'today') renderToday();
    return data;
  } catch (error) {
    console.error('Could not load daily ayah.', error);
    dailyAyahState.error = 'Could not load the daily ayah. Check your connection.';
    if (currentView === 'deen') renderDeen();
    if (currentView === 'today') renderToday();
    return null;
  } finally {
    dailyAyahState.loading = false;
  }
}

function dailyAyahCardHTML(compact = false) {
  hydrateDailyAyah();
  const ayah = dailyAyahState.data;
  if (!ayah) {
    if (!dailyAyahState.loading && !dailyAyahState.error) {
      setTimeout(() => ensureDailyAyah(), 0);
    }
    return `
      <section class="card ayah-card card-pad">
        <div class="section-head"><h3>Daily ayah</h3><p>${esc(dailyAyahState.error || (dailyAyahState.loading ? 'Loading...' : 'Reminder'))}</p></div>
        <p class="helper">A verse to keep Allah in front of you today.</p>
        <div class="deen-actions" style="margin-top:12px">
          <button class="btn btn-small btn-primary" type="button" data-action="ayah-load">Load ayah</button>
        </div>
      </section>
    `;
  }

  return `
    <section class="card ayah-card card-pad">
      <div class="section-head">
        <h3>Daily ayah</h3>
        <p>Remember</p>
      </div>
      <p class="ayah-arabic" dir="rtl" lang="ar">${esc(ayah.arabic)}</p>
      <p class="ayah-translation">${esc(ayah.english)}</p>
      <p class="ayah-ref">${esc(ayah.surah)} ${esc(ayah.ayah)}</p>
      <div class="deen-actions" style="margin-top:12px">
        <button class="btn btn-small btn-primary" type="button" data-action="ayah-wallpaper">Save lock screen</button>
        <button class="btn btn-small btn-ghost" type="button" data-action="ayah-refresh">Refresh</button>
      </div>
      ${compact ? '' : '<p class="helper" style="margin-top:9px">Phones do not let a website change the lock screen automatically. Save the image and set it as your wallpaper.</p>'}
    </section>
  `;
}

function wrapCanvasText(context, text, maxWidth) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  const lines = [];
  let line = '';
  words.forEach((word) => {
    const test = line ? `${line} ${word}` : word;
    if (context.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  });
  if (line) lines.push(line);
  return lines;
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

async function generateAyahWallpaper() {
  let ayah = dailyAyahState.data;
  if (!ayah) ayah = await ensureDailyAyah();
  if (!ayah) {
    notify('Daily ayah is not loaded yet.', 'red');
    return;
  }

  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1920;
  const context = canvas.getContext('2d');

  const background = context.createLinearGradient(0, 0, 0, 1920);
  background.addColorStop(0, '#07130d');
  background.addColorStop(0.55, '#0b1a12');
  background.addColorStop(1, '#10251b');
  context.fillStyle = background;
  context.fillRect(0, 0, 1080, 1920);

  context.fillStyle = 'rgba(70, 224, 177, 0.07)';
  context.beginPath();
  context.arc(900, 280, 310, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = 'rgba(201, 255, 77, 0.055)';
  context.beginPath();
  context.arc(150, 1560, 380, 0, Math.PI * 2);
  context.fill();

  context.strokeStyle = 'rgba(201, 255, 77, 0.22)';
  context.lineWidth = 2;
  context.beginPath();
  context.arc(540, 760, 420, Math.PI * 0.1, Math.PI * 0.9);
  context.stroke();
  context.beginPath();
  context.arc(540, 760, 455, Math.PI * 0.12, Math.PI * 0.88);
  context.stroke();

  context.textAlign = 'center';
  context.fillStyle = '#c9ff4d';
  context.font = '700 28px Inter, ui-sans-serif, system-ui, sans-serif';
  context.fillText('FORGE  /  DAILY AYAH', 540, 150);

  context.fillStyle = 'rgba(241, 246, 243, 0.94)';
  context.direction = 'rtl';
  context.font = '600 62px "Amiri", "Noto Naskh Arabic", "Traditional Arabic", "Geeza Pro", serif';
  const arabicLines = wrapCanvasText(context, ayah.arabic, 880);
  const arabicLineHeight = 92;
  const arabicBlockHeight = arabicLines.length * arabicLineHeight;
  let cursorY = Math.max(360, 640 - arabicBlockHeight / 2);
  arabicLines.forEach((line) => {
    context.fillText(line, 540, cursorY);
    cursorY += arabicLineHeight;
  });

  context.direction = 'ltr';
  context.fillStyle = 'rgba(201, 255, 77, 0.6)';
  context.fillRect(420, cursorY + 25, 240, 2);
  cursorY += 100;

  context.fillStyle = 'rgba(241, 246, 243, 0.86)';
  context.font = '400 34px Inter, ui-sans-serif, system-ui, sans-serif';
  const englishLines = wrapCanvasText(context, ayah.english, 850);
  englishLines.slice(0, 8).forEach((line) => {
    context.fillText(line, 540, cursorY);
    cursorY += 50;
  });

  context.fillStyle = '#c9ff4d';
  context.font = '700 26px Inter, ui-sans-serif, system-ui, sans-serif';
  context.fillText(`${ayah.surah} ${ayah.ayah}`, 540, 1710);

  context.fillStyle = 'rgba(143, 164, 154, 0.9)';
  context.font = '400 22px Inter, ui-sans-serif, system-ui, sans-serif';
  context.fillText('Remember Allah. Return to Him.', 540, 1775);

  canvas.toBlob((blob) => {
    if (!blob) {
      notify('Could not create the wallpaper.', 'red');
      return;
    }
    downloadBlob(blob, `forge-ayah-${todayKey()}.png`);
    notify('Lock screen image saved. Set it as your wallpaper.');
  }, 'image/png');
}
