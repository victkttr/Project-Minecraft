import * as THREE from 'three';

import {
    setShadows,
    setClouds,
    setStars,
    setWeatherEnabled
} from '../world/lighting.js';

import {
    createPlayerModel,
    disposePlayerModel
} from '../player/player_model.js';

import {
    drawCurrentPlayerHead
} from '../../ui/player_profile.js';

let paused =
    false;

let renderer =
    null;

let camera =
    null;

let lighting =
    null;

let pointerLockListenerInstalled =
    false;

let gameplayPointerWasLocked =
    false;

function pointerUnlockBelongsToUi() {

    return Boolean(
        document.body.classList.contains('pause-open') ||
        document.body.classList.contains('inventory-open') ||
        document.body.classList.contains('world-map-open') ||
        document.body.classList.contains('journey-open') ||
        document.body.classList.contains('game-chat-open') ||
        document.body.classList.contains('multiplayer-chat-open') ||
        document.body.classList.contains('player-dead') ||
        document.querySelector('.pm-network-modal.visible')
    );

}

function handleGameplayPointerLockChange() {

    if (!renderer?.domElement) {
        return;
    }

    const locked =
        document.pointerLockElement ===
        renderer.domElement;

    if (locked) {
        gameplayPointerWasLocked = true;
        return;
    }

    if (!gameplayPointerWasLocked) {
        return;
    }

    gameplayPointerWasLocked = false;

    if (
        paused ||
        pointerUnlockBelongsToUi()
    ) {
        return;
    }

    // Alguns navegadores consomem o primeiro Escape apenas para liberar o
    // Pointer Lock e não entregam o keydown à página. Tratar a perda do lock
    // como pausa mantém um único Escape, igual ao comportamento esperado.
    queueMicrotask(() => {
        if (
            !paused &&
            renderer?.domElement &&
            document.pointerLockElement !== renderer.domElement &&
            !pointerUnlockBelongsToUi()
        ) {
            openPauseMenu();
        }
    });

}

const pauseMenu =
    document.getElementById(
        'pause-menu'
    );

const optionsScreen =
    document.getElementById(
        'options-screen'
    );

const videoScreen =
    document.getElementById(
        'video-settings-screen'
    );

pauseMenu.innerHTML = `

    <div
        id="pause-content"
        class="pause-modern"
    >

        <section class="pause-left">

            <div class="pause-brand">
                <img class="pause-brand-logo" src="/assets/img/minecraft-logo.png" alt="Minecraft">
            </div>

            <div class="pause-heading">

                <span class="pause-kicker">
                    MENU DO JOGO
                </span>

                <h1>
                    JOGO PAUSADO
                </h1>

                <p>
                    Seu mundo continua esperando por você.
                </p>

            </div>

            <div class="pause-actions">

                <button
                    id="resume-button"
                    class="pause-action pause-action-primary"
                    type="button"
                >

                    <span class="pause-action-icon">
                        ▶
                    </span>

                    <span class="pause-action-copy">

                        <strong>
                            CONTINUAR
                        </strong>

                        <small>
                            Voltar para o mundo
                        </small>

                    </span>

                    <span class="pause-action-arrow">
                        ›
                    </span>

                </button>

                <button
                    id="advancements-button"
                    class="pause-action"
                    type="button"
                >

                    <span class="pause-action-icon">
                        ✦
                    </span>

                    <span class="pause-action-copy">

                        <strong>
                            JORNADA
                        </strong>

                        <small>
                            <span id="pause-journey-progress">0/0 conquistas</span>
                            · <span id="pause-journey-level">Nível 0</span>
                        </small>

                    </span>

                    <span class="pause-action-arrow">
                        ›
                    </span>

                </button>

                <button
                    id="options-button"
                    class="pause-action"
                    type="button"
                >

                    <span class="pause-action-icon">
                        ⚙
                    </span>

                    <span class="pause-action-copy">

                        <strong>
                            CONFIGURAÇÕES
                        </strong>

                        <small>
                            Áudio, vídeo e controles
                        </small>

                    </span>

                    <span class="pause-action-arrow">
                        ›
                    </span>

                </button>

                <button
                    id="menu-button"
                    class="pause-action pause-action-danger"
                    type="button"
                >

                    <span class="pause-action-icon">
                        ◀
                    </span>

                    <span class="pause-action-copy">

                        <strong>
                            SALVAR E SAIR
                        </strong>

                        <small>
                            Voltar para a tela de título
                        </small>

                    </span>

                    <span class="pause-action-arrow">
                        ›
                    </span>

                </button>

            </div>

            <div class="pause-footer" aria-hidden="true"></div>

        </section>

        <section class="pause-player-panel">

            <div class="pause-player-header">

                <span>
                    PERSONAGEM
                </span>



            </div>

            <div class="pause-preview-stage">

                <div class="pause-preview-grid"></div>

                <div class="pause-preview-glow"></div>

                <div
                    id="pause-player-preview"
                    class="pause-player-preview"
                >

                    <span class="pause-preview-loading">
                        LOADING PERSONAGEM...
                    </span>

                </div>

            </div>

            <div class="pause-player-info">

                <canvas
                    id="pause-player-head"
                    class="pause-player-head"
                    width="48"
                    height="48"
                    aria-label="Foto de perfil do jogador"
                ></canvas>

                <div class="pause-player-text">

                    <strong
                        id="pause-player-name"
                    >
                        Player
                    </strong>

                    <span>
                        Explorando seu mundo
                    </span>

                </div>

            </div>

        </section>

    </div>

`;

