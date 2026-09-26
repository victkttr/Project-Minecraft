import {
    isBlockLiquid,
    isBlockOccluding
} from '../blocks/block_properties.js';

const INDIRECT_SKY_STEPS = 9;
const ABOVE_SURFACE_ROOF_SCAN = 9;
const SHAFT_SCAN_LIMIT = 48;

const FACE_DEFINITIONS = Object.freeze({
    px: Object.freeze({
        normal: [1, 0, 0],
        tangentA: [0, 1, 0],
        tangentB: [0, 0, 1],
        orientation: 0.84
    }),
    nx: Object.freeze({
        normal: [-1, 0, 0],
        tangentA: [0, 1, 0],
        tangentB: [0, 0, 1],
        orientation: 0.84
    }),
    py: Object.freeze({
        normal: [0, 1, 0],
        tangentA: [1, 0, 0],
        tangentB: [0, 0, 1],
        orientation: 1.0
    }),
    ny: Object.freeze({
        normal: [0, -1, 0],
        tangentA: [1, 0, 0],
        tangentB: [0, 0, 1],
        orientation: 0.68
    }),
    pz: Object.freeze({
        normal: [0, 0, 1],
        tangentA: [1, 0, 0],
        tangentB: [0, 1, 0],
        orientation: 0.90
    }),
    nz: Object.freeze({
        normal: [0, 0, -1],
        tangentA: [1, 0, 0],
        tangentB: [0, 1, 0],
        orientation: 0.90
    })
});

const INDIRECT_DIRECTIONS = Object.freeze([
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1]
]);

const BLOCK_LIGHT_NEIGHBORS = Object.freeze([
    [1, 0, 0],
    [-1, 0, 0],
    [0, 1, 0],
    [0, -1, 0],
    [0, 0, 1],
    [0, 0, -1]
]);

const AO_RING = Object.freeze([
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1]
]);

function key(x, y, z) {
    return `${x},${y},${z}`;
}

function columnKey(x, z) {
    return `${x},${z}`;
}

function clamp01(value) {
    return Math.min(
        1,
        Math.max(
            0,
            value
        )
    );
}

export function getVoxelEmissionLevel(
    blockType
) {
    const type =
        String(
            blockType ||
            ''
        ).toLowerCase();

    if (
        !type ||
        type === 'redstone_torch_off'
    ) {
        return 0;
    }

    if (
        type === 'torch' ||
        type === 'copper_torch' ||
        type === 'end_rod' ||
        type === 'cave_vines_lit' ||
        type === 'cave_vines_plant_lit'
    ) {
        return 14;
    }

    if (
        type === 'lantern' ||
        type === 'jack_o_lantern' ||
        type === 'sea_lantern' ||
        type === 'glowstone' ||
        type === 'shroomlight' ||
        type === 'beacon' ||
        type.endsWith('_froglight') ||
        type === 'redstone_lamp_on' ||
        type === 'lava_flow' ||
        type === 'lava_still' ||
        type === 'campfire_fire' ||
        type === 'campfire_log_lit' ||
        type === 'copper_lantern' ||
        type === 'exposed_copper_lantern' ||
        type === 'weathered_copper_lantern' ||
        type === 'oxidized_copper_lantern' ||
        type === 'copper_bulb_lit' ||
        type === 'copper_bulb_lit_powered'
    ) {
        return 15;
    }

    if (
        type === 'furnace_front_on' ||
        type === 'blast_furnace_front_on' ||
        type === 'smoker_front_on'
    ) {
        return 13;
    }

    if (
        type === 'exposed_copper_bulb_lit' ||
        type === 'exposed_copper_bulb_lit_powered'
    ) {
        return 12;
    }

    if (
        type === 'soul_torch' ||
        type === 'soul_lantern' ||
        type === 'soul_campfire_fire' ||
        type === 'soul_campfire_log_lit' ||
        type === 'crying_obsidian'
    ) {
        return 10;
    }

    if (
        type === 'weathered_copper_bulb_lit' ||
        type === 'weathered_copper_bulb_lit_powered'
    ) {
        return 8;
    }

    if (type === 'redstone_torch') {
        return 7;
    }

    if (
        type === 'oxidized_copper_bulb_lit' ||
        type === 'oxidized_copper_bulb_lit_powered'
    ) {
        return 4;
    }

    if (
        type === 'magma' ||
        type === 'candle_lit' ||
        type.endsWith('_candle_lit')
    ) {
        return 3;
    }

    return 0;
}

