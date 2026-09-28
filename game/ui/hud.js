import * as THREE from 'three';

import {
    getTerrainProfile,
    SEA_LEVEL
} from '../world/biomes.js';

import {
    getSavedPlayerSkin,
    onPlayerSkinChanged
} from '../player/player_skin.js';

const MAP_SIZE = 160;
const MAP_GRID = 40;
const MAP_CELL = MAP_SIZE / MAP_GRID;
const MAP_WORLD_STEP = 3;
const MAP_REBUILD_DISTANCE = 4;
const MAP_ROWS_PER_FRAME = 4;

const tempDirection =
    new THREE.Vector3();

const blockColors =
    Object.freeze({
        water: 0x3f76e4,
        sand: 0xd8c58b,
        red_sand: 0xb96b43,
        sandstone: 0xcdbb7d,
        red_sandstone: 0xb2643c,
        stone: 0x777777,
        cobblestone: 0x696969,
        gravel: 0x88847e,
        dirt: 0x765334,
        coarse_dirt: 0x6c4a2e,
        podzol: 0x705239,
        mud: 0x4f443f,
        clay: 0xa2a7b5,
        snow: 0xe9f1f2,
        snow_block: 0xe9f1f2,
        ice: 0xa8d8e8,
        packed_ice: 0x80b9d7,
        terracotta: 0x985f49,
        bricks: 0xa65745,
        brick_block: 0xa65745,
        oak_planks: 0xb58b58,
        spruce_planks: 0x76532f,
        birch_planks: 0xd2bf83,
        jungle_planks: 0xa87952,
        acacia_planks: 0xae6846,
        dark_oak_planks: 0x4d3522,
        glass: 0xa8c7c8
    });

function getHudPlayerName() {

    const keys = [
        'projectMinecraft.playerUsername',
        'project-minecraft-player-username',
        'minecraft.playerUsername',
        'playerUsername'
    ];

    for (const key of keys) {

        const value =
            globalThis.localStorage
                ?.getItem(key)
                ?.trim();

        if (value) {
            return value.slice(0, 24);
        }

    }

    return 'Player';

}

function createPlayerPortraitRenderer(
    canvas
) {

    if (!canvas) {
        return {
            refresh() {},
            dispose() {}
        };
    }

    const context =
        canvas.getContext(
            '2d'
        );

    if (!context) {
        return {
            refresh() {},
            dispose() {}
        };
    }

    context.imageSmoothingEnabled =
        false;

    let disposed = false;
    let image = null;

    function drawFrame() {

        if (
            disposed ||
            !image
        ) {
            return;
        }

        context.clearRect(
            0,
            0,
            canvas.width,
            canvas.height
        );

        const scale = 4;
        const size = 8 * scale;

        context.drawImage(
            image,
            8,
            8,
            8,
            8,
            0,
            0,
            size,
            size
        );

        context.drawImage(
            image,
            40,
            8,
            8,
            8,
            0,
            0,
            size,
            size
        );

    }

    function loadSkin(
        source = getSavedPlayerSkin()
    ) {

        if (disposed) {
            return;
        }

        const next = new Image();
        next.decoding = 'async';
        next.onload = () => {

            if (disposed) {
                return;
            }

            image = next;
            drawFrame();

        };

        next.onerror = () => {
            // Mantemos a última skin válida sem quebrar a HUD.
        };

        next.src = source;

    }

    loadSkin();

    const unsubscribe =
        onPlayerSkinChanged(
            skin => {
                loadSkin(skin);
            }
        );

    return {
        refresh: drawFrame,
        dispose() {
            disposed = true;
            unsubscribe?.();
        }
    };

}

function normalizeHeading(
    degrees
) {

    return (
        (
            degrees % 360
        ) + 360
    ) % 360;

}

function shortestAngle(
    degrees
) {

    let value =
        (
            degrees + 180
        ) % 360;

    if (
        value < 0
    ) {

        value += 360;

    }

    return value - 180;

}