const resumeButton =
    document.getElementById(
        'resume-button'
    );

const optionsButton =
    document.getElementById(
        'options-button'
    );

const menuButton =
    document.getElementById(
        'menu-button'
    );

const pausePlayerName =
    document.getElementById(
        'pause-player-name'
    );

const pausePlayerHead =
    document.getElementById(
        'pause-player-head'
    );

const pausePlayerPreview =
    document.getElementById(
        'pause-player-preview'
    );

const optionsDoneButton =
    document.getElementById(
        'options-done-button'
    );

const videoSettingsButton =
    document.getElementById(
        'video-settings-button'
    );

const videoDoneButton =
    document.getElementById(
        'video-done-button'
    );

const buttonHover =
    document.getElementById(
        'button-hover'
    );

const buttonClick =
    document.getElementById(
        'button-click'
    );

const buttonSelect =
    document.getElementById(
        'button-select'
    );

const backSound =
    document.getElementById(
        'back-sound'
    );

const fovSlider =
    document.getElementById(
        'fov-slider'
    );

const fovValue =
    document.getElementById(
        'fov-value'
    );

const musicSlider =
    document.getElementById(
        'music-slider'
    );

const musicValue =
    document.getElementById(
        'music-value'
    );

const soundSlider =
    document.getElementById(
        'sound-slider'
    );

const soundValue =
    document.getElementById(
        'sound-value'
    );

const sensitivitySlider =
    document.getElementById(
        'sensitivity-slider'
    );

const sensitivityValue =
    document.getElementById(
        'sensitivity-value'
    );

const graphicsButton =
    document.getElementById(
        'graphics-button'
    );

const renderDistanceSlider =
    document.getElementById(
        'render-distance-slider'
    );

const renderDistanceValue =
    document.getElementById(
        'render-distance-value'
    );

const brightnessSlider =
    document.getElementById(
        'brightness-slider'
    );

const brightnessValue =
    document.getElementById(
        'brightness-value'
    );

const cloudsButton =
    document.getElementById(
        'clouds-button'
    );

const starsButton =
    document.getElementById(
        'stars-button'
    );

const shadowsButton =
    document.getElementById(
        'shadows-button'
    );

const shadowQualityButton =
    document.getElementById(
        'shadow-quality-button'
    );

const ambientOcclusionButton =
    document.getElementById(
        'ambient-occlusion-button'
    );

const bloomButton =
    document.getElementById(
        'bloom-button'
    );

const antiAliasingButton =
    document.getElementById(
        'anti-aliasing-button'
    );

const localLightsButton =
    document.getElementById(
        'local-lights-button'
    );

const weatherButton =
    document.getElementById(
        'weather-button'
    );

const viewBobbingButton =
    document.getElementById(
        'view-bobbing-button'
    );

const smoothLightingButton =
    document.getElementById(
        'smooth-lighting-button'
    );

const particlesButton =
    document.getElementById(
        'particles-button'
    );

const vsyncButton =
    document.getElementById(
        'vsync-button'
    );

const FOV_60_MIGRATION_KEY = 'projectMinecraft.settings.fov60DefaultV3';
const AA_OFF_MIGRATION_KEY = 'projectMinecraft.settings.aaOffMigrated';
const RENDER_40_MIGRATION_KEY = 'projectMinecraft.settings.render40DefaultV1';

