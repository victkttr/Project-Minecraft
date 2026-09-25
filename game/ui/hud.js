import * as THREE from 'three';

import {
    getTerrainProfile,
    SEA_LEVEL
} from '../world/biomes.js';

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
    heading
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
    camera
} = {}) {

    const minimap =
        document.getElementById(
            'minimap-canvas'
        );

    const compass =
        document.getElementById(
            'hud-compass-canvas'
        );

    const healthContainer =
        document.getElementById(
            'health'
        );

    const healthIcons =
        healthContainer
            ? Array.from(
                healthContainer.querySelectorAll(
                    'img'
                )
            )
            : [];

    const hungerContainer =
        document.getElementById(
            'hunger'
        );

    const hungerIcons =
        hungerContainer
            ? Array.from(
                hungerContainer.querySelectorAll(
                    'img'
                )
            )
            : [];

    healthIcons.forEach((icon, index) => {
        icon.classList.add('hud-heart');
        icon.style.setProperty('--status-index', String(index));
    });

    hungerIcons.forEach((icon, index) => {
        icon.classList.add('hud-food');
        icon.style.setProperty('--status-index', String(index));
    });

    let lastHealth = -1;
    let lastMaxHealth = -1;
    let lastHunger = -1;
    let lastMaxHunger = -1;

    function retriggerStatusAnimation(
        element,
        className,
        duration = 700
    ) {

        if (!element) {
            return;
        }

        element.classList.remove(
            className
        );

        void element.offsetWidth;

        element.classList.add(
            className
        );

        window.setTimeout(
            () => element.classList.remove(className),
            duration
        );

    }

    function syncHealthHud() {

        if (!healthIcons.length) {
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

        const previousHealth = lastHealth;

        lastHealth = health;
        lastMaxHealth = maxHealth;

        const healthPerIcon =
            maxHealth / healthIcons.length;

        healthIcons.forEach(
            (icon, index) => {

                const remaining =
                    health -
                    index * healthPerIcon;

                if (remaining <= 0) {
                    icon.src =
                        '/textures/gui/heart_empty.png';
                    icon.style.opacity = '1';
                }
                else if (
                    remaining <
                    healthPerIcon
                ) {
                    icon.src =
                        '/textures/gui/heart_full.png';
                    icon.style.opacity = '0.55';
                }
                else {
                    icon.src =
                        '/textures/gui/heart_full.png';
                    icon.style.opacity = '1';
                }

            }
        );

        healthContainer.title =
            `${Math.ceil(health)}/${Math.ceil(maxHealth)} de vida`;

        healthContainer.setAttribute(
            'aria-label',
            healthContainer.title
        );

        const healthRatio =
            maxHealth > 0
                ? health / maxHealth
                : 0;

        healthContainer.classList.toggle(
            'health-low',
            health > 0 && healthRatio <= 0.3
        );

        if (previousHealth >= 0 && health < previousHealth) {
            retriggerStatusAnimation(
                healthContainer,
                'health-damaged',
                620
            );
        }
        else if (previousHealth >= 0 && health > previousHealth) {
            retriggerStatusAnimation(
                healthContainer,
                'health-healed',
                760
            );
        }

    }

    function syncHungerHud() {

        if (!hungerContainer || !hungerIcons.length) {
            return;
        }

        const configuredMax =
            Number(
                player.userData.maxHunger ??
                player.userData.maxFoodLevel ??
                player.userData.maxFood
            );

        const maxHunger =
            Math.max(
                1,
                Number.isFinite(configuredMax)
                    ? configuredMax
                    : 20
            );

        const configuredHunger =
            Number(
                player.userData.hunger ??
                player.userData.foodLevel ??
                player.userData.food
            );

        const hunger =
            THREE.MathUtils.clamp(
                Number.isFinite(configuredHunger)
                    ? configuredHunger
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

        const previousHunger = lastHunger;
        lastHunger = hunger;
        lastMaxHunger = maxHunger;

        const hungerPerIcon =
            maxHunger / hungerIcons.length;

        hungerIcons.forEach(
            (icon, index) => {

                const remaining =
                    hunger -
                    index * hungerPerIcon;

                if (remaining <= 0) {
                    icon.src =
                        '/textures/gui/food_empty.png';
                    icon.style.opacity = '0.72';
                }
                else if (remaining < hungerPerIcon) {
                    icon.src =
                        '/textures/gui/food_full.png';
                    icon.style.opacity = '0.48';
                }
                else {
                    icon.src =
                        '/textures/gui/food_full.png';
                    icon.style.opacity = '1';
                }

            }
        );

        const hungerRatio =
            maxHunger > 0
                ? hunger / maxHunger
                : 0;

        hungerContainer.classList.toggle(
            'hunger-low',
            hungerRatio <= 0.3
        );

        if (previousHunger >= 0 && hunger < previousHunger) {
            retriggerStatusAnimation(
                hungerContainer,
                'hunger-consumed',
                620
            );
        }

        hungerContainer.title =
            `${Math.ceil(hunger)}/${Math.ceil(maxHunger)} de fome`;

        hungerContainer.setAttribute(
            'aria-label',
            hungerContainer.title
        );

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

        minimapContext.globalAlpha =
            0.08;

        minimapContext.strokeStyle =
            '#ffffff';

        minimapContext.lineWidth =
            1;

        for (
            let offset = -MAP_SIZE;
            offset <= MAP_SIZE;
            offset += 32
        ) {

            minimapContext.beginPath();
            minimapContext.moveTo(
                offset,
                -MAP_SIZE
            );
            minimapContext.lineTo(
                offset,
                MAP_SIZE
            );
            minimapContext.stroke();

            minimapContext.beginPath();
            minimapContext.moveTo(
                -MAP_SIZE,
                offset
            );
            minimapContext.lineTo(
                MAP_SIZE,
                offset
            );
            minimapContext.stroke();

        }

        minimapContext.restore();

        minimapContext.save();
        minimapContext.strokeStyle =
            'rgba(238, 229, 194, 0.88)';
        minimapContext.lineWidth = 2;
        minimapContext.beginPath();
        minimapContext.arc(
            center,
            center,
            center - 3,
            0,
            Math.PI * 2
        );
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

        const remotePlayers =
            scene.userData.multiplayerRemotePlayers;

        if (
            remotePlayers instanceof Map
        ) {

            const mapScale =
                MAP_CELL /
                MAP_WORLD_STEP;

            const mapRotation =
                THREE.MathUtils.degToRad(
                    -heading
                );

            const cos =
                Math.cos(
                    mapRotation
                );

            const sin =
                Math.sin(
                    mapRotation
                );

            const maxRadius =
                center - 18;

            for (
                const entry
                of remotePlayers.values()
            ) {

                const remote =
                    entry?.group;

                if (
                    !remote?.userData
                        ?.initialized
                ) {

                    continue;

                }

                const dx =
                    (
                        remote.position.x -
                        player.position.x
                    ) *
                    mapScale;

                const dz =
                    (
                        remote.position.z -
                        player.position.z
                    ) *
                    mapScale;

                const rotatedX =
                    dx * cos -
                    dz * sin;

                const rotatedY =
                    dx * sin +
                    dz * cos;

                if (
                    Math.hypot(
                        rotatedX,
                        rotatedY
                    ) >
                    maxRadius
                ) {

                    continue;

                }

                const remoteHeading =
                    normalizeHeading(
                        -THREE.MathUtils.radToDeg(
                            remote.rotation.y
                        )
                    );

                const relativeHeading =
                    shortestAngle(
                        remoteHeading -
                        heading
                    );

                drawPlayerMarker(
                    minimapContext,
                    relativeHeading,
                    center + rotatedX,
                    center + rotatedY,
                    '#ff796f',
                    0.82
                );

            }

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

    syncHealthHud();
    syncHungerHud();

    function update(
        delta,
        paused = false
    ) {

        void delta;

        syncHealthHud();
        syncHungerHud();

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

        drawCompass(
            compassContext,
            compass,
            heading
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
        }
    };

}