const LOCATION_NAME_OVERRIDES =
    Object.freeze({
        plains: 'Planície',
        sunflower_plains: 'Campos Floridos',
        forest: 'Floresta',
        flower_forest: 'Floresta Florida',
        birch_forest: 'Bosque de Bétulas',
        old_growth_birch_forest: 'Bosque Antigo de Bétulas',
        taiga: 'Taiga',
        old_growth_taiga: 'Taiga Ancestral',
        snowy_taiga: 'Taiga Nevada',
        jungle: 'Selva',
        sparse_jungle: 'Selva Esparsa',
        bamboo_jungle: 'Selva de Bambu',
        savanna: 'Savana',
        savanna_plateau: 'Planalto da Savana',
        desert: 'Deserto',
        meadow: 'Pradaria',
        grove: 'Bosque',
        cherry_grove: 'Bosque de Cerejeiras',
        dark_forest: 'Floresta Densa',
        swamp: 'Pântano',
        mangrove_swamp: 'Manguezal',
        beach: 'Praia',
        stony_shore: 'Costa Rochosa',
        ocean: 'Oceano',
        deep_ocean: 'Oceano Profundo',
        river: 'Rio',
        frozen_river: 'Rio Congelado',
        snowy_plains: 'Planície Nevada',
        ice_spikes: 'Picos de Gelo',
        badlands: 'Terras Áridas',
        wooded_badlands: 'Terras Áridas Arborizadas',
        eroded_badlands: 'Terras Áridas Erodidas',
        windswept_hills: 'Colinas Ventosas',
        windswept_forest: 'Floresta Ventosa',
        frozen_peaks: 'Picos Gelados',
        jagged_peaks: 'Picos Escarpados',
        stony_peaks: 'Picos Rochosos'
    });

function prettifyLocationId(
    id
) {

    const key =
        String(
            id || ''
        )
            .trim()
            .toLowerCase();

    if (
        !key
    ) {

        return 'Ermos';

    }

    if (
        LOCATION_NAME_OVERRIDES[
            key
        ]
    ) {

        return LOCATION_NAME_OVERRIDES[
            key
        ];

    }

    return key
        .split('_')
        .map(
            part =>
                part
                    ? part[0].toUpperCase() +
                        part.slice(1)
                    : ''
        )
        .join(' ');

}

function hasCeilingAbove(
    blockMap,
    x,
    y,
    z,
    scanHeight = 16
) {

    if (!blockMap) {
        return false;
    }

    const start =
        Math.floor(y) + 2;

    const end =
        start + scanHeight;

    for (
        let sampleY = start;
        sampleY <= end;
        sampleY++
    ) {

        if (
            blockMap.has(
                `${x},${sampleY},${z}`
            )
        ) {

            return true;

        }

    }

    return false;

}

function scanNearbySurfaceFeatures(
    blockMap,
    originX,
    originZ,
    radius = 10,
    step = 2
) {

    const features = {
        crops: 0,
        flowers: 0,
        village: 0,
        trees: 0,
        water: 0
    };

    if (!blockMap) {
        return features;
    }

    for (
        let offsetZ = -radius;
        offsetZ <= radius;
        offsetZ += step
    ) {

        for (
            let offsetX = -radius;
            offsetX <= radius;
            offsetX += step
        ) {

            const worldX =
                Math.round(originX + offsetX);

            const worldZ =
                Math.round(originZ + offsetZ);

            const profile =
                getTerrainProfile(
                    worldX,
                    worldZ
                );

            const topBlock =
                getLoadedTopBlock(
                    blockMap,
                    worldX,
                    worldZ,
                    profile.height
                );

            const type =
                String(
                    topBlock?.userData?.blockType ||
                    profile.biome?.surface ||
                    ''
                ).toLowerCase();

            if (!type) {
                continue;
            }

            if (
                type.includes('wheat') ||
                type.includes('carrot') ||
                type.includes('potato') ||
                type.includes('beetroot') ||
                type.includes('pumpkin') ||
                type.includes('melon') ||
                type.includes('farmland') ||
                type.includes('hay')
            ) {
                features.crops++;
            }

            if (
                type.includes('flower') ||
                type.includes('dandelion') ||
                type.includes('tulip') ||
                type.includes('allium') ||
                type.includes('azure_bluet') ||
                type.includes('oxeye') ||
                type.includes('cornflower') ||
                type.includes('poppy') ||
                type.includes('blue_orchid') ||
                type.includes('rose_bush') ||
                type.includes('sunflower') ||
                type.includes('lilac')
            ) {
                features.flowers++;
            }

            if (
                type.includes('lantern') ||
                type.includes('bell') ||
                type.includes('farmland') ||
                type.includes('hay') ||
                type.includes('path') ||
                type.includes('fence') ||
                type.includes('door') ||
                type.includes('planks') ||
                type.includes('glass_pane') ||
                type.includes('bed')
            ) {
                features.village++;
            }

            if (
                type.includes('log') ||
                type.includes('leaves') ||
                type.includes('mushroom')
            ) {
                features.trees++;
            }

            if (
                type.includes('water')
            ) {
                features.water++;
            }

        }

    }

    return features;

}