const DEFAULT_SETTINGS = {

    fov:
        60,

    musicVolume:
        35,

    soundVolume:
        100,

    sensitivity:
        50,

    graphics:
        'Fancy',

    renderDistance:
        40,

    brightness:
        50,

    clouds:
        true,

    stars:
        true,

    shadows:
        true,

    shadowQuality:
        'Auto',

    ambientOcclusion:
        true,

    bloom:
        true,

    antiAliasing:
        'Off',

    localLights:
        'Auto',

    weather:
        true,

    viewBobbing:
        true,

    smoothLighting:
        true,

    particles:
        'All',

    vsync:
        false

};

let settings =
    loadSettings();

function loadSettings() {

    try {

        const saved =
            localStorage.getItem(
                'minecraftSettings'
            );

        if (
            !saved
        ) {

            return {
                ...DEFAULT_SETTINGS
            };

        }

        const parsedSaved =
            JSON.parse(
                saved
            ) || {};

        if (localStorage.getItem(FOV_60_MIGRATION_KEY) !== '1') {
            const legacyFov = Number(parsedSaved.fov);
            if (!Number.isFinite(legacyFov) || [40, 75].includes(legacyFov)) {
                parsedSaved.fov = 60;
            }
            localStorage.setItem(FOV_60_MIGRATION_KEY, '1');
        }

        if (localStorage.getItem(RENDER_40_MIGRATION_KEY) !== '1') {
            const legacyRenderDistance = Number(parsedSaved.renderDistance);
            if (!Number.isFinite(legacyRenderDistance) || legacyRenderDistance === 12) {
                parsedSaved.renderDistance = 40;
            }
            localStorage.setItem(RENDER_40_MIGRATION_KEY, '1');
        }

        // A partir desta versão o jogo inicia com AA desligado.
        // A migração é executada uma única vez para instalações que ainda
        // carregavam o antigo padrão 4x/true. Depois disso, qualquer escolha
        // manual do jogador é preservada normalmente.
        if (
            localStorage.getItem(AA_OFF_MIGRATION_KEY) !== '1' &&
            (parsedSaved.antiAliasing == null ||
             parsedSaved.antiAliasing === true ||
             parsedSaved.antiAliasing === '4x')
        ) {
            parsedSaved.antiAliasing = 'Off';
            localStorage.setItem(AA_OFF_MIGRATION_KEY, '1');
        }

        localStorage.setItem(
            'minecraftSettings',
            JSON.stringify(parsedSaved)
        );

        const loaded = {

            ...DEFAULT_SETTINGS,

            ...parsedSaved

        };

        const savedRenderDistance =
            Number(
                loaded.renderDistance
            );

        loaded.renderDistance =
            THREE.MathUtils.clamp(
                Number.isFinite(
                    savedRenderDistance
                )
                    ? Math.round(
                        savedRenderDistance
                    )
                    : DEFAULT_SETTINGS
                        .renderDistance,
                4,
                50
            );

        const savedBrightness = Number(loaded.brightness);
        loaded.brightness = THREE.MathUtils.clamp(
            Number.isFinite(savedBrightness)
                ? Math.round(savedBrightness)
                : DEFAULT_SETTINGS.brightness,
            0,
            100
        );

        const shadowModes =
            ['Auto', 'Low', 'High', 'Ultra'];

        if (
            !shadowModes.includes(
                loaded.shadowQuality
            )
        ) {
            loaded.shadowQuality =
                'Auto';
        }

        const antiAliasingModes =
            ['Off', '2x', '4x', '8x', '16x'];

        if (
            loaded.antiAliasing === true
        ) {
            loaded.antiAliasing =
                'Off';
        }
        else if (
            loaded.antiAliasing === false
        ) {
            loaded.antiAliasing =
                'Off';
        }
        else if (
            !antiAliasingModes.includes(
                loaded.antiAliasing
            )
        ) {
            loaded.antiAliasing =
                'Off';
        }

        const localLightModes =
            ['Auto', 'Low', 'High', 'Ultra'];

        if (
            !localLightModes.includes(
                loaded.localLights
            )
        ) {
            loaded.localLights =
                'Auto';
        }

        return loaded;

    }
    catch {

        return {
            ...DEFAULT_SETTINGS
        };

    }

}

