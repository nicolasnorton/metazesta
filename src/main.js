import './styles/main.css';
import { createHeroRenderer } from './scene/heroRenderer.js';
import { createExhibitsRenderer } from './scene/exhibitsRenderer.js';
import { LIGHTING_PRESETS, WEATHER_PRESETS } from './scene/weather.js';

const PLATES = {
  '057': {
    num: '057',
    title: 'RYUJIN',
    img: './assets/plate-057-ryujin.png',
    desc: 'Walker 057, the Rain-Line Drifter. Built around a crimson rangefinder and a quick-parting waxed duster, he spent four winters patrolling the dead relay corridor without missing a single handoff.',
  },
  '064': {
    num: '064',
    title: 'ARGENT SPUR',
    img: './assets/plate-064-argent-moult.png',
    desc: 'Recovered upright at Marker 19 after eighteen months of radio blackout. Salt-scoured titanium ribs wrap a bare steel spine—stripped of its coat in a canyon blowout, still holding its stance.',
  },
  '078': {
    num: '078',
    title: 'CINDER VEIL',
    img: './assets/plate-078-cinder-bloom.png',
    desc: 'Tested along the glass-slag basins south of Meridian. Matte obsidian plates vent kiln-grade heat across scarlet thermal channels while crosswind grit burns off the shoulders.',
  },
};
const PLATE_ORDER = ['057', '064', '078'];

const WEATHER_ICONS = {
  rain: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 15h11a4 4 0 0 0 .6-7.95A5.5 5.5 0 0 0 7.4 6.1 3.8 3.8 0 0 0 6.5 15z"/><path d="M8.5 18l-1 3M12.5 18l-1 3M16.5 18l-1 3"/></svg>`,
  snow: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M12 2v20M4.9 6l14.2 12M19.1 6L4.9 18"/></svg>`,
  sandstorm: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8h13a2.5 2.5 0 1 0-2.5-2.5"/><path d="M2 12h16a2.5 2.5 0 1 1-2.5 2.5"/><path d="M4 16h9"/><circle cx="19.5" cy="7.5" r="0.9" fill="currentColor" stroke="none"/><circle cx="16.5" cy="18.5" r="0.9" fill="currentColor" stroke="none"/><circle cx="20.5" cy="15.5" r="0.8" fill="currentColor" stroke="none"/></svg>`,
  clear: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M4 9h12a2.5 2.5 0 1 0-2.5-2.5M3 13h16a2.5 2.5 0 1 1-2.5 2.5M5 17h9"/></svg>`,
};

// DOM Elements
const coverEl = document.getElementById('cover');
const portraitCanvas = coverEl.querySelector('.portrait-gl');
const exhibitCanvas = document.querySelector('.exhibit-gl');

const navEl = coverEl.querySelector('.nav');
const plateToolsEl = coverEl.querySelector('.plate-tools');
const conditionsTrigger = coverEl.querySelector('.conditions-trigger');
const popoverEl = document.getElementById('conditions-popover');
const tiles = Array.from(popoverEl.querySelectorAll('.picker-tile'));
const condLabelEl = document.getElementById('cond-label');
const condIconEl = document.getElementById('cond-icon');
const framingBtn = coverEl.querySelector('.framing');
const framingLabel = framingBtn.querySelector('.framing-label');
const scanHitBtn = coverEl.querySelector('.scan-hit');

let currentTimeKey = 'afternoon';
let currentWeatherKey = 'rain';
let pickerOpen = false;

// Initialize Hero Renderer (WebGL + optical glass + impacts + projection)
const hero = createHeroRenderer(
  coverEl,
  portraitCanvas,
  {
    nav: navEl,
    plateTools: plateToolsEl,
    conditionsTrigger,
    framingBtn,
    popover: popoverEl,
    tiles,
    scanHit: scanHitBtn,
  },
  ({ scanActive, pickerOpen: isPicker, fullFigure }) => {
    coverEl.dataset.scanActive = scanActive ? 'true' : 'false';
    coverEl.dataset.pickerOpen = isPicker ? 'true' : 'false';
    coverEl.dataset.framing = fullFigure ? 'full' : 'portrait';
  }
);