function classifyCurrentLocation(
    blockMap,
    playerPosition
) {

    const worldX =
        Math.round(
            playerPosition.x
        );

    const worldY =
        Math.round(
            playerPosition.y
        );

    const worldZ =
        Math.round(
            playerPosition.z
        );

    const profile =
        getTerrainProfile(
            worldX,
            worldZ
        );

    const biomeName =
        prettifyLocationId(
            profile.biome?.id
        );

    const features =
        scanNearbySurfaceFeatures(
            blockMap,
            worldX,
            worldZ
        );

    const undergroundDepth =
        profile.height - playerPosition.y;

    const enclosed =
        hasCeilingAbove(
            blockMap,
            worldX,
            worldY,
            worldZ,
            18
        );

    if (
        undergroundDepth >= 4 &&
        enclosed
    ) {

        return {
            key: `cave:${profile.biome?.id || 'generic'}`,
            title: undergroundDepth > 16
                ? 'Profundezas'
                : 'Caverna',
            subtitle: `Subsolo • ${biomeName}`
        };

    }

    if (
        features.village >= 9 ||
        (
            features.crops >= 6 &&
            features.village >= 4
        )
    ) {

        return {
            key: `village:${profile.biome?.id || 'generic'}`,
            title: 'Vila',
            subtitle: `${biomeName} • vida acolhedora`
        };

    }

    if (
        features.crops >= 10
    ) {

        return {
            key: `fields:${profile.biome?.id || 'generic'}`,
            title: 'Campos Cultivados',
            subtitle: `${biomeName} • abundância rural`
        };

    }

    if (
        features.flowers >= 10
    ) {

        return {
            key: `garden:${profile.biome?.id || 'generic'}`,
            title: 'Jardins Selvagens',
            subtitle: `${biomeName} • natureza vibrante`
        };

    }

    return {
        key: `biome:${profile.biome?.id || 'generic'}`,
        title: biomeName,
        subtitle: profile.height <= SEA_LEVEL + 1
            ? 'Exploração costeira'
            : profile.height >= 90
                ? 'Terras elevadas'
                : 'Mundo aberto'
    };

}

function colorToRgb(
    value
) {

    return {
        r:
            (
                value >> 16
            ) & 255,

        g:
            (
                value >> 8
            ) & 255,

        b:
            value & 255
    };

}

function shadeColor(
    value,
    factor
) {

    const {
        r,
        g,
        b
    } =
        colorToRgb(
            value
        );

    return `rgb(${Math.max(0, Math.min(255, Math.round(r * factor)))}, ${Math.max(0, Math.min(255, Math.round(g * factor)))}, ${Math.max(0, Math.min(255, Math.round(b * factor)))})`;

}

function coordinateNoise(
    x,
    z
) {

    const value =
        Math.sin(
            x * 12.9898 +
            z * 78.233
        ) *
        43758.5453;

    return value -
        Math.floor(
            value
        );

}

function getSurfaceColor(
    blockType,
    profile
) {

    const type =
        String(
            blockType || ''
        ).toLowerCase();

    if (
        type.includes(
            'water'
        )
    ) {

        return (
            profile.biome
                ?.waterColor ??
            blockColors.water
        );

    }

    if (
        type.includes(
            'leaves'
        ) ||
        type.includes(
            'vine'
        )
    ) {

        return (
            profile.biome
                ?.foliageColor ??
            0x6f9f45
        );

    }

    if (
        type.includes(
            'grass'
        ) ||
        type.includes(
            'fern'
        ) ||
        type.includes(
            'flower'
        )
    ) {

        return (
            profile.biome
                ?.grassColor ??
            0x83ad55
        );

    }

    if (
        type.includes(
            'log'
        ) ||
        type.includes(
            'wood'
        )
    ) {

        return 0x5b4329;

    }

    if (
        blockColors[
            type
        ] !== undefined
    ) {

        return blockColors[
            type
        ];

    }

    for (
        const [
            name,
            color
        ] of
        Object.entries(
            blockColors
        )
    ) {

        if (
            type.includes(
                name
            )
        ) {

            return color;

        }

    }

    const surface =
        String(
            profile.biome
                ?.surface ||
            ''
        ).toLowerCase();

    if (
        profile.height <
        SEA_LEVEL
    ) {

        return (
            profile.biome
                ?.waterColor ??
            blockColors.water
        );

    }

    if (
        surface.includes(
            'sand'
        )
    ) {

        return surface.includes(
            'red'
        )
            ? blockColors.red_sand
            : blockColors.sand;

    }

    if (
        surface.includes(
            'stone'
        ) ||
        surface.includes(
            'gravel'
        )
    ) {

        return blockColors.stone;

    }

    if (
        surface.includes(
            'snow'
        )
    ) {

        return blockColors.snow;

    }

    return (
        profile.biome
            ?.grassColor ??
        0x83ad55
    );

}

