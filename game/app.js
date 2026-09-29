import * as THREE from 'three';

import {
    createWorld
} from './core/world.js';

import {
    createPlayer,
    updatePlayer,
    respawnPlayer
} from './player/player.js';

import {
    setupControls
} from './core/controls.js';

import {
    setupBlockSystem
} from './blocks/blocks.js';

import {
    createLighting,
    updateLighting,
    setShadowQuality,
    setWorldTime,
    setWeather
} from './world/lighting.js';

import {
    createGraphicsPipeline
} from './world/graphics_pipeline.js';

import * as pauseSystem from './ui/pause.js';

import {
    setupCheats
} from './ui/cheats.js';

import {
    updateBlockRenderDistance,
    updateWorldStreaming,
    getVisibleBlockRenderMeshes,
    ensureWorldReadyAt,
    getTerrainInfo,
    CHUNK_SIZE
} from './world/world_generator.js';

import {
    updateEnvironmentMaterials,
    waitForBlockTexturesReady,
    setBlockMaterialQuality
} from './blocks/block_textures.js';

import {
    getActiveWorld,
    deserializeWorldEdits,
    restorePlayerState,
    saveRuntimeWorld,
    touchWorld
} from './world/world_saves.js';

import {
    setupMultiplayer,
    getMultiplayerLaunchSession,
    getJoinWorldConfiguration
} from './multiplayer/multiplayer.js';


import {
    playGameMusic,
    updateWeatherAudio,
    stopWeatherAudioSystem
} from './audio/sound.js';

import {
    createPlayerCamera
} from './player/player_camera.js';

import {
    createPlayerVisuals
} from './player/player_visuals.js';

import {
    createHeldItemSystem
} from './player/held_item.js';

import {
    createArmorVisualSystem
} from './player/armor_visuals.js';

import {
    createCombatSystem
} from './combat/combat_system.js';

import {
    createFluidSimulator
} from './fluids/fluid_simulator.js';


import {
    setupHUD
} from './ui/hud.js';

import {
    setupInventorySystem
} from './items/inventory.js';

import {
    setupItemActionSystem
} from './items/item_actions.js';

import {
    setupAchievementSystem
} from './progression/achievements.js';

const scene =
    new THREE.Scene();

const multiplayerLaunch =
    getMultiplayerLaunchSession();

const activeWorld =
    multiplayerLaunch?.mode === 'join'
        ? null
        : getActiveWorld();

const legacyWorldConfig = (() => {
    try {
        return JSON.parse(
            localStorage.getItem('projectMinecraft.worldConfig') ||
            '{}'
        );
    }
    catch {
        return {};
    }
})();

const worldConfig =
    getJoinWorldConfiguration() ||
    activeWorld ||
    legacyWorldConfig;

scene.userData.initialWorldEdits =
    activeWorld
        ? deserializeWorldEdits(
            activeWorld.worldEdits
        )
        : new Map();

const launchParams =
    new URLSearchParams(
        window.location.search
    );

const requestedMode =
    launchParams.get('mode') ||
    worldConfig.gameMode;

const initialGameMode =
    requestedMode === 'creative'
        ? 'creative'
        : 'survival';

const requestedWorldType =
    launchParams.get('worldType') ||
    worldConfig.worldType;

const initialWorldType =
    requestedWorldType === 'superflat'
        ? 'superflat'
        : 'normal';

scene.userData.worldType =
    initialWorldType;

const cheatsEnabled =
    launchParams.has('cheats')
        ? launchParams.get('cheats') === '1'
        : Boolean(worldConfig.cheatsEnabled);

window.ProjectMinecraftLoader?.setText?.(
    'GERANDO TERRENO',
    String(worldConfig.worldName || 'NOVO MUNDO')
);
window.ProjectMinecraftLoader?.setProgress?.(8);

const gameplayLoadingStartedAt = performance.now();

const camera =
    new THREE.PerspectiveCamera(
        60,
        window.innerWidth /
            window.innerHeight,
        0.05,
        600
    );

camera.rotation.order =
    'YXZ';

const renderer =
    new THREE.WebGLRenderer({

        antialias:
            false,

        alpha:
            false,

        stencil:
            false,

        powerPreference:
            'high-performance'

    });

renderer.setSize(
    window.innerWidth,
    window.innerHeight
);

renderer.setPixelRatio(
    Math.min(
        window.devicePixelRatio ||
        1,
        1
    )
);

renderer.outputColorSpace =
    THREE.SRGBColorSpace;

renderer.toneMapping =
    THREE.ACESFilmicToneMapping;

renderer.toneMappingExposure =
    1;

renderer.shadowMap.enabled =
    true;

renderer.shadowMap.type =
    THREE.PCFSoftShadowMap;

renderer.shadowMap.autoUpdate =
    false;

renderer.shadowMap.needsUpdate =
    true;

renderer.domElement.classList.add(
    'game-renderer-canvas'
);

document.body.appendChild(
    renderer.domElement
);