if (!hero) {
  document.documentElement.classList.add('no-webgl');
}

// Initialize Continuous Chapter Exhibits Renderer
const exhibits = createExhibitsRenderer(exhibitCanvas, {
  story: document.getElementById('story'),
  witnesses: document.getElementById('witnesses'),
  open: document.getElementById('open'),
});

// --- Lighting & Weather Popover Interactions ---
function syncConditionsUI() {
  const tLabel = LIGHTING_PRESETS[currentTimeKey]?.label ?? 'Afternoon';
  const wLabel = WEATHER_PRESETS[currentWeatherKey]?.label ?? 'Rain';
  condLabelEl.textContent = `${tLabel} · ${wLabel}`;
  condIconEl.innerHTML = WEATHER_ICONS[currentWeatherKey] || WEATHER_ICONS.rain;
  coverEl.dataset.theme = LIGHTING_PRESETS[currentTimeKey]?.isDark ? 'dark' : 'light';
  coverEl.dataset.lighting = currentTimeKey;

  tiles.forEach((tile) => {
    const selected =
      (tile.dataset.time && tile.dataset.time === currentTimeKey) ||
      (tile.dataset.weather && tile.dataset.weather === currentWeatherKey);
    tile.classList.toggle('is-selected', Boolean(selected));
    tile.setAttribute('aria-checked', selected ? 'true' : 'false');
  });
}

function setPickerOpen(next) {
  pickerOpen = Boolean(next);
  popoverEl.hidden = !pickerOpen;
  conditionsTrigger.setAttribute('aria-expanded', String(pickerOpen));
  coverEl.dataset.pickerOpen = pickerOpen ? 'true' : 'false';
  hero?.setPickerOpen(pickerOpen);
}

conditionsTrigger.addEventListener('click', (e) => {
  e.stopPropagation();
  setPickerOpen(!pickerOpen);
});

tiles.forEach((tile) => {
  tile.addEventListener('click', () => {
    if (tile.dataset.time) {
      currentTimeKey = tile.dataset.time;
      hero?.setTimeOfDay(currentTimeKey);
    } else if (tile.dataset.weather) {
      currentWeatherKey = tile.dataset.weather;
      hero?.setWeather(currentWeatherKey);
    }
    syncConditionsUI();
    requestAnimationFrame(() => hero?.remeasure());
  });
});

document.addEventListener('pointerdown', (e) => {
  if (!pickerOpen) return;
  if (!e.target.closest('.conditions-wrap')) {
    setPickerOpen(false);
  }
});

// --- Framing Toggle (Portrait <-> Full Figure) ---
function toggleFraming() {
  const isFull = hero ? hero.toggleFraming() : coverEl.dataset.framing !== 'full';
  framingBtn.setAttribute('aria-pressed', String(isFull));
  framingLabel.textContent = isFull ? 'Portrait' : 'Full figure';
  coverEl.dataset.framing = isFull ? 'full' : 'portrait';
  requestAnimationFrame(() => hero?.remeasure());
}

framingBtn.addEventListener('click', toggleFraming);

if (new URLSearchParams(window.location.search).get('framing') === 'full') {
  toggleFraming();
}

// --- Keyboard Shortcuts (S = Scan, Enter on Cover = Framing, Arrows = Rotate, Esc = Close) ---
document.addEventListener('keydown', (e) => {
  if (e.target.matches('input, textarea')) return;

  if (e.key === 'Escape') {
    if (pickerOpen) setPickerOpen(false);
    return;
  }

  if (e.key === 's' || e.key === 'S') {
    if (pickerOpen) setPickerOpen(false);
    hero?.requestScan();
  } else if (e.key === 'ArrowLeft') {
    hero?.nudgeAzimuth(-0.14);
  } else if (e.key === 'ArrowRight') {
    hero?.nudgeAzimuth(0.14);
  } else if (e.key === 'Enter' && document.activeElement === document.body) {
    toggleFraming();
  }
});

