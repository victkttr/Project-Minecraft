import {
    isBlockOccluding
} from '../blocks/block_properties.js';

const INDIRECT_SKY_STEPS = 7;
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
    [0, -1]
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

    const skyAmbient =
        0.045 +
        Math.pow(
            sky,
            0.78
        ) *
            0.955;

    const ao =
        getFaceAmbientOcclusion(
            blockMap,
            occlusionCache,
            x,
            y,
            z,
            definition
        );

    return Math.max(
        0.035,
        Math.min(
            1,
            skyAmbient *
                ao *
                definition.orientation
        )
    );
}

export function createVoxelLightingSampler(
    blockMap,
    {
        getSurfaceY:
            rawSurfaceY =
                null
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
        hasDirectSky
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

    return (
        0.965 +
        random *
            0.055
    );
}