const graphicsPipeline =
    createGraphicsPipeline({
        renderer,
        scene,
        camera
    });

const world =
    createWorld(
        scene
    );

const blocks =
    world.blocks;

const geometry =
    world.geometry;

const material =
    world.material;

const blockMap =
    scene.userData
        .blockMap;

window.ProjectMinecraftLoader?.setText?.(
    'CARREGANDO JOGADOR',
    initialGameMode === 'creative' ? 'MODO CRIATIVO' : 'MODO SURVIVAL'
);
window.ProjectMinecraftLoader?.setProgress?.(22);

const player =
    createPlayer(
        camera
    );

scene.add(
    player
);

scene.userData.player =
    player;

player.userData.gameMode =
    initialGameMode;

const restoredPlayerState =
    activeWorld
        ? restorePlayerState(
            player,
            activeWorld.playerState
        )
        : false;

if (
    !restoredPlayerState &&
    scene.userData
        .spawnPoint
) {

    player.position.copy(
        scene.userData
            .spawnPoint
    );

    if (initialGameMode === 'creative') {
        player.position.y += 1.05;
    }

}

if (scene.userData.spawnPoint?.isVector3) {
    player.userData.spawnPoint =
        scene.userData.spawnPoint.clone();
}

window.ProjectMinecraftLoader?.setText?.(
    'PREPARANDO CHUNK',
    'CARREGANDO A REGIÃO DO JOGADOR'
);
window.ProjectMinecraftLoader?.setProgress?.(38);

const initialTerrain =
    getTerrainInfo(
        scene,
        player.position.x,
        player.position.z
    );

ensureWorldReadyAt(
    scene,
    blocks,
    player.position,
    {
        includeUnderground:
            Number(player.position.y) <
            (Number(initialTerrain?.height) || player.position.y) - 2
    }
);

player.userData.lastSafePosition =
    player.position.clone();

if (activeWorld?.id) {
    touchWorld(activeWorld.id);
}

const hudSystem =
    setupHUD({
        scene,
        player,
        camera,
        renderer
    });

const lighting =
    createLighting(
        scene,
        blocks,
        renderer
    );

if (activeWorld?.environment) {
    if (Number.isFinite(activeWorld.environment.time)) {
        setWorldTime(
            lighting,
            activeWorld.environment.time
        );
    }

    if (activeWorld.environment.weather) {
        setWeather(
            lighting,
            activeWorld.environment.weather
        );
        lighting.automaticWeather = lighting.weatherEnabled !== false;
    }
}

if (
    typeof pauseSystem.setupPause ===
    'function'
) {

    pauseSystem.setupPause(
        renderer,
        camera,
        lighting
    );

}
else {

    setupPauseCompatibility();

}

let inventorySystem = null;
let achievementSystem = null;
let multiplayerSystem = null;
let cheatsSystem = null;
let worldSaveDirty = false;
let worldSaveTimer = 0;

function markWorldDirty() {
    worldSaveDirty = true;
}

function isPaused() {

    if (
        typeof pauseSystem
            .isPaused ===
        'function'
    ) {

        return Boolean(
            pauseSystem
                .isPaused()
        );

    }

    return false;

}

function isInputBlocked() {

    return (
        isPaused() ||
        Boolean(inventorySystem?.isOpen?.()) ||
        Boolean(multiplayerSystem?.isChatOpen?.()) ||
        Boolean(cheatsSystem?.isOpen?.()) ||
        document.body.classList.contains('game-chat-open') ||
        document.body.classList.contains('inventory-open') ||
        document.body.classList.contains('player-dead')
    );

}

function getSettings() {

    if (
        typeof pauseSystem
            .getGameSettings ===
        'function'
    ) {

        return (
            pauseSystem
                .getGameSettings() ||
            {}
        );

    }

    return {};

}

const keys =
    setupControls(
        renderer,
        player,
        camera,
        isInputBlocked
    );

const cameraSystem =
    createPlayerCamera({

        camera,

        player,

        blockMap,

        keys,

        getSettings

    });

inventorySystem =
    setupInventorySystem({
        scene,
        player,
        renderer,
        blockMap,
        gameMode: initialGameMode,
        onActivity: activity => {
            if (!activity?.type) return;
            const { type, ...detail } = activity;
            achievementSystem?.record?.(type, detail);
        }
    });

scene.userData.inventorySystem =
    inventorySystem;

achievementSystem =
    setupAchievementSystem({
        scene,
        player,
        worldId:
            activeWorld?.id ||
            worldConfig.worldId ||
            worldConfig.seed ||
            'legacy-world'
    });

const playerVisuals =
    await createPlayerVisuals({

        player,

        camera,

        renderer,

        lighting,

        keys,

        cameraSystem,

        getHeldItem: () =>
            inventorySystem
                ?.getSelectedStack?.()
                ?.type || null,

        combatInputOwned: true

    });

const deathScreen =
    document.getElementById(
        'player-death-screen'
    );