function getLoadedTopBlock(
    blockMap,
    x,
    z,
    terrainHeight
) {

    if (
        !blockMap
    ) {

        return null;

    }

    const top =
        Math.min(
            170,
            Math.ceil(
                Math.max(
                    terrainHeight,
                    SEA_LEVEL
                )
            ) + 18
        );

    const bottom =
        Math.floor(
            terrainHeight
        ) - 4;

    for (
        let y = top;
        y >= bottom;
        y--
    ) {

        const block =
            blockMap.get(
                `${x},${y},${z}`
            );

        if (
            block
        ) {

            return block;

        }

    }

    return null;

}

function drawPlayerMarker(
    context,
    heading,
    x = MAP_SIZE / 2,
    y = MAP_SIZE / 2,
    fillColor = '#f4e6a7',
    markerScale = 1
) {

    context.save();

    context.translate(
        x,
        y
    );

    context.scale(
        markerScale,
        markerScale
    );

    context.rotate(
        THREE.MathUtils.degToRad(
            heading
        )
    );

    context.beginPath();
    context.moveTo(
        0,
        -7
    );
    context.lineTo(
        5.5,
        6
    );
    context.lineTo(
        0,
        3.5
    );
    context.lineTo(
        -5.5,
        6
    );
    context.closePath();

    context.fillStyle =
        'rgba(0, 0, 0, 0.72)';

    context.fill();

    context.scale(
        0.72,
        0.72
    );

    context.beginPath();
    context.moveTo(
        0,
        -7
    );
    context.lineTo(
        5.5,
        6
    );
    context.lineTo(
        0,
        3.5
    );
    context.lineTo(
        -5.5,
        6
    );
    context.closePath();

    context.fillStyle =
        fillColor;

    context.fill();

    context.restore();

}


function drawCompass(
    context,
    canvas,
    heading,
    playerMarkers = []
) {

    const width =
        canvas.width;

    const height =
        canvas.height;

    const center =
        width / 2;

    const pixelsPerDegree =
        2.25;

    context.clearRect(
        0,
        0,
        width,
        height
    );

    for (
        let angle = 0;
        angle < 360;
        angle += 15
    ) {

        const difference =
            shortestAngle(
                angle - heading
            );

        const x =
            center +
            difference *
                pixelsPerDegree;

        if (
            x < -16 ||
            x > width + 16
        ) {

            continue;

        }

        const distance =
            Math.abs(
                x - center
            ) /
            center;

        const alpha =
            Math.max(
                0,
                1 -
                    Math.pow(
                        distance,
                        1.65
                    )
            );

        const cardinal =
            angle % 90 === 0;

        const diagonal =
            !cardinal &&
            angle % 45 === 0;

        context.globalAlpha =
            alpha *
            (
                cardinal
                    ? 0.96
                    : diagonal
                        ? 0.58
                        : 0.36
            );

        context.fillStyle =
            '#f6f1df';

        const tickHeight =
            cardinal
                ? 8
                : diagonal
                    ? 6
                    : 4;

        context.fillRect(
            Math.round(
                x
            ),
            height -
                10 -
                tickHeight,
            1,
            tickHeight
        );

        if (
            cardinal
        ) {

            const labels = {
                0: 'N',
                90: 'E',
                180: 'S',
                270: 'W'
            };

            context.font =
                '10px Minecraftia, monospace';

            context.textAlign =
                'center';

            context.textBaseline =
                'top';

            context.fillText(
                labels[
                    angle
                ],
                Math.round(
                    x
                ),
                3
            );

        }

    }

    // Multiplayer bearings live on the same heading scale as the compass.
    // Only markers that are inside the visible compass strip are drawn; this
    // keeps the HUD readable when a busy room has several remote players.
    const visibleMarkers = Array.isArray(playerMarkers)
        ? playerMarkers
            .filter(marker => Number.isFinite(Number(marker?.bearing)))
            .sort((a, b) => (Number(a.distance) || Infinity) - (Number(b.distance) || Infinity))
            .slice(0, 6)
        : [];

    for (const marker of visibleMarkers) {
        const difference = shortestAngle(Number(marker.bearing) - heading);
        const rawX = center + difference * pixelsPerDegree;
        if (rawX < 7 || rawX > width - 7) continue;

        const distance = Math.max(0, Number(marker.distance) || 0);
        const alpha = THREE.MathUtils.clamp(1 - distance / 240, 0.45, 0.95);

        context.save();
        context.globalAlpha = alpha;
        context.translate(Math.round(rawX), height - 14);
        context.rotate(Math.PI / 4);
        context.fillStyle = '#6fe7ff';
        context.shadowColor = 'rgba(0, 0, 0, 0.72)';
        context.shadowBlur = 2;
        context.fillRect(-3, -3, 6, 6);
        context.restore();
    }

    context.globalAlpha =
        1;

    context.fillStyle =
        '#e7cf79';

    context.beginPath();
    context.moveTo(
        center,
        height - 5
    );
    context.lineTo(
        center - 3,
        height - 10
    );
    context.lineTo(
        center + 3,
        height - 10
    );
    context.closePath();
    context.fill();

}

