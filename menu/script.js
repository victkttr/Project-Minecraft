import {
    playSound,
    playMusic,
    stopMusic,
    setMusicVolume,
    setSoundVolume,
    setMusicEnabled
} from '../game/audio/sound.js';

import {
    mountNavbarPlayerProfile,
    updatePlayerUsernameElements
} from '../ui/player_profile.js';

import {
    getSavedPlayerSkin,
    onPlayerSkinChanged
} from '../game/player/player_skin.js';

const SETTINGS_KEY = 'minecraftSettings';

const DEFAULT_SETTINGS = Object.freeze({
    fov: 40,
    musicVolume: 35,
    soundVolume: 100,
    sensitivity: 50,
    graphics: 'Fancy',
    renderDistance: 12,
    clouds: true,
    stars: true,
    shadows: true,
    shadowQuality: 'Auto',
    ambientOcclusion: true,
    bloom: true,
    antiAliasing: '4x',
    localLights: 'Auto',
    weather: true,
    viewBobbing: true,
    smoothLighting: true,
    particles: 'All',
    vsync: false
});

function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
}

function navigateWithLoader(
    url,
    title = 'CARREGANDO'
) {
    if (!url) {
        return;
    }

    stopMusic();

    if (window.ProjectMinecraftLoader?.navigate) {
        window.ProjectMinecraftLoader.navigate(
            url,
            {
                title,
                subtitle: 'PROJECT MINECRAFT',
                delay: 620
            }
        );
        return;
    }

    window.location.href = url;
}

function loadMenuSettings() {
    try {
        const saved = localStorage.getItem(SETTINGS_KEY);
        const parsed = saved ? JSON.parse(saved) : {};
        const result = {
            ...DEFAULT_SETTINGS,
            ...parsed
        };

        result.musicVolume = clamp(Number(result.musicVolume) || 0, 0, 100);
        result.soundVolume = clamp(Number(result.soundVolume) || 0, 0, 100);
        result.renderDistance = clamp(Math.round(Number(result.renderDistance) || 12), 4, 50);

        if (!['Fast', 'Fancy', 'Cinematic'].includes(result.graphics)) {
            result.graphics = 'Fancy';
        }

        if (!['Off', '2x', '4x', '8x', '16x'].includes(result.antiAliasing)) {
            result.antiAliasing = '4x';
        }

        return result;
    }
    catch (error) {
        console.warn('[Menu] Falha ao carregar configurações.', error);
        return {
            ...DEFAULT_SETTINGS
        };
    }
}

function saveMenuSettings(settings) {
    try {
        localStorage.setItem(
            SETTINGS_KEY,
            JSON.stringify(settings)
        );
    }
    catch (error) {
        console.warn('[Menu] Falha ao salvar configurações.', error);
    }
}

function drawDefaultHudFace(context) {
    context.clearRect(0, 0, 40, 40);
    context.fillStyle = '#6d4a32';
    context.fillRect(8, 8, 24, 24);
    context.fillStyle = '#2b1c17';
    context.fillRect(8, 8, 24, 6);
    context.fillStyle = '#e6c08d';
    context.fillRect(12, 15, 4, 4);
    context.fillRect(24, 15, 4, 4);
    context.fillStyle = '#2e2e2e';
    context.fillRect(13, 16, 2, 2);
    context.fillRect(25, 16, 2, 2);
}

function renderHudPortrait() {
    const canvas = document.getElementById('menu-hud-face');
    if (!canvas) {
        return;
    }

    const context = canvas.getContext('2d');
    if (!context) {
        return;
    }

    context.imageSmoothingEnabled = false;

    const savedSkin = getSavedPlayerSkin?.();
    const skinImage = savedSkin?.image || savedSkin?.imageElement || null;

    if (!skinImage) {
        drawDefaultHudFace(context);
        return;
    }

    const paint = () => {
        try {
            context.clearRect(0, 0, 40, 40);
            context.drawImage(skinImage, 8, 8, 8, 8, 8, 8, 24, 24);
            context.drawImage(skinImage, 40, 8, 8, 8, 8, 8, 24, 24);
        }
        catch (error) {
            console.warn('[Menu] Falha ao desenhar retrato HUD.', error);
            drawDefaultHudFace(context);
        }
    };

    if ('complete' in skinImage && !skinImage.complete) {
        skinImage.addEventListener('load', paint, { once: true });
        return;
    }

    paint();
}