const deathCauseLabel =
    document.getElementById(
        'player-death-cause'
    );

const respawnButton =
    document.getElementById(
        'player-respawn-button'
    );

const deathMenuButton =
    document.getElementById(
        'player-death-menu-button'
    );

function getDeathMessage(cause) {
    switch (String(cause || '')) {
        case 'pvp': return 'Você foi derrotado por outro jogador.';
        case 'fall': return 'Você caiu de um lugar alto.';
        case 'void': return 'Você caiu no vazio.';
        case 'starvation': return 'Você morreu de fome.';
        case 'lava': return 'Você tentou nadar na lava.';
        case 'fire': return 'Você pegou fogo.';
        case 'drowning': return 'Você se afogou.';
        case 'mob': return 'Você foi derrotado por uma criatura.';
        default: return 'Você morreu.';
    }
}

function showDeathScreen(event) {
    document.body.classList.add('player-dead');
    document.exitPointerLock?.();

    if (deathCauseLabel) {
        deathCauseLabel.textContent =
            getDeathMessage(event?.detail?.cause);
    }

    if (deathScreen) {
        deathScreen.hidden = false;
        deathScreen.setAttribute('aria-hidden', 'false');
    }
}

function hideDeathScreen() {
    document.body.classList.remove('player-dead');
    if (deathScreen) {
        deathScreen.hidden = true;
        deathScreen.setAttribute('aria-hidden', 'true');
    }
}

function onPlayerDamage() {
    playerVisuals.flashDamage?.(280);
}

window.addEventListener(
    'project-minecraft-player-damage',
    onPlayerDamage
);

window.addEventListener(
    'project-minecraft-player-death',
    showDeathScreen
);

respawnButton?.addEventListener(
    'click',
    () => {
        const target =
            player.userData.spawnPoint?.isVector3
                ? player.userData.spawnPoint
                : scene.userData.spawnPoint;

        if (target?.isVector3) {
            window.ProjectMinecraftLoader?.show?.(
                'RENASCENDO',
                'PREPARANDO CHUNK DE SPAWN'
            );
            ensureWorldReadyAt(
                scene,
                blocks,
                target,
                { includeUnderground: false }
            );
        }

        respawnPlayer(player);
        hideDeathScreen();
        window.ProjectMinecraftLoader?.hide?.();
        renderer.domElement.requestPointerLock?.();
    }
);

deathMenuButton?.addEventListener(
    'click',
    () => {
        window.location.href = '/menu/';
    }
);

const heldItemSystem =
    createHeldItemSystem({
        worldModel:
            playerVisuals.worldModel,
        handModel:
            playerVisuals.handModel,
        getHeldItem: () =>
            inventorySystem
                ?.getSelectedStack?.()
                ?.type || null
    });

const worldArmorSystem =
    createArmorVisualSystem({
        model: playerVisuals.worldModel,
        getEquipment: () =>
            inventorySystem?.getEquipment?.() || null
    });

const handArmorSystem =
    createArmorVisualSystem({
        model: playerVisuals.handModel,
        getEquipment: () =>
            inventorySystem?.getEquipment?.() || null,
        firstPerson: true
    });

const itemActionSystem =
    setupItemActionSystem({
        scene,
        player,
        camera,
        inventory:
            inventorySystem,
        getMultiplayer:
            () => multiplayerSystem,
        onActivity:
            activity => {
                if (!activity?.type) return;
                const {
                    type,
                    ...detail
                } = activity;
                achievementSystem
                    ?.record
                    ?.(type, detail);
            }
    });

window.addEventListener(
    'project-minecraft-path-made',
    event => {
        achievementSystem
            ?.record
            ?.(
                'make_path',
                event.detail || {}
            );
    }
);

const blockSystem =
    setupBlockSystem(
        renderer,
        camera,
        scene,
        blocks,
        geometry,
        material,
        player,
        {
            inventory: inventorySystem,
            cameraSystem,
            itemActions:
                itemActionSystem,
            onBlockAction: action => {
                markWorldDirty();

                if (action?.type === 'remove') {
                    achievementSystem?.record?.('block_break', {
                        blockType: action.previousType || null,
                        x: action.x,
                        y: action.y,
                        z: action.z
                    });
                }
                else if (action?.type === 'place') {
                    achievementSystem?.record?.('block_place', {
                        blockType: action.blockType || null,
                        x: action.x,
                        y: action.y,
                        z: action.z
                    });
                }

                multiplayerSystem?.sendBlockAction?.(
                    action
                );
            },
            onMiningIntent: intent => {
                multiplayerSystem?.sendMiningIntent?.(
                    intent
                );
            }
        }
    );

scene.userData.blockSystem = blockSystem;

const fluidSystem =
    createFluidSimulator({
        scene,
        blocks
    });