function createBlockLightSampler({
    blockMap,
    occlusionCache,
    lightSources = [],
    bounds = null
}) {
    if (
        !Array.isArray(lightSources) ||
        lightSources.length === 0
    ) {
        return () => 0;
    }

    const minX = Math.floor(
        Number(bounds?.minX)
    );
    const maxX = Math.ceil(
        Number(bounds?.maxX)
    );
    const minY = Math.floor(
        Number(bounds?.minY)
    );
    const maxY = Math.ceil(
        Number(bounds?.maxY)
    );
    const minZ = Math.floor(
        Number(bounds?.minZ)
    );
    const maxZ = Math.ceil(
        Number(bounds?.maxZ)
    );

    const finiteBounds =
        [
            minX,
            maxX,
            minY,
            maxY,
            minZ,
            maxZ
        ].every(Number.isFinite);

    // Chunk rendering always supplies finite local bounds.  A compact byte
    // field is much cheaper than thousands of string Map keys while flood
    // filling torch/lava light, which keeps chunk streaming responsive.
    if (finiteBounds) {
        const width =
            maxX - minX + 1;
        const height =
            maxY - minY + 1;
        const depth =
            maxZ - minZ + 1;
        const layer =
            width * depth;
        const volume =
            layer * height;

        if (
            width > 0 &&
            height > 0 &&
            depth > 0 &&
            volume <= 1500000
        ) {
            const light =
                new Uint8Array(
                    volume
                );
            const queue = [];
            let head = 0;

            const inBounds =
                (x, y, z) =>
                    x >= minX &&
                    x <= maxX &&
                    y >= minY &&
                    y <= maxY &&
                    z >= minZ &&
                    z <= maxZ;

            const toIndex =
                (x, y, z) =>
                    (y - minY) * layer +
                    (z - minZ) * width +
                    (x - minX);

            for (const source of lightSources) {
                const x =
                    Math.round(
                        Number(source?.x)
                    );
                const y =
                    Math.round(
                        Number(source?.y)
                    );
                const z =
                    Math.round(
                        Number(source?.z)
                    );
                const level =
                    Math.max(
                        0,
                        Math.min(
                            15,
                            Math.round(
                                Number(source?.level) ||
                                getVoxelEmissionLevel(
                                    source?.blockType
                                )
                            )
                        )
                    );

                if (
                    level <= 0 ||
                    !inBounds(x, y, z)
                ) {
                    continue;
                }

                const index =
                    toIndex(x, y, z);

                if (level <= light[index]) {
                    continue;
                }

                light[index] = level;
                queue.push(index);
            }

            while (head < queue.length) {
                const index =
                    queue[head++];
                const level =
                    light[index];

                if (level <= 1) {
                    continue;
                }

                const localY =
                    Math.floor(
                        index / layer
                    );
                const withinLayer =
                    index -
                    localY * layer;
                const localZ =
                    Math.floor(
                        withinLayer / width
                    );
                const localX =
                    withinLayer -
                    localZ * width;

                const x =
                    minX + localX;
                const y =
                    minY + localY;
                const z =
                    minZ + localZ;

                for (
                    const [dx, dy, dz]
                    of BLOCK_LIGHT_NEIGHBORS
                ) {
                    const nx = x + dx;
                    const ny = y + dy;
                    const nz = z + dz;

                    if (!inBounds(nx, ny, nz)) {
                        continue;
                    }

                    const neighborType =
                        getBlockType(
                            blockMap,
                            nx,
                            ny,
                            nz
                        );

                    if (
                        isBlockOccluding(
                            neighborType
                        )
                    ) {
                        continue;
                    }

                    const attenuation =
                        isBlockLiquid(
                            neighborType
                        )
                            ? 2
                            : 1;
                    const nextLevel =
                        level - attenuation;

                    if (nextLevel <= 0) {
                        continue;
                    }

                    const neighborIndex =
                        toIndex(
                            nx,
                            ny,
                            nz
                        );

                    if (
                        nextLevel <=
                        light[neighborIndex]
                    ) {
                        continue;
                    }

                    light[neighborIndex] =
                        nextLevel;
                    queue.push(
                        neighborIndex
                    );
                }
            }

            return (x, y, z) => {
                const sx = Math.round(x);
                const sy = Math.round(y);
                const sz = Math.round(z);

                if (!inBounds(sx, sy, sz)) {
                    return 0;
                }

                return (
                    light[
                        toIndex(
                            sx,
                            sy,
                            sz
                        )
                    ] /
                    15
                );
            };
        }
    }

    // Defensive fallback for callers without finite chunk bounds.
    const light = new Map();
    const queue = [];
    let head = 0;

    for (const source of lightSources) {
        const x = Math.round(Number(source?.x));
        const y = Math.round(Number(source?.y));
        const z = Math.round(Number(source?.z));
        const level = Math.max(
            0,
            Math.min(
                15,
                Math.round(
                    Number(source?.level) ||
                    getVoxelEmissionLevel(
                        source?.blockType
                    )
                )
            )
        );

        if (level <= 0) {
            continue;
        }

        const sourceKey = key(x, y, z);

        if (
            level <=
            (light.get(sourceKey) || 0)
        ) {
            continue;
        }

        light.set(sourceKey, level);
        queue.push({ x, y, z });
    }

    while (head < queue.length) {
        const current = queue[head++];
        const currentKey =
            key(
                current.x,
                current.y,
                current.z
            );
        const level =
            light.get(currentKey) || 0;

        if (level <= 1) {
            continue;
        }

        for (
            const [dx, dy, dz]
            of BLOCK_LIGHT_NEIGHBORS
        ) {
            const nx = current.x + dx;
            const ny = current.y + dy;
            const nz = current.z + dz;
            const neighborType =
                getBlockType(
                    blockMap,
                    nx,
                    ny,
                    nz
                );

            if (
                isBlockOccluding(
                    neighborType
                )
            ) {
                continue;
            }

            const nextLevel =
                level -
                (
                    isBlockLiquid(
                        neighborType
                    )
                        ? 2
                        : 1
                );

            if (nextLevel <= 0) {
                continue;
            }

            const neighborKey =
                key(nx, ny, nz);

            if (
                nextLevel <=
                (light.get(neighborKey) || 0)
            ) {
                continue;
            }

            light.set(
                neighborKey,
                nextLevel
            );
            queue.push({
                x: nx,
                y: ny,
                z: nz
            });
        }
    }

    return (x, y, z) =>
        (light.get(
            key(
                Math.round(x),
                Math.round(y),
                Math.round(z)
            )
        ) || 0) /
        15;
}