// --- Active Nav Highlight on Scroll ---
const navLinks = Array.from(navEl.querySelectorAll('a'));
const observedSections = ['cover', 'practice', 'archive'].map((id) => document.getElementById(id));
const navObserver = new IntersectionObserver(
  (entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting) {
        const id = entry.target.id;
        navLinks.forEach((a) => a.classList.toggle('is-active', a.dataset.nav === id));
      }
    }
  },
  { threshold: 0.35 }
);
observedSections.forEach((sec) => sec && navObserver.observe(sec));

// --- Witness Prism Toggle ---
const prismToggleBtn = document.getElementById('prism-toggle');
prismToggleBtn.addEventListener('click', () => {
  const next = !(exhibits?.isPrismSeparated() ?? false);
  exhibits?.setPrismSeparated(next);
  prismToggleBtn.setAttribute('aria-pressed', String(next));
  prismToggleBtn.querySelector('span').textContent = next ? 'Reassemble prism' : 'Separate prism';
});

// --- Material Notes Scroll-Driven Progressive Reveal ---
const noteRows = Array.from(document.querySelectorAll('[data-reveal]'));
function updateMaterialNotesReveal() {
  const vh = window.innerHeight;
  noteRows.forEach((row, idx) => {
    const r = row.getBoundingClientRect();
    const prog = Math.min(1, Math.max(0.32, (vh * 0.92 - r.top) / (vh * 0.35) - idx * 0.08));
    row.style.opacity = String(prog);
  });
}
window.addEventListener('scroll', updateMaterialNotesReveal, { passive: true });
updateMaterialNotesReveal();

// --- Specimen Lightbox Modal ---
const specimenModal = document.getElementById('specimen-modal');
const specimenImg = document.getElementById('specimen-img');
const specimenMeta = document.getElementById('specimen-meta');
const specimenTitle = document.getElementById('specimen-title');
const specimenDesc = document.getElementById('specimen-desc');
let activePlateId = '057';

function openPlate(id) {
  const plate = PLATES[id] || PLATES['057'];
  activePlateId = plate.num;
  specimenImg.src = plate.img;
  specimenImg.alt = `Plate ${plate.num} — ${plate.title}`;
  specimenMeta.textContent = `PLATE ${plate.num}  /  DOSSIER 07`;
  specimenTitle.textContent = plate.title;
  specimenDesc.textContent = plate.desc;
  if (!specimenModal.open) {
    specimenModal.showModal();
  }
}

document.querySelectorAll('[data-plate]').forEach((el) => {
  el.addEventListener('click', () => openPlate(el.dataset.plate));
});

document.getElementById('specimen-prev').addEventListener('click', () => {
  const idx = PLATE_ORDER.indexOf(activePlateId);
  openPlate(PLATE_ORDER[(idx - 1 + PLATE_ORDER.length) % PLATE_ORDER.length]);
});

document.getElementById('specimen-next').addEventListener('click', () => {
  const idx = PLATE_ORDER.indexOf(activePlateId);
  openPlate(PLATE_ORDER[(idx + 1) % PLATE_ORDER.length]);
});

// --- Project Brief Modal ---
const briefModal = document.getElementById('brief-modal');
const briefForm = document.getElementById('brief-form');

document.getElementById('open-brief-btn').addEventListener('click', () => {
  briefModal.showModal();
});

briefForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const data = new FormData(briefForm);
  const name = (data.get('projectName') || 'Untitled').toString().trim();
  const details = (data.get('details') || '').toString().trim();
  const content = [
    'METAZESTA FRONTIER LAB — MISSION BRIEF',
    '======================================',
    `Project Name: ${name}`,
    `Generated: ${new Date().toISOString()}`,
    '',
    'Scope / Notes:',
    details,
  ].join('\n');

  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-metazesta-brief.txt`;
  a.click();
  URL.revokeObjectURL(url);
  briefModal.close();
});

// Shared Modal Close & Backdrop Dismissal
document.querySelectorAll('[data-close-modal]').forEach((btn) => {
  btn.addEventListener('click', () => btn.closest('dialog')?.close());
});

[specimenModal, briefModal].forEach((dlg) => {
  dlg.addEventListener('click', (e) => {
    if (e.target === dlg) dlg.close();
  });
});

syncConditionsUI();