multiplayerSystem =
    setupMultiplayer({
        scene,
        player,
        renderer,
        blockSystem,
        lighting,
        world:
            activeWorld ||
            worldConfig,
        onWorldDirty:
            markWorldDirty,
        getPlayerMotion:
            () => playerVisuals.getMotionState(),
        getLookPitch:
            () => keys.getLookPitch?.() ?? camera.rotation.x
    });

// Hostile/passive entity spawning is temporarily disabled.
// The mob implementation stays in the repository so it can return later
// without affecting world saves or the rest of the combat system.

const combatSystem =
    createCombatSystem({
        scene,
        player,
        camera,
        renderer,
        inventory: inventorySystem,
        playerVisuals,
        multiplayer: multiplayerSystem
    });

cheatsSystem =
    setupCheats({
        scene,
        player,
        camera,
        renderer,
        blocks,
        lighting,
        enabled: cheatsEnabled,
        uiEnabled: !multiplayerSystem,
        bindKeys: !multiplayerSystem,
        messageSink: multiplayerSystem
            ? (message, kind) => multiplayerSystem.addChatLine?.(message, kind)
            : null,
        onGameModeChange: mode => {
            inventorySystem.setGameMode(mode);
        }
    });

scene.userData
    .requestShadowUpdate =
    () => {

        // Chunk streaming can finish several chunks back-to-back. Mark the
        // shadow atlas dirty and let the normal shadow cadence batch those
        // updates instead of forcing an expensive shadow render per chunk.
        scene.userData.shadowMapDirty =
            true;

    };

let renderDistanceBlocks =
    160;

let shadowRefreshInterval =
    0.28;

let shadowTimer =
    0;

let previousGraphicsMode =
    null;

let previousAntiAliasingMode =
    null;

let previousRenderDistance =
    null;

let baseRenderPixelRatio =
    1;

let currentRenderPixelRatio =
    1;

let adaptiveResolutionTimer =
    0;

let smoothedFrameMs =
    16.6;

// -------------------------------------------------------------------------
// WebGL context resilience
// -------------------------------------------------------------------------
// Chromium displays a white "sad canvas" when the GPU process/context is
// lost or WebGL becomes temporarily unavailable.  The game previously had no
// user-facing recovery state, so the HUD survived while every WebGL surface
// appeared as a white rectangle.  Three.js restores its own GL state; here we
// pause expensive world work, refresh the post stack after restoration and
// provide a safe reload fallback if the browser cannot recover the GPU.
let webglContextLost = false;
let webglRecoveryTimer = null;

const webglRecoveryOverlay = document.createElement('div');
webglRecoveryOverlay.id = 'webgl-recovery-overlay';
webglRecoveryOverlay.innerHTML = `
    <div class="webgl-recovery-card">
        <strong>RESTAURANDO RENDERIZAÇÃO</strong>
        <span>A GPU está reiniciando o mundo. Seus dados continuam salvos.</span>
        <button type="button" hidden>RECARREGAR JOGO</button>
    </div>
`;
document.body.appendChild(webglRecoveryOverlay);

const webglReloadButton = webglRecoveryOverlay.querySelector('button');
webglReloadButton?.addEventListener('click', () => {
    window.location.reload();
});

function recordGraphicsEvent(kind) {
    try {
        const previous = JSON.parse(
            localStorage.getItem('projectMinecraft.graphics.diagnostics') || '{}'
        ) || {};
        const next = {
            ...previous,
            [kind]: new Date().toISOString(),
            contextLossCount:
                kind === 'lastContextLost'
                    ? (Number(previous.contextLossCount) || 0) + 1
                    : Number(previous.contextLossCount) || 0
        };
        localStorage.setItem(
            'projectMinecraft.graphics.diagnostics',
            JSON.stringify(next)
        );
        window.__pmGraphicsDiagnostics = next;
    }
    catch {
        // Diagnostics must never affect gameplay.
    }
}

renderer.domElement.addEventListener(
    'webglcontextlost',
    event => {
        event.preventDefault();
        webglContextLost = true;
        scene.userData.webglContextLost = true;
        document.body.classList.add('webgl-context-lost');
        webglRecoveryOverlay.classList.add('visible');
        if (webglReloadButton) webglReloadButton.hidden = true;
        clearTimeout(webglRecoveryTimer);
        webglRecoveryTimer = window.setTimeout(() => {
            if (webglContextLost && webglReloadButton) {
                webglReloadButton.hidden = false;
            }
        }, 4500);
        recordGraphicsEvent('lastContextLost');
        console.warn('[Graphics] WebGL context lost; aguardando restauração da GPU.');
    },
    false
);