function hash01(
    x,
    y,
    z,
    salt = 0
) {
    let h =
        Math.imul(
            (x | 0) ^
                0x51f2e43d,
            0x27d4eb2d
        ) ^
        Math.imul(
            (y | 0) ^
                0x165667b1,
            0x85ebca6b
        ) ^
        Math.imul(
            (z | 0) ^
                0x9e3779b9,
            0xc2b2ae35
        ) ^
        Math.imul(
            salt | 0,
            0x7feb352d
        );

    h ^= h >>> 15;
    h = Math.imul(
        h,
        0x2c1b3c6d
    );
    h ^= h >>> 12;
    h = Math.imul(
        h,
        0x297a2d39
    );
    h ^= h >>> 15;

    return (
        (h >>> 0) /
        4294967295
    );
}

function getBlockType(
    blockMap,
    x,
    y,
    z
) {
    return (
        blockMap
            ?.get(
                key(
                    x,
                    y,
                    z
                )
            )
            ?.userData
            ?.blockType ||
        null
    );
}

function isOccludingAt(
    blockMap,
    cache,
    x,
    y,
    z
) {
    const cellKey =
        key(
            x,
            y,
            z
        );

    if (
        cache.has(
            cellKey
        )
    ) {
        return cache.get(
            cellKey
        );
    }

    const result =
        isBlockOccluding(
            getBlockType(
                blockMap,
                x,
                y,
                z
            )
        );

    cache.set(
        cellKey,
        result
    );

    return result;
}