function saveSettings() {

    localStorage.setItem(

        'minecraftSettings',

        JSON.stringify(
            settings
        )

    );

    window.dispatchEvent(

        new CustomEvent(

            'minecraft-settings-change',

            {

                detail: {
                    ...settings
                }

            }

        )

    );

}

function getPlayerUsername() {

    const keys = [

        'projectMinecraft.playerUsername',

        'project-minecraft-player-username',

        'minecraft.playerUsername',

        'playerUsername'

    ];

    for (
        const key
        of keys
    ) {

        try {

            const value =
                localStorage.getItem(
                    key
                );

            if (
                value &&
                value.trim()
            ) {

                return value
                    .trim();

            }

        }
        catch {

        }

    }

    return 'Player';

}

function updatePlayerIdentity() {

    if (
        pausePlayerName
    ) {

        pausePlayerName.textContent =
            getPlayerUsername();

    }

    if (
        pausePlayerHead
    ) {

        drawCurrentPlayerHead(
            pausePlayerHead
        ).catch(
            () => {}
        );

    }

}

let previewScene =
    null;

let previewCamera =
    null;

let previewRenderer =
    null;

let previewModel =
    null;

let previewPromise =
    null;

let previewFrame =
    null;

let previewLastWidth =
    0;

let previewLastHeight =
    0;

let previewStartTime =
    performance.now();

let previewContextLost =
    false;

async function createPausePlayerPreview() {

    if (
        previewModel
    ) {

        return previewModel;

    }

    if (
        previewPromise
    ) {

        return previewPromise;

    }

    previewPromise =
        (
            async () => {

                previewScene =
                    new THREE.Scene();

                previewCamera =
                    new THREE.PerspectiveCamera(

                        28,

                        1,

                        0.01,

                        20

                    );

                previewCamera.position.set(

                    0,

                    0.93,

                    3.85

                );

                previewCamera.lookAt(

                    0,

                    0.92,

                    0

                );

                previewRenderer =
                    new THREE.WebGLRenderer({

                        alpha:
                            true,

                        antialias:
                            false,

                        powerPreference:
                            'default',

                        stencil:
                            false,

                        depth:
                            true

                    });

                previewRenderer.setPixelRatio(

                    Math.min(

                        window.devicePixelRatio ||
                        1,

                        1

                    )

                );

                previewRenderer.outputColorSpace =
                    THREE.SRGBColorSpace;

                previewRenderer.setClearColor(

                    0x000000,

                    0

                );

                previewRenderer.domElement
                    .classList
                    .add(
                        'pause-preview-canvas'
                    );

                previewRenderer.domElement.addEventListener(
                    'webglcontextlost',
                    event => {
                        event.preventDefault();
                        previewContextLost = true;
                        pausePlayerPreview?.classList.add(
                            'preview-context-lost'
                        );
                    },
                    false
                );

                previewRenderer.domElement.addEventListener(
                    'webglcontextrestored',
                    () => {
                        previewContextLost = false;
                        pausePlayerPreview?.classList.remove(
                            'preview-context-lost'
                        );
                        previewLastWidth = 0;
                        previewLastHeight = 0;
                        resizePausePreview();
                    },
                    false
                );

                pausePlayerPreview.innerHTML =
                    '';

                pausePlayerPreview.appendChild(
                    previewRenderer.domElement
                );

                const ambient =
                    new THREE.AmbientLight(

                        0xffffff,

                        1.55

                    );

                previewScene.add(
                    ambient
                );

                const keyLight =
                    new THREE.DirectionalLight(

                        0xffffff,

                        2.1

                    );

                keyLight.position.set(

                    -2,

                    4,

                    3

                );

                previewScene.add(
                    keyLight
                );

                const fillLight =
                    new THREE.DirectionalLight(

                        0x75b9ff,

                        0.75

                    );

                fillLight.position.set(

                    3,

                    1,

                    -2

                );

                previewScene.add(
                    fillLight
                );

                previewModel =
                    await createPlayerModel({

                        name:
                            'pause-player-preview-model',

                        scale:
                            1,

                        castShadow:
                            false,

                        receiveShadow:
                            false,

                        watchSkinChanges:
                            true

                    });

                previewModel.position.set(

                    0,

                    -0.02,

                    0

                );

                previewModel.rotation.y =
                    0.12;

                previewScene.add(
                    previewModel
                );

                return previewModel;

            }
        )();

    try {

        return await previewPromise;

    }
    finally {

        previewPromise =
            null;

    }

}