renderer.domElement.addEventListener(
    'webglcontextrestored',
    () => {
        webglContextLost = false;
        scene.userData.webglContextLost = false;
        clearTimeout(webglRecoveryTimer);

        // Re-sync canvas/composer dimensions and the expensive resources that
        // depend on the restored context.  Three.js re-creates textures and
        // buffers lazily after its own context-restored handler runs.
        renderer.setSize(
            Math.max(1, window.innerWidth),
            Math.max(1, window.innerHeight),
            false
        );
        applyCurrentPixelRatio(currentRenderPixelRatio);
        graphicsPipeline.resize(
            Math.max(1, window.innerWidth),
            Math.max(1, window.innerHeight)
        );
        renderer.shadowMap.needsUpdate = true;
        scene.userData.requestShadowUpdate?.();
        scene.userData.requestLocalLightRefresh?.();

        requestAnimationFrame(() => {
            requestAnimationFrame(() => {
                document.body.classList.remove('webgl-context-lost');
                webglRecoveryOverlay.classList.remove('visible');
            });
        });

        recordGraphicsEvent('lastContextRestored');
        console.info('[Graphics] WebGL context restored.');
    },
    false
);

function applyCurrentPixelRatio(nextPixelRatio) {
    const safe =
        THREE.MathUtils.clamp(
            Number(nextPixelRatio) || 1,
            0.55,
            Math.max(0.55, baseRenderPixelRatio)
        );

    currentRenderPixelRatio =
        safe;

    renderer.setPixelRatio(
        safe
    );

    graphicsPipeline
        .setPixelRatio(
            safe
        );
}

function updateAdaptiveResolution(delta, paused) {
    if (paused) {
        return;
    }

    const frameMs =
        Math.max(
            1,
            (Number(delta) || 0) * 1000
        );

    smoothedFrameMs +=
        (frameMs - smoothedFrameMs) * 0.08;

    scene.userData.smoothedFrameMs =
        smoothedFrameMs;

    adaptiveResolutionTimer +=
        Number(delta) || 0;

    if (
        adaptiveResolutionTimer <
        0.65
    ) {
        return;
    }

    adaptiveResolutionTimer =
        0;

    const settings =
        getSettings();

    const brightness =
        THREE.MathUtils.clamp(
            Number(settings.brightness ?? 50),
            0,
            100
        );

    // Keep 50% visually identical to the original exposure while allowing
    // darker caves/screens to be lifted without flattening the entire scene.
    renderer.toneMappingExposure =
        0.65 +
        brightness /
            100 *
            0.70;

    const graphics =
        String(
            settings.graphics || 'Fancy'
        ).toLowerCase();

    const antiAliasingScale =
        getAntiAliasingRenderScale(
            settings.antiAliasing
        );

    // Highest-quality mode keeps its native render scale. Performance work is
    // handled by chunk scheduling and shadow cadence instead of silently
    // lowering image quality while the player moves.
    if (graphics === 'cinematic') {
        if (
            Math.abs(
                currentRenderPixelRatio -
                baseRenderPixelRatio
            ) >= 0.02
        ) {
            applyCurrentPixelRatio(
                baseRenderPixelRatio
            );
        }
        return;
    }

    const minPixelRatio =
        Math.min(
            baseRenderPixelRatio,
            (
                graphics === 'fast'
                    ? 0.62
                    : graphics === 'cinematic'
                        ? 0.80
                        : 0.78
            ) * Math.min(
                1.10,
                antiAliasingScale
            )
        );

    let nextPixelRatio =
        currentRenderPixelRatio;

    if (
        smoothedFrameMs > 24.0
    ) {
        nextPixelRatio -=
            0.06;
    }
    else if (
        smoothedFrameMs < 16.0 &&
        currentRenderPixelRatio <
            baseRenderPixelRatio - 0.01
    ) {
        nextPixelRatio +=
            0.04;
    }

    nextPixelRatio =
        THREE.MathUtils.clamp(
            nextPixelRatio,
            minPixelRatio,
            baseRenderPixelRatio
        );

    if (
        Math.abs(
            nextPixelRatio -
                currentRenderPixelRatio
        ) >= 0.02
    ) {
        applyCurrentPixelRatio(
            nextPixelRatio
        );
    }
}

function getAntiAliasingRenderScale(
    value
) {
    const normalized =
        value === false || value == null
            ? 'off'
            : value === true
                ? '4x'
                : String(value).toLowerCase();

    if (normalized === '16x') return 1.22;
    if (normalized === '8x') return 1.14;
    if (normalized === '4x') return 1.07;
    if (normalized === '2x') return 1.02;
    return 1;
}

