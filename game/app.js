import * as THREE from 'three';

import {
    createWorld
} from './core/world.js';

import {
    createPlayer,
    updatePlayer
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

import * as pauseSystem from './ui/pause.js';

import {
    setupCheats
} from './ui/cheats.js';

import {
    updateBlockRenderDistance,
    updateWorldStreaming,
    getVisibleBlockRenderMeshes
} from './world/world_generator.js';

import {
    updateEnvironmentMaterials,
    waitForBlockTexturesReady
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
    setupHUD
} from './ui/hud.js';

import {
    setupGameChat
} from './ui/chat.js';

import {
    setupInventorySystem
} from './items/inventory.js';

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

const camera =
    new THREE.PerspectiveCamera(
        40,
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

document.body.appendChild(
    renderer.domElement
);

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

if (activeWorld?.id) {
    touchWorld(activeWorld.id);
}

const hudSystem =
    setupHUD({
        scene,
        player,
        camera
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
let multiplayerSystem = null;
let unifiedChatSystem = null;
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
        Boolean(unifiedChatSystem?.isOpen?.()) ||
        Boolean(multiplayerSystem?.isChatOpen?.()) ||
        document.body.classList.contains('inventory-open') ||
        document.body.classList.contains('game-chat-open')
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
        gameMode: initialGameMode
    });

scene.userData.inventorySystem =
    inventorySystem;

const playerVisuals =
    await createPlayerVisuals({

        player,

        camera,

        renderer,

        keys,

        cameraSystem,

        getHeldItem: () =>
            inventorySystem
                ?.getSelectedStack?.()
                ?.type || null

    });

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
            onBlockAction: action => {
                markWorldDirty();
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

cheatsSystem =
    setupCheats({
        scene,
        player,
        camera,
        blocks,
        lighting,
        enabled: cheatsEnabled,
        useConsole: false,
        onOutput: (message, type = 'system') => {
            unifiedChatSystem?.addLine?.(
                message,
                type
            );
        },
        onClear: () => {
            unifiedChatSystem?.clear?.();
        },
        onGameModeChange: mode => {
            inventorySystem.setGameMode(mode);
        }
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
            () => keys.getLookPitch?.() ?? camera.rotation.x,
        onCommand: command =>
            Boolean(
                cheatsSystem?.execute?.(
                    command
                )
            )
    });

if (multiplayerSystem) {
    unifiedChatSystem =
        multiplayerSystem;
}
else {
    unifiedChatSystem =
        setupGameChat({
            renderer
        });

    unifiedChatSystem.setSubmitHandler(
        value => {
            const text = String(value || '').trim();
            if (!text) return true;

            if (text.startsWith('/')) {
                const handled =
                    Boolean(
                        cheatsSystem?.execute?.(
                            text
                        )
                    );

                if (!handled) {
                    unifiedChatSystem.addLine(
                        cheatsEnabled
                            ? 'Comando desconhecido. Use /help para ver os comandos disponíveis.'
                            : 'Comandos/cheats estão desativados neste mundo.',
                        'error'
                    );
                }

                return true;
            }

            unifiedChatSystem.addLine(
                `<Player> ${text}`,
                'chat'
            );

            return true;
        }
    );
}

scene.userData
    .requestShadowUpdate =
    () => {

        renderer
            .shadowMap
            .needsUpdate =
            true;

    };

let renderDistanceBlocks =
    48;

let shadowRefreshInterval =
    0.12;

let shadowTimer =
    0;

let previousGraphicsMode =
    null;

let previousRenderDistance =
    null;

function applyPerformanceSettings() {

    const settings =
        getSettings();

    const graphics =
        settings.graphics ||
        'Fancy';

    const requestedDistance =
        Number(
            settings.renderDistance ??
            12
        );

    const safeDistance =
        Number.isFinite(
            requestedDistance
        )
            ? requestedDistance
            : 12;

    const newDistance =
        THREE.MathUtils.clamp(
            safeDistance *
            4,

            16,

            128
        );

    if (
        graphics !==
        previousGraphicsMode
    ) {

        previousGraphicsMode =
            graphics;

        const fast =
            String(
                graphics
            )
                .toLowerCase() ===
            'fast';

        renderer.setPixelRatio(
            Math.min(
                window.devicePixelRatio ||
                1,

                fast
                    ? 0.75
                    : 1
            )
        );

        shadowRefreshInterval =
            fast
                ? 0.25
                : 0.12;

        setShadowQuality(
            lighting,

            fast
                ? 512
                : 1024
        );

        // Point lights são um dos custos mais altos à noite em GPUs fracas.
        // No modo Fast mantemos as três fontes locais mais próximas; no Fancy
        // o limite original continua disponível.
        lighting.localLights?.forEach(
            (light, index) => {
                light.visible =
                    !fast || index < 3;
            }
        );

        renderer
            .shadowMap
            .needsUpdate =
            true;

    }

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

function renderGameFrame() {

    renderer.render(
        scene,
        camera
    );

    const viewmodelCamera =
        playerVisuals?.viewmodelCamera;

    if (
        !viewmodelCamera ||
        !playerVisuals?.handModel?.visible
    ) {
        return;
    }

    const previousAutoClear =
        renderer.autoClear;

    renderer.autoClear =
        false;

    renderer.clearDepth();

    renderer.render(
        scene,
        viewmodelCamera
    );

    renderer.autoClear =
        previousAutoClear;

}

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

    if (activeWorld?.id) {
        worldSaveTimer += delta;

        if (worldSaveTimer >= 5) {
            worldSaveTimer = 0;
            saveRuntimeWorld({
                worldId: activeWorld.id,
                scene,
                player,
                environment: {
                    time: lighting?.time,
                    weather: lighting?.weather
                }
            });
            worldSaveDirty = false;
        }
    }

    if (
        !paused
    ) {

        environmentTime +=
            delta;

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

    renderGameFrame();

}

window.ProjectMinecraftLoader?.setText?.(
    'FINALIZANDO MUNDO',
    initialGameMode === 'creative' ? 'MODO CRIATIVO' : 'MODO SURVIVAL'
);

animate();

async function waitForPlayableFirstFrame(timeoutMs = 20000) {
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

        renderGameFrame();

        const rendered = renderer.info.render.calls > 0;
        if (hasWorldGeometry && rendered) stableFrames += 1;
        else stableFrames = 0;

        if (stableFrames >= 3) return true;
    }

    return false;
}

(async () => {
    window.ProjectMinecraftLoader?.setText?.(
        'CARREGANDO TEXTURAS',
        initialGameMode === 'creative' ? 'PREPARANDO INVENTÁRIO CRIATIVO' : 'PREPARANDO MUNDO'
    );

    try {
        await waitForBlockTexturesReady(20000);
    }
    catch {}

    window.ProjectMinecraftLoader?.setText?.(
        'RENDERIZANDO MUNDO',
        'AGUARDANDO PRIMEIRO FRAME JOGÁVEL'
    );

    await waitForPlayableFirstFrame(20000);

    window.ProjectMinecraftLoader?.setText?.(
        'MUNDO PRONTO',
        initialGameMode === 'creative' ? 'MODO CRIATIVO' : 'MODO SURVIVAL'
    );

    window.ProjectMinecraftLoader?.hide?.();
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
            ?.updateViewmodelAspect?.(
                camera.aspect
            );

        renderer.setSize(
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
                }
            });
        }

        multiplayerSystem
            ?.dispose?.();

        if (!multiplayerSystem) {
            unifiedChatSystem
                ?.dispose?.();
        }

        cheatsSystem
            ?.dispose?.();

        cameraSystem
            .dispose();

        heldItemSystem
            .dispose();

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