function resizePausePreview() {

    if (
        !previewRenderer ||
        !previewCamera ||
        !pausePlayerPreview
    ) {

        return;

    }

    const width =
        Math.max(

            1,

            Math.floor(
                pausePlayerPreview
                    .clientWidth
            )

        );

    const height =
        Math.max(

            1,

            Math.floor(
                pausePlayerPreview
                    .clientHeight
            )

        );

    if (
        width ===
            previewLastWidth &&
        height ===
            previewLastHeight
    ) {

        return;

    }

    previewLastWidth =
        width;

    previewLastHeight =
        height;

    previewRenderer.setSize(

        width,

        height,

        false

    );

    previewCamera.aspect =
        width /
        height;

    previewCamera
        .updateProjectionMatrix();

}

function renderPausePreview(
    now
) {

    previewFrame =
        null;

    if (
        !paused ||
        pauseMenu.style.display ===
            'none'
    ) {

        return;

    }

    resizePausePreview();

    if (
        !previewContextLost &&
        previewModel &&
        previewRenderer &&
        previewScene &&
        previewCamera
    ) {

        const time =
            (
                now -
                previewStartTime
            ) /
            1000;

        previewModel.rotation.y =
            0.12 +
            Math.sin(
                time *
                0.55
            ) *
            0.11;

        const rig =
            previewModel.userData
                ?.rig;

        if (
            rig
        ) {

            rig.position.y =
                Math.sin(
                    time *
                    1.6
                ) *
                0.006;

        }

        previewRenderer.render(

            previewScene,

            previewCamera

        );

    }

    previewFrame =
        requestAnimationFrame(
            renderPausePreview
        );

}

async function startPausePreview() {

    try {

        await createPausePlayerPreview();

    }
    catch (
        error
    ) {

        console.warn(
            '[Pause] Não foi possível criar preview do jogador.',
            error
        );

        return;

    }

    if (
        previewFrame ===
        null
    ) {

        previewFrame =
            requestAnimationFrame(
                renderPausePreview
            );

    }

}

function stopPausePreview() {

    if (
        previewFrame !==
        null
    ) {

        cancelAnimationFrame(
            previewFrame
        );

        previewFrame =
            null;

    }

}

function playSound(
    sound
) {

    if (
        !sound
    ) {

        return;

    }

    sound.currentTime =
        0;

    sound
        .play()
        .catch(
            () => {}
        );

}

function showScreen(
    screen
) {

    stopPausePreview();

    pauseMenu.style.display =
        'none';

    optionsScreen.style.display =
        'none';

    videoScreen.style.display =
        'none';

    screen.style.display =
        'flex';

}

function showPauseMenu() {

    updatePlayerIdentity();

    pauseMenu.style.display =
        'flex';

    optionsScreen.style.display =
        'none';

    videoScreen.style.display =
        'none';

    resumeButton.focus();

    startPausePreview();

}

function resetGameplayInput() {

    window.dispatchEvent(
        new CustomEvent(
            'project-minecraft-input-reset'
        )
    );

}

function dispatchPauseState() {

    window.dispatchEvent(
        new CustomEvent(
            'project-minecraft-ui-state',
            {
                detail: {
                    pauseOpen: paused,
                    kind: 'pause'
                }
            }
        )
    );

}

function openPauseMenu() {

    paused =
        true;

    resetGameplayInput();
    dispatchPauseState();

    document.body
        .classList
        .add(
            'pause-open'
        );

    showPauseMenu();

    if (
        document.pointerLockElement
    ) {

        document
            .exitPointerLock();

    }

}

function closePauseMenu() {

    paused =
        false;

    resetGameplayInput();
    dispatchPauseState();

    stopPausePreview();

    document.body
        .classList
        .remove(
            'pause-open'
        );

    pauseMenu.style.display =
        'none';

    optionsScreen.style.display =
        'none';

    videoScreen.style.display =
        'none';

    playSound(
        backSound
    );

    if (
        renderer
            ?.domElement &&
        document.pointerLockElement !== renderer.domElement
    ) {

        try {

            const request =
                renderer
                    .domElement
                    .requestPointerLock();

            request
                ?.catch?.(
                    () => {}
                );

        }
        catch {
        }

    }

}

function openOptions() {

    updateOptionsUI();

    showScreen(
        optionsScreen
    );

    fovSlider.focus();

}

function closeOptions() {

    saveSettings();

    showPauseMenu();

    optionsButton.focus();

}