function applyPerformanceSettings() {

    const settings =
        getSettings();

    const graphics =
        settings.graphics ||
        'Fancy';

    const requestedDistance =
        Number(
            settings.renderDistance ??
            40
        );

    const safeDistance =
        Number.isFinite(
            requestedDistance
        )
            ? requestedDistance
            : 40;

    const newDistance =
        THREE.MathUtils.clamp(
            safeDistance *
            4,

            16,

            200
        );

    const normalizedGraphics =
        String(
            graphics
        ).toLowerCase();

    const fast =
        normalizedGraphics ===
        'fast';

    const cinematic =
        normalizedGraphics ===
        'cinematic';

    const qualityMode =
        cinematic
            ? 'Cinematic'
            : fast
                ? 'Fast'
                : 'Fancy';

    if (
        graphics !==
            previousGraphicsMode ||
        settings.antiAliasing !==
            previousAntiAliasingMode
    ) {

        previousGraphicsMode =
            graphics;

        previousAntiAliasingMode =
            settings.antiAliasing;

        const devicePixelRatio =
            window.devicePixelRatio ||
            1;

        const width =
            Math.max(
                1,
                window.innerWidth || 1
            );

        // Cinematic raises geometric resolution, but keeps a sane cap on
        // very high-resolution displays so the post stack does not allocate
        // absurdly large half-float buffers.
        const cinematicPixelCap =
            width >= 2200
                ? 1.18
                : width >= 1600
                    ? 1.28
                    : 1.40;

        const antiAliasingScale =
            getAntiAliasingRenderScale(
                settings.antiAliasing
            );

        const baseModeRatio =
            fast
                ? 0.75
                : cinematic
                    ? cinematicPixelCap
                    : 1;

        const pixelRatio =
            Math.min(
                1.75,
                Math.max(
                    0.5,
                    baseModeRatio *
                        antiAliasingScale
                )
            );

        baseRenderPixelRatio =
            pixelRatio;

        adaptiveResolutionTimer =
            0;

        smoothedFrameMs =
            16.6;

        applyCurrentPixelRatio(
            pixelRatio
        );

        graphicsPipeline
            .setQuality(
                qualityMode
            );

        shadowRefreshInterval =
            fast
                ? 0.55
                : cinematic
                    ? 0.18
                    : 0.28;

        renderer
            .shadowMap
            .needsUpdate =
            true;

    }

    graphicsPipeline.setFeatures({
        ambientOcclusion:
            settings.ambientOcclusion !==
            false,
        bloom:
            settings.bloom !==
            false,
        antiAliasing:
            settings.antiAliasing
    });

    setBlockMaterialQuality(
        qualityMode,
        renderer,
        {
            smoothLighting:
                settings.smoothLighting !==
                false
        }
    );

    const requestedShadowQuality =
        String(
            settings.shadowQuality ||
            'Auto'
        ).toLowerCase();

    const automaticShadowSize =
        fast
            ? 1024
            : cinematic
                ? 4096
                : 2048;

    const shadowSize =
        requestedShadowQuality ===
            'low'
            ? 1024
            : requestedShadowQuality ===
                'high'
                ? 2048
                : requestedShadowQuality ===
                    'ultra'
                    ? 4096
                    : automaticShadowSize;

    if (
        Number(
            lighting.sun?.shadow
                ?.mapSize?.x
        ) !== shadowSize
    ) {
        setShadowQuality(
            lighting,
            shadowSize
        );
    }

    const requestedLocalLights =
        String(
            settings.localLights ||
            'Auto'
        ).toLowerCase();

    const automaticLocalLightCount =
        fast
            ? 3
            : cinematic
                ? 10
                : 7;

    const localLightCount =
        requestedLocalLights ===
            'low'
            ? 3
            : requestedLocalLights ===
                'high'
                ? 7
                : requestedLocalLights ===
                    'ultra'
                    ? 10
                    : automaticLocalLightCount;

    lighting.localLights?.forEach(
        (light, index) => {
            light.visible =
                index <
                localLightCount;
        }
    );

    if (
        newDistance !==
        previousRenderDistance
    ) {

        previousRenderDistance =
            newDistance;

        renderDistanceBlocks =
            newDistance;

        updateBlockRenderDistance(
            scene,
            player.position,
            renderDistanceBlocks
        );

        renderer
            .shadowMap
            .needsUpdate =
            true;

    }

}

applyPerformanceSettings();

window.addEventListener(
    'minecraft-settings-change',
    applyPerformanceSettings
);

updateBlockRenderDistance(
    scene,
    player.position,
    renderDistanceBlocks
);

updateWorldStreaming(
    scene,
    blocks,
    player.position,
    renderDistanceBlocks
);

let musicStarted =
    false;

function startMusic() {

    if (
        musicStarted
    ) {

        return;

    }

    musicStarted =
        true;

    playGameMusic({

        volume:
            0.7,

        loop:
            false

    });

}

window.addEventListener(
    'mousedown',
    startMusic,
    {
        once:
            true
    }
);

window.addEventListener(
    'keydown',
    startMusic,
    {
        once:
            true
    }
);

const clock =
    new THREE.Clock();

let environmentTime =
    0;