function createSurfaceSampler(
    getSurfaceY
) {
    const cache =
        new Map();

    return (
        x,
        z
    ) => {
        const cacheKey =
            columnKey(
                x,
                z
            );

        if (
            cache.has(
                cacheKey
            )
        ) {
            return cache.get(
                cacheKey
            );
        }

        const value =
            typeof getSurfaceY ===
                'function'
                ? Number(
                    getSurfaceY(
                        x,
                        z
                    )
                )
                : NaN;

        const safeValue =
            Number.isFinite(
                value
            )
                ? value
                : 64;

        cache.set(
            cacheKey,
            safeValue
        );

        return safeValue;
    };
}

function createDirectSkySampler({
    blockMap,
    occlusionCache,
    getSurfaceY
}) {
    const cache =
        new Map();

    return function hasDirectSky(
        x,
        y,
        z
    ) {
        const cellKey =
            key(
                x,
                y,
                z
            );

        if (
            cache.has(
                cellKey
            )
        ) {
            return cache.get(
                cellKey
            );
        }

        if (
            isOccludingAt(
                blockMap,
                occlusionCache,
                x,
                y,
                z
            )
        ) {
            cache.set(
                cellKey,
                false
            );

            return false;
        }

        const terrainY =
            getSurfaceY(
                x,
                z
            );

        if (
            y >
            terrainY +
                0.5
        ) {
            for (
                let offset = 1;
                offset <=
                    ABOVE_SURFACE_ROOF_SCAN;
                offset++
            ) {
                if (
                    isOccludingAt(
                        blockMap,
                        occlusionCache,
                        x,
                        y +
                            offset,
                        z
                    )
                ) {
                    cache.set(
                        cellKey,
                        false
                    );

                    return false;
                }
            }

            cache.set(
                cellKey,
                true
            );

            return true;
        }

        const scanTop =
            Math.min(
                Math.ceil(
                    terrainY
                ) + 3,
                y +
                    SHAFT_SCAN_LIMIT
            );

        for (
            let scanY =
                y + 1;
            scanY <=
                scanTop;
            scanY++
        ) {
            if (
                isOccludingAt(
                    blockMap,
                    occlusionCache,
                    x,
                    scanY,
                    z
                )
            ) {
                cache.set(
                    cellKey,
                    false
                );

                return false;
            }
        }

        const open =
            scanTop >=
            Math.ceil(
                terrainY
            ) + 2;

        cache.set(
            cellKey,
            open
        );

        return open;
    };
}

function estimateIndirectSky(
    blockMap,
    occlusionCache,
    getSurfaceY,
    hasDirectSky,
    x,
    y,
    z
) {
    if (
        hasDirectSky(
            x,
            y,
            z
        )
    ) {
        return 1;
    }

    let best =
        0;

    for (
        const [
            dx,
            dz
        ] of INDIRECT_DIRECTIONS
    ) {
        for (
            let step = 1;
            step <=
                INDIRECT_SKY_STEPS;
            step++
        ) {
            const rise =
                Math.floor(
                    step *
                    0.42
                );

            const sx =
                x +
                dx *
                    step;

            const sy =
                y +
                rise;

            const sz =
                z +
                dz *
                    step;

            if (
                isOccludingAt(
                    blockMap,
                    occlusionCache,
                    sx,
                    sy,
                    sz
                )
            ) {
                break;
            }

            // Natural cave mouths can be classified without an expensive
            // vertical scan: once the ray rises above the terrain surface,
            // the sky hemisphere is visible. A short overhead test still
            // catches trees, bridges and player-built roofs.
            if (
                sy >
                getSurfaceY(
                    sx,
                    sz
                ) +
                    0.5 &&
                hasDirectSky(
                    sx,
                    sy,
                    sz
                )
            ) {
                const distanceFactor =
                    1 -
                    step /
                    (
                        INDIRECT_SKY_STEPS +
                        2
                    );

                const diagonalFactor =
                    dx !== 0 &&
                    dz !== 0
                        ? 0.92
                        : 1;

                best =
                    Math.max(
                        best,
                        distanceFactor *
                            0.86 *
                            diagonalFactor
                    );

                break;
            }
        }
    }

    return clamp01(
        best
    );
}