function openVideoSettings() {

    updateVideoUI();

    showScreen(
        videoScreen
    );

    graphicsButton.focus();

}

function closeVideoSettings() {

    saveSettings();

    openOptions();

}

function clamp(
    value,
    min,
    max
) {

    return Math.min(

        max,

        Math.max(
            min,
            value
        )

    );

}

function applyFOV() {

    if (
        !camera
    ) {

        return;

    }

    camera.fov =
        clamp(

            Number(
                settings.fov
            ),

            30,

            120

        );

    camera
        .updateProjectionMatrix();

}

function applyLightingSettings() {

    if (
        !lighting
    ) {

        return;

    }

    setShadows(

        lighting,

        settings.shadows

    );

    setClouds(

        lighting,

        settings.clouds

    );

    setStars(

        lighting,

        settings.stars

    );

    setWeatherEnabled(

        lighting,

        settings.weather

    );

}

function updateOptionsUI() {

    fovSlider.value =
        settings.fov;

    fovValue.textContent =
        settings.fov;

    musicSlider.value =
        settings.musicVolume;

    musicValue.textContent =
        `${settings.musicVolume}%`;

    soundSlider.value =
        settings.soundVolume;

    soundValue.textContent =
        `${settings.soundVolume}%`;

    sensitivitySlider.value =
        settings.sensitivity;

    sensitivityValue.textContent =
        `${settings.sensitivity}%`;

}

function updateVideoUI() {

    graphicsButton.textContent =
        `Graphics: ${settings.graphics}`;

    renderDistanceSlider.value =
        settings.renderDistance;

    renderDistanceValue.textContent =
        settings.renderDistance;

    if (brightnessSlider) {
        brightnessSlider.value = settings.brightness;
    }

    if (brightnessValue) {
        brightnessValue.textContent = `${settings.brightness}%`;
    }

    cloudsButton.textContent =
        `Clouds: ${settings.clouds ? 'ON' : 'OFF'}`;

    starsButton.textContent =
        `Stars: ${settings.stars ? 'ON' : 'OFF'}`;

    shadowsButton.textContent =
        `Shadows: ${settings.shadows ? 'ON' : 'OFF'}`;

    shadowQualityButton.textContent =
        `Shadow Quality: ${settings.shadowQuality}`;

    ambientOcclusionButton.textContent =
        `Ambient Occlusion: ${settings.ambientOcclusion ? 'ON' : 'OFF'}`;

    bloomButton.textContent =
        `Bloom: ${settings.bloom ? 'ON' : 'OFF'}`;

    antiAliasingButton.textContent =
        `Anti-Aliasing: ${settings.antiAliasing}`;

    localLightsButton.textContent =
        `Local Lights: ${settings.localLights}`;

    weatherButton.textContent =
        `Weather: ${settings.weather ? 'ON' : 'OFF'}`;

    viewBobbingButton.textContent =
        `View Bobbing: ${settings.viewBobbing ? 'ON' : 'OFF'}`;

    smoothLightingButton.textContent =
        `Smooth Lighting: ${settings.smoothLighting ? 'ON' : 'OFF'}`;

    particlesButton.textContent =
        `Particles: ${settings.particles}`;

    vsyncButton.textContent =
        `VSync: ${settings.vsync ? 'ON' : 'OFF'}`;

}

fovSlider.addEventListener(

    'input',

    () => {

        settings.fov =
            Number(
                fovSlider.value
            );

        fovValue.textContent =
            settings.fov;

        applyFOV();

        saveSettings();

    }

);

musicSlider.addEventListener(

    'input',

    () => {

        settings.musicVolume =
            Number(
                musicSlider.value
            );

        musicValue.textContent =
            `${settings.musicVolume}%`;

        saveSettings();

    }

);

soundSlider.addEventListener(

    'input',

    () => {

        settings.soundVolume =
            Number(
                soundSlider.value
            );

        soundValue.textContent =
            `${settings.soundVolume}%`;

        saveSettings();

    }

);

sensitivitySlider.addEventListener(

    'input',

    () => {

        settings.sensitivity =
            Number(
                sensitivitySlider.value
            );

        sensitivityValue.textContent =
            `${settings.sensitivity}%`;

        saveSettings();

    }

);

