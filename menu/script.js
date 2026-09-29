import { playSound, playMusic, stopMusic } from '../game/audio/sound.js';
import { mountNavbarPlayerProfile, updatePlayerUsernameElements } from '../ui/player_profile.js';
import { listWorldSaves, getActiveWorld, setActiveWorld } from '../game/world/world_saves.js';
import { ACHIEVEMENTS, JOURNEY_TRACKS, getLevelState } from '../game/progression/achievements.js';

const SETTINGS_KEY = 'minecraftSettings';
const PROGRESSION_PREFIX = 'projectMinecraft.progression.v1.';
const FOV_60_MIGRATION_KEY = 'projectMinecraft.settings.fov60DefaultV3';
const AA_OFF_MIGRATION_KEY = 'projectMinecraft.settings.aaOffMigrated';
const RENDER_40_MIGRATION_KEY = 'projectMinecraft.settings.render40DefaultV1';

const DEFAULT_SETTINGS = {
    fov: 60,
    musicVolume: 35,
    soundVolume: 100,
    sensitivity: 50,
    graphics: 'Fancy',
    renderDistance: 40,
    brightness: 50,
    clouds: true,
    stars: true,
    shadows: true,
    shadowQuality: 'Auto',
    ambientOcclusion: true,
    bloom: true,
    antiAliasing: 'Off',
    localLights: 'Auto',
    weather: true,
    viewBobbing: true,
    smoothLighting: true,
    particles: 'All',
    vsync: false
};

const state = {
    currentPage: 'home',
    catalogLoaded: false,
    catalogLoading: false,
    toastTimer: null,
    musicStarted: false,
    musicEnabled: true,
    currentTrack: JOURNEY_TRACKS[0]?.id || 'beginnings'
};

function navigateWithLoader(url, title = 'CARREGANDO') {
    if (!url) return;
    stopMusic();
    if (window.ProjectMinecraftLoader?.navigate) {
        window.ProjectMinecraftLoader.navigate(url, {
            title,
            subtitle: '',
            delay: 520
        });
        return;
    }
    window.location.href = url;
}

function showToast(title, message) {
    const toast = document.getElementById('toast');
    const titleElement = document.getElementById('toast-title');
    const textElement = document.getElementById('toast-text');
    if (!toast) return;
    if (titleElement) titleElement.textContent = title;
    if (textElement) textElement.textContent = message;
    toast.classList.add('show');
    clearTimeout(state.toastTimer);
    state.toastTimer = window.setTimeout(() => toast.classList.remove('show'), 2400);
}

async function loadAvatarCatalog() {
    if (state.catalogLoaded || state.catalogLoading) return;
    state.catalogLoading = true;
    try {
        await import('./avatar_catalog.js');
        state.catalogLoaded = true;
    }
    catch (error) {
        console.error('[Menu] Falha ao carregar catálogo:', error);
        showToast('PERSONAGEM', 'Não foi possível carregar as skins.');
    }
    finally {
        state.catalogLoading = false;
    }
}

function pageLabel(page) {
    return ({ home: 'INÍCIO', journey: 'JORNADA', avatar: 'PERSONAGEM', settings: 'CONFIGURAÇÕES' })[page] || 'PROJECT MINECRAFT';
}

async function showPage(page) {
    const target = document.querySelector(`.aaa-page[data-page="${page}"]`);
    if (!target) return;
    state.currentPage = page;
    document.querySelectorAll('.aaa-page').forEach(element => element.classList.toggle('active', element === target));
    document.querySelectorAll('[data-page-target]').forEach(button => button.classList.toggle('active', button.dataset.pageTarget === page));
    if (page === 'avatar') await loadAvatarCatalog();
    if (page === 'journey') renderJourney();
    if (page === 'settings') syncSettingsUi();
}

function getProgressionState() {
    const worlds = listWorldSaves();
    const active = getActiveWorld() || worlds[0] || null;
    if (!active?.id) return { xp: 0, unlocked: {}, stats: {} };
    try {
        return JSON.parse(localStorage.getItem(`${PROGRESSION_PREFIX}${active.id}`) || '{}') || {};
    }
    catch {
        return { xp: 0, unlocked: {}, stats: {} };
    }
}