export function setupHUD({
    scene,
    player,
    camera,
    renderer
} = {}) {

    const minimap =
        document.getElementById(
            'minimap-canvas'
        );

    const compass =
        document.getElementById(
            'hud-compass-canvas'
        );

    const worldTimeLabel =
        document.getElementById(
            'minimap-world-time'
        );

    const weatherIcon =
        document.getElementById(
            'minimap-weather-icon'
        );

    const healthContainer =
        document.getElementById(
            'health'
        );

    const healthBarFill =
        document.getElementById(
            'player-health-bar-fill'
        );

    const healthValue =
        document.getElementById(
            'player-health-value'
        );

    const healthName =
        document.getElementById(
            'player-health-name'
        );

    const portraitCanvas =
        document.getElementById(
            'player-health-portrait'
        );

    const hungerContainer =
        document.getElementById(
            'hunger'
        );

    const hungerBarFill =
        document.getElementById(
            'player-hunger-bar-fill'
        );

    const hungerValue =
        document.getElementById(
            'player-hunger-value'
        );

    const hudRoot =
        document.getElementById(
            'status'
        );

    const locationCurrent =
        document.getElementById(
            'hud-location-current'
        );

    const locationDiscovery =
        document.getElementById(
            'hud-location-discovery'
        );

    const locationTitle =
        document.getElementById(
            'hud-location-title'
        );

    const locationSubtitle =
        document.getElementById(
            'hud-location-subtitle'
        );

    if (healthName) {
        healthName.textContent =
            getHudPlayerName();
    }

    const portraitRenderer =
        createPlayerPortraitRenderer(
            portraitCanvas
        );

    let lastHealth = -1;
    let lastMaxHealth = -1;
    let lastHunger = -1;
    let lastMaxHunger = -1;
    let locationToastTimer = null;
    let lastLocationKey = '';
    let locationCheckTimer = 0;

    function syncHealthHud() {

        if (!healthContainer) {
            return;
        }

        const maxHealth =
            Math.max(
                1,
                Number(
                    player.userData.maxHealth
                ) || 20
            );

        const health =
            THREE.MathUtils.clamp(
                Number(
                    player.userData.health
                ) || 0,
                0,
                maxHealth
            );

        if (
            health === lastHealth &&
            maxHealth === lastMaxHealth
        ) {
            return;
        }

        const previousHealth =
            lastHealth;

        lastHealth = health;
        lastMaxHealth = maxHealth;

        const ratio =
            THREE.MathUtils.clamp(
                health / maxHealth,
                0,
                1
            );

        if (healthBarFill) {
            healthBarFill.style.width =
                `${Math.round(ratio * 100)}%`;

            healthBarFill.style.filter =
                ratio <= 0.3
                    ? 'saturate(0.92) brightness(0.95)'
                    : ratio <= 0.6
                        ? 'saturate(1) brightness(0.98)'
                        : 'saturate(1.08) brightness(1)';
        }

        if (healthValue) {
            healthValue.textContent =
                `${Math.ceil(health)}/${Math.ceil(maxHealth)}`;
        }

        healthContainer.classList.toggle(
            'critical',
            health <= maxHealth * 0.3
        );

        healthContainer.title =
            `${Math.ceil(health)}/${Math.ceil(maxHealth)} de vida`;

        healthContainer.setAttribute(
            'aria-label',
            healthContainer.title
        );

        if (
            previousHealth >= 0 &&
            health < previousHealth
        ) {
            flashStatus(
                'damage-flash'
            );
        }
        else if (
            previousHealth >= 0 &&
            health > previousHealth
        ) {
            flashStatus(
                'heal-flash'
            );
        }

    }

    function flashStatus(
        className
    ) {

        if (!hudRoot) {
            return;
        }

        hudRoot.classList.remove(
            'damage-flash',
            'heal-flash'
        );

        void hudRoot.offsetWidth;

        hudRoot.classList.add(
            className
        );

        window.setTimeout(
            () => {
                hudRoot.classList.remove(
                    className
                );
            },
            420
        );

    }

    function syncHungerHud() {

        if (!hungerContainer) {
            return;
        }

        const maxHunger =
            Math.max(
                1,
                Number(
                    player.userData.maxHunger
                ) || 20
            );

        const rawHunger =
            Number(
                player.userData.hunger
            );

        const hunger =
            THREE.MathUtils.clamp(
                Number.isFinite(rawHunger)
                    ? rawHunger
                    : maxHunger,
                0,
                maxHunger
            );

        if (
            hunger === lastHunger &&
            maxHunger === lastMaxHunger
        ) {
            return;
        }

        lastHunger = hunger;
        lastMaxHunger = maxHunger;

        const ratio =
            THREE.MathUtils.clamp(
                hunger / maxHunger,
                0,
                1
            );

        if (hungerBarFill) {
            hungerBarFill.style.width =
                `${Math.round(ratio * 100)}%`;

            hungerBarFill.style.filter =
                ratio <= 0.25
                    ? 'saturate(0.92) brightness(0.92)'
                    : 'saturate(1.04) brightness(1)';
        }

        if (hungerValue) {
            hungerValue.textContent =
                `${Math.ceil(hunger)}/${Math.ceil(maxHunger)}`;
        }

        hungerContainer.classList.toggle(
            'low',
            hunger <= maxHunger * 0.25
        );

        hungerContainer.title =
            `${Math.ceil(hunger)}/${Math.ceil(maxHunger)} de fome`;

        hungerContainer.setAttribute(
            'aria-label',
            hungerContainer.title
        );

    }

    function syncWorldStatusHud() {
        const lighting = scene?.userData?.lighting;
        if (!lighting) return;

        const phase = ((Number(lighting.time) || 0) % 1 + 1) % 1;
        const totalMinutes = Math.floor(((phase * 24 * 60) + 6 * 60) % (24 * 60));
        const hours = Math.floor(totalMinutes / 60);
        const minutes = totalMinutes % 60;

        if (worldTimeLabel) {
            worldTimeLabel.textContent =
                `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
        }

        const isDay = phase < 0.5;
        const weather = String(lighting.weather || 'clear').toLowerCase();
        const raining = weather === 'rain' || weather === 'thunder' || weather === 'snow';

        if (weatherIcon) {
            // Keep the HUD language intentionally simple: one state icon only.
            weatherIcon.textContent = raining
                ? '🌧'
                : (isDay ? '☀' : '☾');
            weatherIcon.title = raining
                ? 'Chuva'
                : (isDay ? 'Dia' : 'Noite');
        }
    }

    function syncLocationHud(
        force = false
    ) {

        const nextLocation =
            classifyCurrentLocation(
                scene.userData.blockMap,
                player.position
            );

        if (
            locationCurrent
        ) {
            locationCurrent.textContent = nextLocation.title;
        }

        if (
            !force &&
            nextLocation.key === lastLocationKey
        ) {
            return;
        }

        lastLocationKey = nextLocation.key;

        if (
            locationTitle
        ) {
            locationTitle.textContent = nextLocation.title;
        }

        if (
            locationSubtitle
        ) {
            locationSubtitle.textContent = nextLocation.subtitle;
        }

        if (
            locationDiscovery
        ) {
            locationDiscovery.classList.remove(
                'visible'
            );
            void locationDiscovery.offsetWidth;
            locationDiscovery.classList.add(
                'visible'
            );

            if (
                locationToastTimer
            ) {
                window.clearTimeout(
                    locationToastTimer
                );
            }

            locationToastTimer =
                window.setTimeout(
                    () => {
                        locationDiscovery.classList.remove(
                            'visible'
                        );
                    },
                    2600
                );
        }

    }

    if (
        !scene ||
        !player ||
        !camera ||
        !minimap ||
        !compass
    ) {

        return {
            update() {},
            dispose() {}
        };

    }

    minimap.width =
        MAP_SIZE;

    minimap.height =
        MAP_SIZE;

    const minimapContext =
        minimap.getContext(
            '2d',
            {
                alpha:
                    true
            }
        );

    const compassContext =
        compass.getContext(
            '2d',
            {
                alpha:
                    true
            }
        );

    minimapContext.imageSmoothingEnabled =
        false;

    compassContext.imageSmoothingEnabled =
        false;

    const terrainCanvas =
        document.createElement(
            'canvas'
        );

    terrainCanvas.width =
        MAP_SIZE;

    terrainCanvas.height =
        MAP_SIZE;

    const terrainContext =
        terrainCanvas.getContext(
            '2d',
            {
                alpha:
                    false
            }
        );

    terrainContext.imageSmoothingEnabled =
        false;

    terrainContext.fillStyle =
        '#1c2622';

    terrainContext.fillRect(
        0,
        0,
        MAP_SIZE,
        MAP_SIZE
    );

    const buildCanvas =
        document.createElement(
            'canvas'
        );

    buildCanvas.width =
        MAP_SIZE;

    buildCanvas.height =
        MAP_SIZE;

    const buildContext =
        buildCanvas.getContext(
            '2d',
            {
                alpha:
                    false
            }
        );

    buildContext.imageSmoothingEnabled =
        false;

    const mapProfileCache =
        new Map();

    function getMapTerrainProfile(
        x,
        z
    ) {

        const key =
            `${x},${z}`;

        if (
            mapProfileCache.has(
                key
            )
        ) {

            return mapProfileCache.get(
                key
            );

        }

        const profile =
            getTerrainProfile(
                x,
                z
            );

        mapProfileCache.set(
            key,
            profile
        );

        if (
            mapProfileCache.size >
            8192
        ) {

            for (
                let count = 0;
                count < 512;
                count++
            ) {

                const first =
                    mapProfileCache
                        .keys()
                        .next()
                        .value;

                if (
                    first ===
                    undefined
                ) {

                    break;

                }

                mapProfileCache.delete(
                    first
                );

            }

        }

        return profile;

    }

    let heading = 0;

    let visibleMapCenterX =
        Math.round(
            player.position.x /
            MAP_WORLD_STEP
        ) *
        MAP_WORLD_STEP;

    let visibleMapCenterZ =
        Math.round(
            player.position.z /
            MAP_WORLD_STEP
        ) *
        MAP_WORLD_STEP;

    let buildCenterX =
        visibleMapCenterX;

    let buildCenterZ =
        visibleMapCenterZ;

    let buildRow = 0;

    let rebuilding =
        true;

    function startMapBuild(
        x,
        z
    ) {

        buildCenterX =
            Math.round(
                x /
                MAP_WORLD_STEP
            ) *
            MAP_WORLD_STEP;

        buildCenterZ =
            Math.round(
                z /
                MAP_WORLD_STEP
            ) *
            MAP_WORLD_STEP;

        buildRow = 0;
        rebuilding = true;

        buildContext.fillStyle =
            '#1c2622';

        buildContext.fillRect(
            0,
            0,
            MAP_SIZE,
            MAP_SIZE
        );

    }

    function processMapBuild() {

        if (
            !rebuilding
        ) {

            return;

        }

        const blockMap =
            scene.userData
                .blockMap;

        const half =
            MAP_GRID / 2;

        const rowEnd =
            Math.min(
                MAP_GRID,
                buildRow +
                    MAP_ROWS_PER_FRAME
            );

        for (
            let gridZ = buildRow;
            gridZ < rowEnd;
            gridZ++
        ) {

            for (
                let gridX = 0;
                gridX < MAP_GRID;
                gridX++
            ) {

                const worldX =
                    Math.round(
                        buildCenterX +
                        (
                            gridX - half + 0.5
                        ) *
                            MAP_WORLD_STEP
                    );

                const worldZ =
                    Math.round(
                        buildCenterZ +
                        (
                            gridZ - half + 0.5
                        ) *
                            MAP_WORLD_STEP
                    );

                const profile =
                    getMapTerrainProfile(
                        worldX,
                        worldZ
                    );

                const topBlock =
                    getLoadedTopBlock(
                        blockMap,
                        worldX,
                        worldZ,
                        profile.height
                    );

                const color =
                    getSurfaceColor(
                        topBlock
                            ?.userData
                            ?.blockType,
                        profile
                    );

                const elevation =
                    THREE.MathUtils.clamp(
                        (
                            profile.height -
                            SEA_LEVEL
                        ) /
                        95,
                        -0.15,
                        0.18
                    );

                const textureNoise =
                    (
                        coordinateNoise(
                            worldX,
                            worldZ
                        ) -
                        0.5
                    ) *
                    0.055;

                const shade =
                    0.91 +
                    elevation +
                    textureNoise;

                buildContext.fillStyle =
                    shadeColor(
                        color,
                        shade
                    );

                buildContext.fillRect(
                    gridX *
                        MAP_CELL,
                    gridZ *
                        MAP_CELL,
                    MAP_CELL,
                    MAP_CELL
                );

            }

        }

        buildRow =
            rowEnd;

        if (
            buildRow >=
            MAP_GRID
        ) {

            terrainContext.drawImage(
                buildCanvas,
                0,
                0
            );

            rebuilding =
                false;

            visibleMapCenterX =
                buildCenterX;

            visibleMapCenterZ =
                buildCenterZ;

        }

    }

    function drawMinimap() {

        const center =
            MAP_SIZE / 2;

        minimapContext.clearRect(
            0,
            0,
            MAP_SIZE,
            MAP_SIZE
        );

        const offsetX =
            (
                player.position.x -
                visibleMapCenterX
            ) /
            MAP_WORLD_STEP *
            MAP_CELL;

        const offsetZ =
            (
                player.position.z -
                visibleMapCenterZ
            ) /
            MAP_WORLD_STEP *
            MAP_CELL;

        minimapContext.save();

        minimapContext.translate(
            center,
            center
        );

        minimapContext.rotate(
            THREE.MathUtils.degToRad(
                -heading
            )
        );

        minimapContext.drawImage(
            terrainCanvas,
            -center - offsetX,
            -center - offsetZ
        );

        minimapContext.restore();

        minimapContext.save();
        minimapContext.beginPath();
        minimapContext.arc(
            center,
            center,
            center - 11,
            0,
            Math.PI * 2
        );
        minimapContext.strokeStyle =
            'rgba(255, 244, 214, 0.08)';
        minimapContext.lineWidth = 10;
        minimapContext.stroke();

        minimapContext.beginPath();
        minimapContext.arc(
            center,
            center,
            center - 3,
            0,
            Math.PI * 2
        );
        minimapContext.strokeStyle =
            'rgba(238, 229, 194, 0.92)';
        minimapContext.lineWidth = 2;
        minimapContext.stroke();
        minimapContext.restore();

        minimapContext.font =
            '8px Minecraftia, monospace';

        minimapContext.textAlign =
            'center';

        minimapContext.textBaseline =
            'middle';

        const compassPoints = [
            ['N', 0],
            ['E', 90],
            ['S', 180],
            ['W', 270]
        ];

        const radius =
            center - 12;

        for (
            const [label, bearing]
            of compassPoints
        ) {

            const relative =
                THREE.MathUtils.degToRad(
                    bearing - heading
                );

            const x =
                center +
                Math.sin(relative) *
                radius;

            const y =
                center -
                Math.cos(relative) *
                radius;

            minimapContext.fillStyle =
                label === 'N'
                    ? 'rgba(255, 220, 120, 0.98)'
                    : 'rgba(245, 245, 235, 0.88)';

            minimapContext.fillText(
                label,
                x,
                y
            );

        }

        drawPlayerMarker(
            minimapContext,
            0
        );

    }

    startMapBuild(
        player.position.x,
        player.position.z
    );

    if (minimap) {
        minimap.setAttribute(
            'title',
            'Minimapa local'
        );
    }

    syncHealthHud();
    syncHungerHud();
    syncWorldStatusHud();
    syncLocationHud(
        true
    );

    function update(
        delta,
        paused = false
    ) {

        portraitRenderer.refresh();
        syncHealthHud();
        syncHungerHud();
        syncWorldStatusHud();

        locationCheckTimer +=
            Number(delta) || 0;

        if (
            locationCheckTimer >= 0.4
        ) {
            locationCheckTimer = 0;
            syncLocationHud();
        }

        camera.getWorldDirection(
            tempDirection
        );

        heading =
            normalizeHeading(
                THREE.MathUtils
                    .radToDeg(
                        Math.atan2(
                            tempDirection.x,
                            -tempDirection.z
                        )
                    )
            );

        const multiplayerMarkers = [];
        const remotePlayers = scene?.userData?.multiplayerRemotePlayers;

        if (remotePlayers instanceof Map) {
            for (const remote of remotePlayers.values()) {
                const remotePosition = remote?.group?.position;
                if (!remotePosition || remote?.group?.visible === false) continue;

                const dx = remotePosition.x - player.position.x;
                const dz = remotePosition.z - player.position.z;
                const distance = Math.hypot(dx, dz);
                if (!Number.isFinite(distance) || distance < 0.5) continue;

                multiplayerMarkers.push({
                    bearing: normalizeHeading(
                        THREE.MathUtils.radToDeg(
                            Math.atan2(dx, -dz)
                        )
                    ),
                    distance,
                    name: remote?.name || ''
                });
            }
        }

        drawCompass(
            compassContext,
            compass,
            heading,
            multiplayerMarkers
        );

        if (
            !paused
        ) {

            processMapBuild();

            if (
                !rebuilding
            ) {

                const moved =
                    Math.hypot(
                        player.position.x -
                            visibleMapCenterX,
                        player.position.z -
                            visibleMapCenterZ
                    );

                if (
                    moved >=
                    MAP_REBUILD_DISTANCE
                ) {

                    startMapBuild(
                        player.position.x,
                        player.position.z
                    );

                }

            }

        }

        drawMinimap();

    }

    return {
        update,

        dispose() {
            portraitRenderer.dispose();
        }
    };

}