graphicsButton.addEventListener(

    'click',

    () => {

        const modes =
            [
                'Fast',
                'Fancy',
                'Cinematic'
            ];

        const currentIndex =
            modes.indexOf(
                settings.graphics
            );

        settings.graphics =
            modes[
                (
                    currentIndex + 1
                ) %
                modes.length
            ];

        updateVideoUI();

        saveSettings();

    }

);

renderDistanceSlider.addEventListener(

    'input',

    () => {

        settings.renderDistance =
            Number(
                renderDistanceSlider
                    .value
            );

        renderDistanceValue
            .textContent =
            settings.renderDistance;

        saveSettings();

    }

);

brightnessSlider?.addEventListener(

    'input',

    () => {

        settings.brightness =
            THREE.MathUtils.clamp(
                Number(brightnessSlider.value) || 0,
                0,
                100
            );

        if (brightnessValue) {
            brightnessValue.textContent =
                `${Math.round(settings.brightness)}%`;
        }

        saveSettings();

    }

);

cloudsButton.addEventListener(

    'click',

    () => {

        settings.clouds =
            !settings.clouds;

        setClouds(

            lighting,

            settings.clouds

        );

        updateVideoUI();

        saveSettings();

    }

);

starsButton.addEventListener(

    'click',

    () => {

        settings.stars =
            !settings.stars;

        setStars(

            lighting,

            settings.stars

        );

        updateVideoUI();

        saveSettings();

    }

);

shadowsButton.addEventListener(

    'click',

    () => {

        settings.shadows =
            !settings.shadows;

        setShadows(

            lighting,

            settings.shadows

        );

        updateVideoUI();

        saveSettings();

    }

);

shadowQualityButton.addEventListener(

    'click',

    () => {
        const modes =
            ['Auto', 'Low', 'High', 'Ultra'];

        const index =
            modes.indexOf(
                settings.shadowQuality
            );

        settings.shadowQuality =
            modes[(index + 1) % modes.length];

        updateVideoUI();
        saveSettings();
    }

);

ambientOcclusionButton.addEventListener(

    'click',

    () => {
        settings.ambientOcclusion =
            !settings.ambientOcclusion;
        updateVideoUI();
        saveSettings();
    }

);

bloomButton.addEventListener(

    'click',

    () => {
        settings.bloom =
            !settings.bloom;
        updateVideoUI();
        saveSettings();
    }

);

antiAliasingButton.addEventListener(

    'click',

    () => {
        const modes =
            ['Off', '2x', '4x', '8x', '16x'];

        const currentIndex =
            Math.max(
                0,
                modes.indexOf(
                    settings.antiAliasing
                )
            );

        settings.antiAliasing =
            modes[
                (currentIndex + 1) %
                    modes.length
            ];

        updateVideoUI();
        saveSettings();
    }

);

localLightsButton.addEventListener(

    'click',

    () => {
        const modes =
            ['Auto', 'Low', 'High', 'Ultra'];

        const index =
            modes.indexOf(
                settings.localLights
            );

        settings.localLights =
            modes[(index + 1) % modes.length];

        updateVideoUI();
        saveSettings();
    }

);

weatherButton.addEventListener(

    'click',

    () => {

        settings.weather =
            !settings.weather;

        setWeatherEnabled(

            lighting,

            settings.weather

        );

        updateVideoUI();

        saveSettings();

    }

);

viewBobbingButton.addEventListener(

    'click',

    () => {

        settings.viewBobbing =
            !settings.viewBobbing;

        updateVideoUI();

        saveSettings();

    }

);

smoothLightingButton.addEventListener(

    'click',

    () => {

        settings.smoothLighting =
            !settings.smoothLighting;

        updateVideoUI();

        saveSettings();

    }

);

particlesButton.addEventListener(

    'click',

    () => {

        if (
            settings.particles ===
            'All'
        ) {

            settings.particles =
                'Decreased';

        }
        else if (
            settings.particles ===
            'Decreased'
        ) {

            settings.particles =
                'Minimal';

        }
        else {

            settings.particles =
                'All';

        }

        updateVideoUI();

        saveSettings();

    }

);

vsyncButton.addEventListener(

    'click',

    () => {

        settings.vsync =
            !settings.vsync;

        updateVideoUI();

        saveSettings();

    }

);

resumeButton.addEventListener(

    'click',

    () => {

        closePauseMenu();

    }

);

optionsButton.addEventListener(

    'click',

    () => {

        openOptions();

    }

);

menuButton.addEventListener(

    'click',

    () => {

        saveSettings();

        window.location.href =
            '/menu/index.html';

    }

);