function updateHomeMeta() {
    const worlds = listWorldSaves();
    const active = getActiveWorld() || worlds[0] || null;
    const subtitle = document.getElementById('continue-subtitle');
    const worldCount = document.getElementById('world-count-label');
    if (subtitle) subtitle.textContent = active ? `${active.worldName || 'Mundo'} • ${String(active.gameMode || 'survival').toUpperCase()}` : 'Começar sua primeira jornada';
    if (worldCount) worldCount.textContent = worlds.length ? `${worlds.length} mundo${worlds.length === 1 ? '' : 's'} salvo${worlds.length === 1 ? '' : 's'}` : 'Nenhum mundo salvo ainda';

    const progression = getProgressionState();
    const levelState = getLevelState(Number(progression.xp) || 0);
    const unlockedCount = ACHIEVEMENTS.filter(item => progression.unlocked?.[item.id]).length;
    const level = document.getElementById('home-player-level');
    const achievements = document.getElementById('home-achievement-count');
    if (level) level.textContent = String(levelState.level);
    if (achievements) achievements.textContent = `${unlockedCount}/${ACHIEVEMENTS.length}`;
}

function runHomeAction(action) {
    const worlds = listWorldSaves();
    const active = getActiveWorld() || worlds[0] || null;
    if (action === 'continue') {
        if (active?.id) {
            setActiveWorld(active.id);
            navigateWithLoader(`../game/game.html?world=${encodeURIComponent(active.id)}`, 'CARREGANDO MUNDO');
        }
        else {
            navigateWithLoader('../create_world/index.html?scope=single', 'CRIANDO NOVO MUNDO');
        }
        return;
    }
    if (action === 'new-world') {
        navigateWithLoader('../create_world/index.html?scope=single', 'CRIANDO NOVO MUNDO');
        return;
    }
    if (action === 'load-world') {
        navigateWithLoader('../sandbox/index.html?screen=single', 'ABRINDO SEUS MUNDOS');
        return;
    }
    if (action === 'multiplayer') {
        navigateWithLoader('../sandbox/index.html?screen=multiplayer', 'ABRINDO MULTIPLAYER');
        return;
    }
    if (action === 'craft-blast') {
        navigateWithLoader('../craft_blast/index.html', 'ABRINDO CRAFT BLAST');
    }
}

function renderJourney() {
    const progression = getProgressionState();
    const unlocked = progression.unlocked || {};
    const totalUnlocked = ACHIEVEMENTS.filter(item => unlocked[item.id]).length;
    const percent = ACHIEVEMENTS.length ? Math.round((totalUnlocked / ACHIEVEMENTS.length) * 100) : 0;
    const levelState = getLevelState(Number(progression.xp) || 0);

    const percentElement = document.getElementById('journey-percent');
    const fill = document.getElementById('journey-progress-fill');
    const level = document.getElementById('journey-level');
    const xp = document.getElementById('journey-xp');
    if (percentElement) percentElement.textContent = `${percent}%`;
    if (fill) fill.style.width = `${percent}%`;
    if (level) level.textContent = String(levelState.level);
    if (xp) xp.textContent = `${Number(progression.xp) || 0} XP`;

    const sidebar = document.getElementById('journey-track-list');
    if (sidebar) {
        sidebar.innerHTML = '';
        JOURNEY_TRACKS.forEach((track, index) => {
            const done = track.achievements.filter(id => unlocked[id]).length;
            const button = document.createElement('button');
            button.type = 'button';
            button.className = `journey-track-button${track.id === state.currentTrack ? ' active' : ''}`;
            button.innerHTML = `<span class="track-number">0${index + 1}</span><span><strong>${track.title}</strong><small>${track.subtitle}</small></span><em>${done}/${track.achievements.length}</em>`;
            button.addEventListener('click', () => {
                state.currentTrack = track.id;
                renderJourney();
                playUiClick();
            });
            sidebar.appendChild(button);
        });
    }

    const track = JOURNEY_TRACKS.find(item => item.id === state.currentTrack) || JOURNEY_TRACKS[0];
    if (!track) return;
    const featureKicker = document.getElementById('journey-feature-kicker');
    const featureTitle = document.getElementById('journey-feature-title');
    const featureSubtitle = document.getElementById('journey-feature-subtitle');
    if (featureKicker) featureKicker.textContent = 'TRILHA DE CONQUISTAS';
    if (featureTitle) featureTitle.textContent = track.title;
    if (featureSubtitle) featureSubtitle.textContent = track.subtitle;

    const grid = document.getElementById('achievement-grid');
    if (!grid) return;
    grid.innerHTML = '';
    for (const id of track.achievements) {
        const achievement = ACHIEVEMENTS.find(item => item.id === id);
        if (!achievement) continue;
        const isUnlocked = Boolean(unlocked[id]);
        const card = document.createElement('article');
        card.className = `achievement-card${isUnlocked ? ' unlocked' : ''}`;
        card.innerHTML = `
            <div class="achievement-art"><img src="${achievement.icon}" alt="" draggable="false"></div>
            <span class="achievement-status">${isUnlocked ? 'CONQUISTA DESBLOQUEADA' : 'AINDA NÃO DESBLOQUEADA'}</span>
            <h4>${achievement.title}</h4>
            <p>${achievement.description}</p>
            <footer><span>${isUnlocked ? 'CONCLUÍDA' : 'EM PROGRESSO'}</span><strong>+${achievement.xp} XP</strong></footer>
        `;
        grid.appendChild(card);
    }
}