function getFaceAmbientOcclusion(
    blockMap,
    occlusionCache,
    x,
    y,
    z,
    definition
) {
    const [
        nx,
        ny,
        nz
    ] =
        definition.normal;

    const [
        ax,
        ay,
        az
    ] =
        definition.tangentA;

    const [
        bx,
        by,
        bz
    ] =
        definition.tangentB;

    const faceX =
        x + nx;

    const faceY =
        y + ny;

    const faceZ =
        z + nz;

    let occupied =
        0;

    for (
        const [
            sa,
            sb
        ] of AO_RING
    ) {
        if (
            isOccludingAt(
                blockMap,
                occlusionCache,
                faceX +
                    ax * sa +
                    bx * sb,
                faceY +
                    ay * sa +
                    by * sb,
                faceZ +
                    az * sa +
                    bz * sb
            )
        ) {
            occupied++;
        }
    }

    return Math.max(
        0.63,
        1 -
            occupied *
                0.046
    );
}

function calculateFaceAmbient(
    blockMap,
    occlusionCache,
    getSurfaceY,
    hasDirectSky,
    sampleBlockLight,
    x,
    y,
    z,
    definition
) {
    const [
        nx,
        ny,
        nz
    ] =
        definition.normal;

    const faceX =
        x + nx;

    const faceY =
        y + ny;

    const faceZ =
        z + nz;

    if (
        isOccludingAt(
            blockMap,
            occlusionCache,
            faceX,
            faceY,
            faceZ
        )
    ) {
        return 0.04;
    }

    const sky =
        estimateIndirectSky(
            blockMap,
            occlusionCache,
            getSurfaceY,
            hasDirectSky,
            faceX,
            faceY,
            faceZ
        );

    // Deep caves still need a tiny amount of diffuse bounce so the player
    // can read the orientation of nearby voxel faces instead of every shadowed
    // block collapsing to the same pure black value.  This is intentionally
    // directional: upward faces catch the most bounced skylight, vertical
    // faces a little less, and undersides remain darkest.
    const caveBounceFloor =
        ny > 0
            ? 0.082
            : ny < 0
                ? 0.038
                : Math.abs(nz) > 0
                    ? 0.058
                    : 0.052;

    const skyAmbient =
        caveBounceFloor +
        Math.pow(
            sky,
            0.78
        ) *
            (1 - caveBounceFloor);

    const ao =
        getFaceAmbientOcclusion(
            blockMap,
            occlusionCache,
            x,
            y,
            z,
            definition
        );

    const blockLight =
        sampleBlockLight(
            faceX,
            faceY,
            faceZ
        );

    // Minecraft-like block light is discrete and can bend around corners.
    // Keep it as a soft indirect floor here while the real PointLight adds
    // source color/specular nearby.  This removes the hard bright-to-black
    // cutoff visible around torches without flooding a whole cave.
    const blockAmbient =
        blockLight > 0
            ? 0.055 +
                Math.pow(
                    blockLight,
                    1.24
                ) *
                    0.56
            : 0;

    const skyContribution =
        skyAmbient *
        ao *
        definition.orientation;

    const blockContribution =
        blockAmbient *
        (
            0.88 +
            definition.orientation *
                0.12
        ) *
        Math.max(
            0.78,
            ao
        );

    return Math.max(
        caveBounceFloor * 0.92,
        Math.min(
            1,
            Math.max(
                skyContribution,
                blockContribution
            )
        )
    );
}