function initializeMenu() {
    if (window.__PROJECT_MINECRAFT_CINEMATIC_MENU__) {
        return;
    }

    window.__PROJECT_MINECRAFT_CINEMATIC_MENU__ = true;

    const pages = new Map([
        ['play', document.getElementById('play-page')],
        ['avatar', document.getElementById('avatar-page')],
        ['settings', document.getElementById('settings-page')],
        ['credits', document.getElementById('credits-page')]
    ]);

    const navigationButtons = Array.from(
        document.querySelectorAll('.nav-button[data-page]')
    );

    const routeButtons = Array.from(
        document.querySelectorAll('[data-route]')
    );

    const playButton = document.getElementById('play-survival');
    const customizeButton = document.getElementById('customize-button');
    const lockerOverlay = document.getElementById('locker-overlay');
    const closeLockerButton = document.getElementById('close-locker');
    const toast = document.getElementById('toast');
    const toastTitle = document.getElementById('toast-title');
    const toastText = document.getElementById('toast-text');
    const musicToggle = document.getElementById('music-toggle');

    let currentPage = 'play';
    let catalogLoaded = false;
    let catalogLoading = false;
    let toastTimer = null;
    let musicStarted = false;
    let lastHoverAt = 0;
    let menuMusicEnabled = localStorage.getItem('projectMinecraft.menuMusicEnabled') !== 'false';

    const settings = loadMenuSettings();

    setMusicVolume(settings.musicVolume / 100);
    setSoundVolume(settings.soundVolume / 100);
    setMusicEnabled(menuMusicEnabled);

    function updateMusicToggle() {
        if (!musicToggle) {
            return;
        }

        musicToggle.textContent = menuMusicEnabled
            ? 'MÚSICA ON'
            : 'MÚSICA OFF';
        musicToggle.setAttribute(
            'aria-pressed',
            menuMusicEnabled ? 'true' : 'false'
        );
    }

    function startMusic() {
        if (
            musicStarted ||
            !menuMusicEnabled ||
            settings.musicVolume <= 0
        ) {
            return;
        }

        musicStarted = true;
        setMusicEnabled(true);
        playMusic(
            'menu',
            {
                volume: Math.max(0.01, settings.musicVolume / 100),
                loop: false
            }
        );
    }

    function showToast(title, message) {
        if (!toast) {
            return;
        }

        if (toastTitle) {
            toastTitle.textContent = title;
        }

        if (toastText) {
            toastText.textContent = message;
        }

        toast.classList.add('show');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(
            () => toast.classList.remove('show'),
            2300
        );
    }

    function openLocker() {
        lockerOverlay?.classList.add('open');
    }

    function closeLocker() {
        lockerOverlay?.classList.remove('open');
    }

    async function loadAvatarCatalog() {
        if (catalogLoaded || catalogLoading) {
            return;
        }

        catalogLoading = true;

        try {
            await import('./avatar_catalog.js');
            catalogLoaded = true;
        }
        catch (error) {
            console.error('[Menu] Falha ao carregar catálogo de skins:', error);
            showToast('AVATAR', 'Não foi possível carregar as skins.');
        }
        finally {
            catalogLoading = false;
        }
    }

    function updateNavigation(page) {
        navigationButtons.forEach(button => {
            button.classList.toggle(
                'active',
                button.dataset.page === page
            );
        });
    }

    async function showPage(page) {
        if (!pages.has(page)) {
            return;
        }

        currentPage = page;

        pages.forEach((element, key) => {
            element?.classList.toggle('active', key === page);
        });

        updateNavigation(page);
        closeLocker();

        if (page === 'avatar') {
            await loadAvatarCatalog();
        }
    }

    playButton?.addEventListener('click', event => {
        event.preventDefault();
        navigateWithLoader(
            '../sandbox/index.html',
            'ABRINDO SEUS MUNDOS'
        );
    });

    routeButtons.forEach(button => {
        if (button === playButton) {
            return;
        }

        button.addEventListener('click', event => {
            event.preventDefault();
            event.stopPropagation();
            navigateWithLoader(
                button.dataset.route,
                button.dataset.loadingTitle || 'CARREGANDO'
            );
        });
    });

    navigationButtons.forEach(button => {
        button.addEventListener('click', event => {
            event.preventDefault();
            showPage(button.dataset.page || 'play');
        });
    });

    customizeButton?.addEventListener('click', event => {
        event.preventDefault();
        openLocker();
    });

    closeLockerButton?.addEventListener('click', event => {
        event.preventDefault();
        closeLocker();
    });

    lockerOverlay?.addEventListener('click', event => {
        if (event.target === lockerOverlay) {
            closeLocker();
        }
    });

    window.addEventListener(
        'project-minecraft-avatar-selected',
        event => {
            showToast(
                'AVATAR EQUIPADO',
                `${event.detail?.name || 'Skin'} agora é seu personagem.`
            );
        }
    );

    function syncToggle(button, value) {
        if (!button) {
            return;
        }

        const enabled = Boolean(value);
        button.setAttribute('aria-pressed', enabled ? 'true' : 'false');
        button.textContent = enabled ? 'ON' : 'OFF';
    }

    function bindSettings() {
        const music = document.getElementById('menu-music-volume');
        const musicValue = document.getElementById('menu-music-volume-value');
        const sound = document.getElementById('menu-sound-volume');
        const soundValue = document.getElementById('menu-sound-volume-value');
        const graphics = document.getElementById('menu-graphics');
        const antiAliasing = document.getElementById('menu-aa');
        const renderDistance = document.getElementById('menu-render-distance');
        const renderDistanceValue = document.getElementById('menu-render-distance-value');
        const ambientOcclusion = document.getElementById('menu-ao');
        const bloom = document.getElementById('menu-bloom');
        const weather = document.getElementById('menu-weather');

        if (music) {
            music.value = String(settings.musicVolume);
            musicValue.textContent = `${settings.musicVolume}%`;
            music.addEventListener('input', () => {
                settings.musicVolume = clamp(Number(music.value), 0, 100);
                musicValue.textContent = `${settings.musicVolume}%`;
                setMusicVolume(settings.musicVolume / 100);
                saveMenuSettings(settings);
            });
        }

        if (sound) {
            sound.value = String(settings.soundVolume);
            soundValue.textContent = `${settings.soundVolume}%`;
            sound.addEventListener('input', () => {
                settings.soundVolume = clamp(Number(sound.value), 0, 100);
                soundValue.textContent = `${settings.soundVolume}%`;
                setSoundVolume(settings.soundVolume / 100);
                saveMenuSettings(settings);
            });
        }

        if (graphics) {
            graphics.value = settings.graphics;
            graphics.addEventListener('change', () => {
                settings.graphics = graphics.value;
                saveMenuSettings(settings);
            });
        }

        if (antiAliasing) {
            antiAliasing.value = settings.antiAliasing;
            antiAliasing.addEventListener('change', () => {
                settings.antiAliasing = antiAliasing.value;
                saveMenuSettings(settings);
            });
        }

        if (renderDistance) {
            renderDistance.value = String(settings.renderDistance);
            renderDistanceValue.textContent = String(settings.renderDistance);
            renderDistance.addEventListener('input', () => {
                settings.renderDistance = clamp(Math.round(Number(renderDistance.value)), 4, 50);
                renderDistanceValue.textContent = String(settings.renderDistance);
                saveMenuSettings(settings);
            });
        }

        const toggles = [
            [ambientOcclusion, 'ambientOcclusion'],
            [bloom, 'bloom'],
            [weather, 'weather']
        ];

        toggles.forEach(([button, key]) => {
            syncToggle(button, settings[key]);
            button?.addEventListener('click', () => {
                settings[key] = !settings[key];
                syncToggle(button, settings[key]);
                saveMenuSettings(settings);
            });
        });
    }

    bindSettings();
    updateMusicToggle();

    musicToggle?.addEventListener('click', () => {
        menuMusicEnabled = !menuMusicEnabled;
        localStorage.setItem(
            'projectMinecraft.menuMusicEnabled',
            menuMusicEnabled ? 'true' : 'false'
        );

        setMusicEnabled(menuMusicEnabled);

        if (menuMusicEnabled) {
            musicStarted = false;
            startMusic();
        }
        else {
            stopMusic();
            musicStarted = false;
        }

        updateMusicToggle();
    });

    function playHover() {
        const now = performance.now();
        if (now - lastHoverAt < 90) {
            return;
        }
        lastHoverAt = now;
        playSound(
            'ui',
            'click',
            {
                volume: 0.08,
                pitch: 1.12
            }
        );
    }

    function playClick() {
        playSound(
            'ui',
            'clickStereo',
            {
                volume: 0.18,
                pitch: 0.96
            }
        );
    }

    document
        .querySelectorAll('button, select, input[type="range"]')
        .forEach(element => {
            element.addEventListener('pointerenter', playHover);
            if (element.tagName === 'BUTTON') {
                element.addEventListener('click', playClick);
            }
        });

    window.addEventListener(
        'pointerdown',
        startMusic,
        {
            once: true,
            passive: true
        }
    );

    window.addEventListener(
        'keydown',
        startMusic,
        {
            once: true
        }
    );

    document.addEventListener('keydown', event => {
        if (event.key !== 'Escape') {
            return;
        }

        if (lockerOverlay?.classList.contains('open')) {
            closeLocker();
            return;
        }

        if (currentPage !== 'play') {
            showPage('play');
        }
    });

    const profile = document.querySelector('.profile-button');
    if (profile) {
        mountNavbarPlayerProfile(profile);
    }

    updatePlayerUsernameElements();
    renderHudPortrait();
    onPlayerSkinChanged?.(() => renderHudPortrait());
    showPage('play');

    window.addEventListener(
        'pagehide',
        stopMusic,
        {
            once: true
        }
    );

    console.info('[Menu] Interface cinematográfica carregada.');
}

if (document.readyState === 'loading') {
    document.addEventListener(
        'DOMContentLoaded',
        initializeMenu,
        {
            once: true
        }
    );
}
else {
    initializeMenu();
}