function loadSettings() {
    try {
        const raw = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') || {};

        if (localStorage.getItem(FOV_60_MIGRATION_KEY) !== '1') {
            const legacyFov = Number(raw.fov);
            if (!Number.isFinite(legacyFov) || [40, 75].includes(legacyFov)) raw.fov = 60;
            localStorage.setItem(FOV_60_MIGRATION_KEY, '1');
        }

        if (localStorage.getItem(RENDER_40_MIGRATION_KEY) !== '1') {
            const legacyRenderDistance = Number(raw.renderDistance);
            if (!Number.isFinite(legacyRenderDistance) || legacyRenderDistance === 12) raw.renderDistance = 40;
            localStorage.setItem(RENDER_40_MIGRATION_KEY, '1');
        }

        if (
            localStorage.getItem(AA_OFF_MIGRATION_KEY) !== '1' &&
            (raw.antiAliasing == null || raw.antiAliasing === true || raw.antiAliasing === '4x')
        ) {
            raw.antiAliasing = 'Off';
            localStorage.setItem(AA_OFF_MIGRATION_KEY, '1');
        }

        const settings = { ...DEFAULT_SETTINGS, ...raw };
        settings.fov = Math.max(30, Math.min(120, Number(settings.fov) || 60));
        { const value = Number(settings.sensitivity); settings.sensitivity = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 50)); }
        settings.renderDistance = Math.max(4, Math.min(50, Math.round(Number(settings.renderDistance) || 40)));
        { const value = Number(settings.brightness); settings.brightness = Math.max(0, Math.min(100, Math.round(Number.isFinite(value) ? value : 50))); }
        { const value = Number(settings.musicVolume); settings.musicVolume = Math.max(0, Math.min(100, Math.round(Number.isFinite(value) ? value : 35))); }
        { const value = Number(settings.soundVolume); settings.soundVolume = Math.max(0, Math.min(100, Math.round(Number.isFinite(value) ? value : 100))); }

        if (!['Fast', 'Fancy'].includes(settings.graphics)) settings.graphics = 'Fancy';
        if (!['Auto', 'Low', 'High', 'Ultra'].includes(settings.shadowQuality)) settings.shadowQuality = 'Auto';
        if (!['Off', '2x', '4x', '8x', '16x'].includes(settings.antiAliasing)) settings.antiAliasing = 'Off';
        if (!['Auto', 'Low', 'High', 'Ultra'].includes(settings.localLights)) settings.localLights = 'Auto';
        if (!['All', 'Decreased', 'Minimal'].includes(settings.particles)) settings.particles = 'All';

        localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
        return settings;
    }
    catch {
        return { ...DEFAULT_SETTINGS };
    }
}