export function createVoxelLightingSampler(
    blockMap,
    {
        getSurfaceY:
            rawSurfaceY =
                null,
        lightSources = [],
        bounds = null
    } = {}
) {
    const occlusionCache =
        new Map();

    const getSurfaceY =
        createSurfaceSampler(
            rawSurfaceY
        );

    const hasDirectSky =
        createDirectSkySampler({
            blockMap,
            occlusionCache,
            getSurfaceY
        });

    const sampleBlockLight =
        createBlockLightSampler({
            blockMap,
            occlusionCache,
            lightSources,
            bounds
        });

    const sampleCache =
        new Map();

    function sample(
        x,
        y,
        z
    ) {
        const sampleKey =
            key(
                x,
                y,
                z
            );

        if (
            sampleCache.has(
                sampleKey
            )
        ) {
            return sampleCache.get(
                sampleKey
            );
        }

        const result = {
            px:
                calculateFaceAmbient(
                    blockMap,
                    occlusionCache,
                    getSurfaceY,
                    hasDirectSky,
                    sampleBlockLight,
                    x,
                    y,
                    z,
                    FACE_DEFINITIONS.px
                ),

            nx:
                calculateFaceAmbient(
                    blockMap,
                    occlusionCache,
                    getSurfaceY,
                    hasDirectSky,
                    sampleBlockLight,
                    x,
                    y,
                    z,
                    FACE_DEFINITIONS.nx
                ),

            py:
                calculateFaceAmbient(
                    blockMap,
                    occlusionCache,
                    getSurfaceY,
                    hasDirectSky,
                    sampleBlockLight,
                    x,
                    y,
                    z,
                    FACE_DEFINITIONS.py
                ),

            ny:
                calculateFaceAmbient(
                    blockMap,
                    occlusionCache,
                    getSurfaceY,
                    hasDirectSky,
                    sampleBlockLight,
                    x,
                    y,
                    z,
                    FACE_DEFINITIONS.ny
                ),

            pz:
                calculateFaceAmbient(
                    blockMap,
                    occlusionCache,
                    getSurfaceY,
                    hasDirectSky,
                    sampleBlockLight,
                    x,
                    y,
                    z,
                    FACE_DEFINITIONS.pz
                ),

            nz:
                calculateFaceAmbient(
                    blockMap,
                    occlusionCache,
                    getSurfaceY,
                    hasDirectSky,
                    sampleBlockLight,
                    x,
                    y,
                    z,
                    FACE_DEFINITIONS.nz
                )
        };

        sampleCache.set(
            sampleKey,
            result
        );

        return result;
    }

    return {
        sample,
        hasDirectSky,
        sampleBlockLight
    };
}

const NATURAL_VARIATION_PATTERNS =
    Object.freeze([
        'stone',
        'deepslate',
        'dirt',
        'grass',
        'sand',
        'gravel',
        'clay',
        'mud',
        'tuff',
        'calcite',
        'dripstone',
        'netherrack',
        'basalt',
        'blackstone',
        'end_stone',
        'moss',
        'leaves',
        '_log',
        '_wood'
    ]);

export function getNaturalBlockTone(
    blockType,
    x,
    y,
    z
) {
    const normalized =
        String(
            blockType ||
            ''
        ).toLowerCase();

    if (
        !NATURAL_VARIATION_PATTERNS
            .some(
                pattern =>
                    normalized.includes(
                        pattern
                    )
            )
    ) {
        return 1;
    }

    const random =
        hash01(
            x,
            y,
            z,
            0x1937
        );

    if (
        normalized.includes(
            'leaves'
        )
    ) {
        // A wider but still subtle per-block range breaks up large canopies
        // into readable clusters without adding draw calls or extra textures.
        return (
            0.94 +
            random *
                0.10
        );
    }

    return (
        0.965 +
        random *
            0.055
    );
}