videoSettingsButton.addEventListener(

    'click',

    () => {

        openVideoSettings();

    }

);

optionsDoneButton.addEventListener(

    'click',

    () => {

        closeOptions();

    }

);

videoDoneButton.addEventListener(

    'click',

    () => {

        closeVideoSettings();

    }

);

function setupButtonSounds() {

    const allButtons =
        document.querySelectorAll(

            '#pause-menu button, ' +
            '#options-screen button, ' +
            '#video-settings-screen button'

        );

    allButtons.forEach(

        button => {

            button.addEventListener(

                'mouseenter',

                () => {

                    playSound(
                        buttonHover
                    );

                }

            );

            button.addEventListener(

                'click',

                () => {

                    playSound(
                        buttonClick
                    );

                }

            );

            button.addEventListener(

                'focus',

                () => {

                    playSound(
                        buttonSelect
                    );

                }

            );

        }

    );

}

setupButtonSounds();

window.addEventListener(

    'keydown',

    event => {

        if (
            event.code !==
            'Escape'
        ) {

            return;

        }

        if (document.body.classList.contains('player-dead')) {
            event.preventDefault();
            return;
        }

        // Qualquer GUI de gameplay tem prioridade sobre o pause. O primeiro
        // Escape deve fechar inventário/mapa/Journey; somente o próximo Escape
        // abre o menu de pausa. Isto também evita a corrida entre listeners de
        // keydown quando o inventário foi registrado depois do pause.
        if (
            document.body.classList.contains('inventory-open') ||
            document.body.classList.contains('world-map-open') ||
            document.body.classList.contains('journey-open')
        ) {
            return;
        }

        // Chat/comandos têm prioridade sobre o menu de pausa. Escape fecha
        // o campo ativo; somente um Escape em gameplay abre o pause.
        if (
            document.body.classList.contains('game-chat-open') ||
            document.body.classList.contains('multiplayer-chat-open')
        ) {

            return;

        }

        if (
            videoScreen.style.display ===
            'flex'
        ) {

            closeVideoSettings();

            event.preventDefault();

            return;

        }

        if (
            optionsScreen.style.display ===
            'flex'
        ) {

            closeOptions();

            event.preventDefault();

            return;

        }

        if (
            paused
        ) {

            closePauseMenu();

        }
        else {

            openPauseMenu();

        }

        event.preventDefault();

    }

);

window.addEventListener(

    'storage',

    event => {

        if (
            event.key ===
            'projectMinecraft.playerUsername'
        ) {

            updatePlayerIdentity();

        }

    }

);

export function setupPause(

    gameRenderer,

    gameCamera,

    gameLighting

) {

    renderer =
        gameRenderer;

    camera =
        gameCamera;

    lighting =
        gameLighting;

    if (!pointerLockListenerInstalled) {
        document.addEventListener(
            'pointerlockchange',
            handleGameplayPointerLockChange
        );
        pointerLockListenerInstalled = true;
    }

    gameplayPointerWasLocked =
        document.pointerLockElement ===
        renderer?.domElement;

    // Preserve the shared menu/pause setting. The default is 60, but an
    // explicit player choice must never be overwritten when the pause system
    // starts.
    settings.fov =
        THREE.MathUtils.clamp(
            Number(settings.fov) || DEFAULT_SETTINGS.fov,
            30,
            120
        );

    paused = false;
    document.body.classList.remove('pause-open');
    pauseMenu.style.display = 'none';
    optionsScreen.style.display = 'none';
    videoScreen.style.display = 'none';
    resetGameplayInput();
    dispatchPauseState();

    applyFOV();

    applyLightingSettings();

    updateOptionsUI();

    updateVideoUI();

    updatePlayerIdentity();

    // The 3D pause preview is intentionally lazy. Creating a second WebGL
    // context during game boot increases GPU pressure and was one of the
    // conditions that could lead Chromium/Edge to show its white 'sad canvas'.
    // It is created only when the player actually opens the pause menu.

}

export function isPaused() {

    return paused;

}

export function getGameSettings() {

    return {
        ...settings
    };

}

window.addEventListener(

    'beforeunload',

    () => {

        stopPausePreview();

        if (
            previewModel
        ) {

            disposePlayerModel(
                previewModel
            );

            previewModel =
                null;

        }

        if (
            previewRenderer
        ) {

            previewRenderer.dispose();

            previewRenderer =
                null;

        }

    }

);