function saveSettings(settings) {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    window.dispatchEvent(new CustomEvent('minecraft-settings-change', { detail: { ...settings } }));
    window.dispatchEvent(new CustomEvent('minecraft-settings-changed', { detail: { ...settings } }));
}

function bindRange(id, key, suffix = '') {
    const input = document.getElementById(id);
    const output = document.getElementById(`${id}-value`);
    if (!input) return;
    const settings = loadSettings();
    input.value = settings[key];
    if (output) output.textContent = `${settings[key]}${suffix}`;
    input.addEventListener('input', () => {
        const next = loadSettings();
        next[key] = Number(input.value);
        saveSettings(next);
        if (output) output.textContent = `${input.value}${suffix}`;
    });
}

function bindCheckbox(id, key, transform = value => value) {
    const input = document.getElementById(id);
    if (!input) return;
    const settings = loadSettings();
    input.checked = Boolean(transform(settings[key]));
    input.addEventListener('change', () => {
        const next = loadSettings();
        next[key] = input.checked;
        saveSettings(next);
    });
}

function bindSelect(id, key) {
    const input = document.getElementById(id);
    if (!input) return;
    const settings = loadSettings();
    input.value = settings[key];
    input.addEventListener('change', () => {
        const next = loadSettings();
        next[key] = input.value;
        saveSettings(next);
    });
}

function initializeSettingsControls() {
    bindSelect('setting-graphics', 'graphics');
    bindSelect('setting-shadow-quality', 'shadowQuality');
    bindSelect('setting-anti-aliasing', 'antiAliasing');
    bindSelect('setting-local-lights', 'localLights');
    bindSelect('setting-particles', 'particles');

    bindRange('setting-fov', 'fov');
    bindRange('setting-sensitivity', 'sensitivity', '%');
    bindRange('setting-render-distance', 'renderDistance');
    bindRange('setting-brightness', 'brightness', '%');
    bindRange('setting-music', 'musicVolume', '%');
    bindRange('setting-sound', 'soundVolume', '%');

    bindCheckbox('setting-vsync', 'vsync');
    bindCheckbox('setting-bloom', 'bloom');
    bindCheckbox('setting-ao', 'ambientOcclusion');
    bindCheckbox('setting-clouds', 'clouds');
    bindCheckbox('setting-stars', 'stars');
    bindCheckbox('setting-shadows', 'shadows');
    bindCheckbox('setting-weather', 'weather');
    bindCheckbox('setting-smooth-lighting', 'smoothLighting');
    bindCheckbox('setting-view-bobbing', 'viewBobbing');
}

function syncSettingsUi() {
    const settings = loadSettings();
    const pairs = [
        ['setting-graphics', settings.graphics],
        ['setting-shadow-quality', settings.shadowQuality],
        ['setting-anti-aliasing', settings.antiAliasing],
        ['setting-local-lights', settings.localLights],
        ['setting-particles', settings.particles],
        ['setting-fov', settings.fov],
        ['setting-sensitivity', settings.sensitivity],
        ['setting-render-distance', settings.renderDistance],
        ['setting-brightness', settings.brightness],
        ['setting-music', settings.musicVolume],
        ['setting-sound', settings.soundVolume]
    ];
    pairs.forEach(([id, value]) => {
        const el = document.getElementById(id);
        if (el) el.value = value;
    });

    const outputs = {
        'setting-fov-value': settings.fov,
        'setting-sensitivity-value': `${settings.sensitivity}%`,
        'setting-render-distance-value': settings.renderDistance,
        'setting-brightness-value': `${settings.brightness}%`,
        'setting-music-value': `${settings.musicVolume}%`,
        'setting-sound-value': `${settings.soundVolume}%`
    };
    Object.entries(outputs).forEach(([id, value]) => {
        const el = document.getElementById(id);
        if (el) el.textContent = value;
    });

    const checks = {
        'setting-vsync': settings.vsync,
        'setting-bloom': settings.bloom,
        'setting-ao': settings.ambientOcclusion,
        'setting-clouds': settings.clouds,
        'setting-stars': settings.stars,
        'setting-shadows': settings.shadows,
        'setting-weather': settings.weather,
        'setting-smooth-lighting': settings.smoothLighting,
        'setting-view-bobbing': settings.viewBobbing
    };
    Object.entries(checks).forEach(([id, value]) => {
        const el = document.getElementById(id);
        if (el) el.checked = Boolean(value);
    });
}