function animate() {

    requestAnimationFrame(
        animate
    );

    const delta =
        Math.min(
            clock.getDelta(),
            0.05
        );

    const paused =
        isPaused();

    multiplayerSystem?.update?.(
        delta
    );

    if (webglContextLost) {
        return;
    }

    itemActionSystem?.update?.(
        delta,
        paused
    );

    if (activeWorld?.id) {
        worldSaveTimer += delta;

        if (worldSaveTimer >= 5) {
            worldSaveTimer = 0;
            const savedWorld = saveRuntimeWorld({
                worldId: activeWorld.id,
                scene,
                player,
                environment: {
                    time: lighting?.time,
                    weather: lighting?.weather
                },
                includeWorldEdits: worldSaveDirty
            });
            if (savedWorld && worldSaveDirty) {
                worldSaveDirty = false;
            }
        }
    }

    if (
        !paused
    ) {

        environmentTime +=
            delta;

        scene.userData.smoothedFrameMs =
            smoothedFrameMs;

        updateWorldStreaming(
            scene,
            blocks,
            player.position,
            renderDistanceBlocks
        );

        updateBlockRenderDistance(
            scene,
            player.position,
            renderDistanceBlocks
        );

        keys.updateLook?.(
            delta
        );

        cameraSystem
            .prepareForPlayerUpdate();

        const terrainAtPlayer =
            getTerrainInfo(
                scene,
                player.position.x,
                player.position.z
            );

        ensureWorldReadyAt(
            scene,
            blocks,
            player.position,
            {
                includeUnderground:
                    Number(player.position.y) <
                    (Number(terrainAtPlayer?.height) || player.position.y) - 2
            }
        );

        fluidSystem.update(
            delta
        );

        updatePlayer(
            player,
            camera,
            keys,
            delta,
            false,
            blocks,
            blockMap
        );

        inventorySystem.update(
            delta
        );

        heldItemSystem.update();
        worldArmorSystem.update();
        handArmorSystem.update();
        combatSystem.update(delta);


        achievementSystem?.update?.(
            delta
        );

        cameraSystem
            .capturePlayerEyeHeight();

        updateLighting(
            lighting,
            scene,
            delta
        );

        updateWeatherAudio(
            lighting.weatherEnabled === false ? 'clear' : lighting.weather,
            delta
        );

        updateEnvironmentMaterials(
            environmentTime,
            lighting.windEnabled
        );

        shadowTimer +=
            delta;

        if (
            shadowTimer >=
            shadowRefreshInterval
        ) {

            shadowTimer =
                0;

            if (
                lighting.shadows &&
                lighting.sun
                    .castShadow
            ) {

                renderer
                    .shadowMap
                    .needsUpdate =
                    true;

                scene.userData.shadowMapDirty =
                    false;

            }

        }

    }

    cameraSystem.update(
        delta,
        paused
    );

    blockSystem.update(
        paused ? 0 : delta
    );

    hudSystem.update(
        delta,
        paused
    );

    if (
        !paused
    ) {

        playerVisuals.update(
            delta,
            environmentTime
        );

    }

    cameraSystem
        .enforceBeforeRender?.();

    updateAdaptiveResolution(
        delta,
        paused
    );

    graphicsPipeline.render(
        delta
    );

    // Dedicated first-person pass.  Its projection is fixed, so changing the
    // gameplay FOV never changes the apparent size of the arm or held item.
    playerVisuals
        .renderViewModel?.();

}

window.ProjectMinecraftLoader?.setText?.(
    'FINALIZANDO MUNDO',
    initialGameMode === 'creative' ? 'MODO CRIATIVO' : 'MODO SURVIVAL'
);
window.ProjectMinecraftLoader?.setProgress?.(62);

animate();

async function waitForPlayableFirstFrame(timeoutMs = 24000) {
    const started = performance.now();
    let stableFrames = 0;

    while (performance.now() - started < timeoutMs) {
        await new Promise(resolve => requestAnimationFrame(resolve));

        const meshes = getVisibleBlockRenderMeshes(scene);
        const hasWorldGeometry = meshes.some(mesh => {
            if (!mesh?.visible) return false;
            if (mesh.isInstancedMesh) return Number(mesh.count) > 0;
            return true;
        });

        const rendered = renderer.info.render.calls > 0;
        if (hasWorldGeometry && rendered) stableFrames += 1;
        else stableFrames = 0;

        if (stableFrames >= 5) return true;
    }

    return false;
}

function getInitialChunkKeys(radius = 2) {
    const chunkSize = Math.max(1, Number(CHUNK_SIZE) || 16);
    const centerX = Math.floor(player.position.x / chunkSize);
    const centerZ = Math.floor(player.position.z / chunkSize);
    const keys = [];

    for (let dx = -radius; dx <= radius; dx++) {
        for (let dz = -radius; dz <= radius; dz++) {
            if (dx * dx + dz * dz > (radius + 0.25) ** 2) continue;
            keys.push(`${centerX + dx},${centerZ + dz}`);
        }
    }

    return keys;
}

async function waitForInitialChunkNeighborhood(timeoutMs = 32000) {
    const started = performance.now();
    const wanted = getInitialChunkKeys(3);
    const required = Math.min(21, wanted.length);
    let bestLoaded = 0;

    while (performance.now() - started < timeoutMs) {
        const loaded = scene.userData.loadedTerrainChunks instanceof Set
            ? scene.userData.loadedTerrainChunks
            : new Set();

        let ready = 0;
        for (const key of wanted) {
            if (loaded.has(key)) ready += 1;
        }
        bestLoaded = Math.max(bestLoaded, ready);

        const ratio = Math.min(1, ready / Math.max(1, required));
        window.ProjectMinecraftLoader?.setProgress?.(80 + ratio * 10);
        window.ProjectMinecraftLoader?.setText?.(
            'PREPARANDO REGIÃO',
            `${ready}/${required} CHUNKS PRÓXIMOS`
        );

        if (ready >= required) return true;
        await new Promise(resolve => requestAnimationFrame(resolve));
    }

    return bestLoaded > 0;
}