function playUiHover() {
    playSound('ui', 'click', { volume: .10, pitch: 1.3 });
}
function playUiClick() {
    playSound('ui', 'clickStereo', { volume: .22, pitch: 1 });
}

function startMenuMusic() {
    if (state.musicStarted || !state.musicEnabled) return;
    state.musicStarted = true;
    playMusic('menu', { volume: .58, loop: false });
}

function setupAudio() {
    window.addEventListener('pointerdown', startMenuMusic, { once: true, passive: true });
    window.addEventListener('keydown', startMenuMusic, { once: true });
    document.querySelectorAll('button, select, input[type="range"]').forEach(element => {
        element.addEventListener('pointerenter', playUiHover);
        if (element.tagName === 'BUTTON') element.addEventListener('click', playUiClick);
    });
    window.addEventListener('pagehide', stopMusic, { once: true });
}

function setupLocker() {
    const overlay = document.getElementById('locker-overlay');
    const close = () => overlay?.classList.remove('open');
    document.getElementById('customize-button')?.addEventListener('click', () => overlay?.classList.add('open'));
    document.getElementById('open-locker-button')?.addEventListener('click', () => overlay?.classList.add('open'));
    document.getElementById('close-locker')?.addEventListener('click', close);
    overlay?.addEventListener('click', event => { if (event.target === overlay) close(); });
    window.addEventListener('project-minecraft-avatar-selected', event => {
        showToast('PERSONAGEM EQUIPADO', `${event.detail?.name || 'Skin'} agora é seu personagem.`);
        updatePlayerUsernameElements();
    });
    return close;
}

function initialize() {
    const profile = document.getElementById('profile-button');
    if (profile) mountNavbarPlayerProfile(profile);
    updatePlayerUsernameElements();
    updateHomeMeta();
    initializeSettingsControls();
    renderJourney();

    document.querySelectorAll('[data-page-target]').forEach(button => button.addEventListener('click', event => {
        event.preventDefault();
        showPage(button.dataset.pageTarget);
    }));
    document.querySelectorAll('[data-action]').forEach(button => button.addEventListener('click', event => {
        event.preventDefault();
        runHomeAction(button.dataset.action);
    }));

    document.querySelectorAll('[data-settings-tab]').forEach(button => button.addEventListener('click', () => {
        const tab = button.dataset.settingsTab;
        document.querySelectorAll('[data-settings-tab]').forEach(item => item.classList.toggle('active', item === button));
        document.querySelectorAll('[data-settings-panel]').forEach(panel => panel.classList.toggle('active', panel.dataset.settingsPanel === tab));
    }));

    document.getElementById('reset-settings-button')?.addEventListener('click', () => {
        saveSettings({ ...DEFAULT_SETTINGS });
        syncSettingsUi();
        showToast('CONFIGURAÇÕES', 'Configurações restauradas para o padrão.');
    });

    const closeLocker = setupLocker();
    setupAudio();

    document.addEventListener('keydown', event => {
        if (event.key !== 'Escape') return;
        const overlay = document.getElementById('locker-overlay');
        if (overlay?.classList.contains('open')) {
            closeLocker();
            return;
        }
        if (state.currentPage !== 'home') showPage('home');
    });

    window.addEventListener('storage', () => {
        updateHomeMeta();
        if (state.currentPage === 'journey') renderJourney();
    });

    showPage('home');
    console.info('[Menu] Interface AAA carregada.');
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initialize, { once: true });
}
else {
    initialize();
}