async function warmInitialRenderer() {
    try {
        if (typeof renderer.compileAsync === 'function') {
            await renderer.compileAsync(scene, camera);
        }
        else if (typeof renderer.compile === 'function') {
            renderer.compile(scene, camera);
        }
    }
    catch {}
}

async function waitForInitialAssets() {
    const tasks = [];

    tasks.push(
        Promise.resolve()
            .then(() => waitForBlockTexturesReady(24000))
            .catch(() => null)
    );

    if (document.fonts?.ready) {
        tasks.push(
            Promise.race([
                document.fonts.ready.catch?.(() => null) || document.fonts.ready,
                new Promise(resolve => setTimeout(resolve, 6000))
            ])
        );
    }

    await Promise.all(tasks);
}

(async () => {
    window.ProjectMinecraftLoader?.show?.(
        'CARREGANDO ASSETS',
        initialGameMode === 'creative' ? 'PREPARANDO INVENTÁRIO CRIATIVO' : 'PREPARANDO MUNDO'
    );
    window.ProjectMinecraftLoader?.setProgress?.(70);

    await waitForInitialAssets();

    window.ProjectMinecraftLoader?.setText?.(
        'CARREGANDO CHUNKS',
        'PREPARANDO A ÁREA AO REDOR DO JOGADOR'
    );
    window.ProjectMinecraftLoader?.setProgress?.(80);

    await waitForInitialChunkNeighborhood(32000);

    window.ProjectMinecraftLoader?.setText?.(
        'PREPARANDO GRÁFICOS',
        'COMPILANDO MATERIAIS E ILUMINAÇÃO'
    );
    window.ProjectMinecraftLoader?.setProgress?.(92);

    await warmInitialRenderer();

    window.ProjectMinecraftLoader?.setText?.(
        'RENDERIZANDO MUNDO',
        'AGUARDANDO FRAMES ESTÁVEIS'
    );
    window.ProjectMinecraftLoader?.setProgress?.(96);

    await waitForPlayableFirstFrame(24000);

    // Evita um flash de loading instantâneo em máquinas muito rápidas. A tela
    // continua ligada ao carregamento real; este piso apenas dá tempo para a
    // transição visual terminar de forma limpa.
    const minimumGameplayLoadingMs = 2800;
    const elapsed = performance.now() - gameplayLoadingStartedAt;
    if (elapsed < minimumGameplayLoadingMs) {
        await new Promise(resolve => setTimeout(resolve, minimumGameplayLoadingMs - elapsed));
    }

    window.ProjectMinecraftLoader?.setText?.(
        'MUNDO PRONTO',
        initialGameMode === 'creative' ? 'MODO CRIATIVO' : 'MODO SURVIVAL'
    );
    window.ProjectMinecraftLoader?.setProgress?.(100);

    window.ProjectMinecraftLoader?.hide?.({ minVisibleMs: 2800 });
})();

window.addEventListener(
    'resize',
    () => {

        camera.aspect =
            window.innerWidth /
            window.innerHeight;

        camera
            .updateProjectionMatrix();

        playerVisuals
            .resizeViewModel?.(
                window.innerWidth,
                window.innerHeight
            );

        renderer.setSize(
            window.innerWidth,
            window.innerHeight
        );

        graphicsPipeline.resize(
            window.innerWidth,
            window.innerHeight
        );

        applyPerformanceSettings();

    }
);

window.addEventListener(
    'pagehide',
    () => {

        if (activeWorld?.id) {
            saveRuntimeWorld({
                worldId: activeWorld.id,
                scene,
                player,
                environment: {
                    time: lighting?.time,
                    weather: lighting?.weather
                },
                includeWorldEdits: worldSaveDirty
            });
        }

        itemActionSystem
            ?.dispose?.();

        multiplayerSystem
            ?.dispose?.();

        graphicsPipeline
            .dispose?.();

        cameraSystem
            .dispose();

        fluidSystem
            .dispose();


        achievementSystem
            ?.dispose?.();

        heldItemSystem
            .dispose();

        window.removeEventListener(
            'project-minecraft-player-damage',
            onPlayerDamage
        );
        window.removeEventListener(
            'project-minecraft-player-death',
            showDeathScreen
        );

        playerVisuals
            .dispose();

        hudSystem
            .dispose();

        stopWeatherAudioSystem();

    }
);

console.info(
    '[Project Minecraft] Vanilla Camera + Shoulder Camera carregadas.'
);
