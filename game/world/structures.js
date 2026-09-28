import {
    SEA_LEVEL,
    getTerrainProfile
} from './biomes.js';

import {
    random2D,
    getWorldSeedHash
} from './world_seed.js';

import {
    isUndergroundAir
} from './underground.js';

const VILLAGE_REGION_SIZE =
    156;

const VILLAGE_RADIUS =
    88;

const VILLAGE_CHANCE =
    0.48;

const LANDMARK_REGION_SIZE =
    128;

const LANDMARK_CHANCE =
    0.16;

const MAX_CACHE_SIZE =
    700;

const villageRegionCache =
    new Map();

const landmarkRegionCache =
    new Map();

// Detailed villages span many chunks. Rebuilding the whole settlement for
// every intersecting chunk was one of the biggest streaming spikes. Cache the
// deterministic block plan once, then clip that plan into each chunk.
const VILLAGE_BLUEPRINT_CACHE_LIMIT = 40;
const LANDMARK_BLUEPRINT_CACHE_LIMIT = 64;
const villageBlueprintCache = new Map();
const landmarkBlueprintCache = new Map();

const VILLAGE_PALETTES =
    Object.freeze({

        plains:
            Object.freeze({

                foundation:
                    'cobblestone',

                stone:
                    'cobblestone',

                stoneAccent:
                    'mossy_cobblestone',

                wall:
                    'oak_planks',

                log:
                    'oak_log',

                floor:
                    'oak_planks',

                roof:
                    'dark_oak_planks',

                roofAccent:
                    'spruce_planks',

                path:
                    'dirt_path',

                window:
                    'glass',

                marketA:
                    'white_wool',

                marketB:
                    'red_wool',

                flatRoof:
                    false

            }),

        cherry:
            Object.freeze({

                foundation:
                    'stone_bricks',

                stone:
                    'stone_bricks',

                stoneAccent:
                    'mossy_cobblestone',

                wall:
                    'cherry_planks',

                log:
                    'dark_oak_log',

                floor:
                    'cherry_planks',

                roof:
                    'dark_oak_planks',

                roofAccent:
                    'cherry_planks',

                path:
                    'dirt_path',

                window:
                    'glass',

                marketA:
                    'pink_wool',

                marketB:
                    'white_wool',

                flatRoof:
                    false

            }),

        savanna:
            Object.freeze({

                foundation:
                    'cobblestone',

                stone:
                    'cobblestone',

                stoneAccent:
                    'bricks',

                wall:
                    'acacia_planks',

                log:
                    'acacia_log',

                floor:
                    'acacia_planks',

                roof:
                    'dark_oak_planks',

                roofAccent:
                    'acacia_planks',

                path:
                    'dirt_path',

                window:
                    'glass',

                marketA:
                    'yellow_wool',

                marketB:
                    'white_wool',

                flatRoof:
                    false

            }),

        taiga:
            Object.freeze({

                foundation:
                    'cobblestone',

                stone:
                    'cobblestone',

                stoneAccent:
                    'mossy_cobblestone',

                wall:
                    'spruce_planks',

                log:
                    'spruce_log',

                floor:
                    'spruce_planks',

                roof:
                    'spruce_planks',

                roofAccent:
                    'stone_bricks',

                path:
                    'dirt_path',

                window:
                    'glass',

                marketA:
                    'white_wool',

                marketB:
                    'red_wool',

                flatRoof:
                    false

            }),

        snowy:
            Object.freeze({

                foundation:
                    'cobblestone',

                stone:
                    'stone_bricks',

                stoneAccent:
                    'cobblestone',

                wall:
                    'spruce_planks',

                log:
                    'spruce_log',

                floor:
                    'spruce_planks',

                roof:
                    'spruce_planks',

                roofAccent:
                    'stone_bricks',

                path:
                    'cobblestone',

                window:
                    'glass',

                marketA:
                    'white_wool',

                marketB:
                    'yellow_wool',

                flatRoof:
                    false

            }),

        desert:
            Object.freeze({

                foundation:
                    'sandstone',

                stone:
                    'sandstone',

                stoneAccent:
                    'chiseled_sandstone',

                wall:
                    'sandstone',

                log:
                    'cut_sandstone',

                floor:
                    'cut_sandstone',

                roof:
                    'sandstone',

                roofAccent:
                    'chiseled_sandstone',

                path:
                    'cut_sandstone',

                window:
                    'glass',

                marketA:
                    'white_wool',

                marketB:
                    'yellow_wool',

                flatRoof:
                    true

            })

    });

const LANDMARK_RADII =
    Object.freeze({

        forest_watchtower:
            18,

        abandoned_farmstead:
            21,

        desert_ruin:
            19,

        jungle_shrine:
            19,

        mountain_lodge:
            20,

        cherry_lodge:
            22,

        swamp_sanctuary:
            18,

        frontier_outpost:
            21,

        windmill:
            21,

        ancient_keep:
            31

    });

function rotatePoint(
    x,
    z,
    rotation
) {

    switch (
        rotation & 3
    ) {

        case 1:

            return [
                -z,
                x
            ];

        case 2:

            return [
                -x,
                -z
            ];

        case 3:

            return [
                z,
                -x
            ];

        default:

            return [
                x,
                z
            ];

    }

}

function createTransform(
    originX,
    originZ,
    rotation = 0
) {

    return (
        localX,
        localZ
    ) => {

        const [
            rx,
            rz
        ] =
            rotatePoint(
                localX,
                localZ,
                rotation
            );

        return {

            x:
                originX +
                rx,

            z:
                originZ +
                rz

        };

    };

}

function toVillageWorld(
    village,
    localX,
    localZ
) {

    const [
        rx,
        rz
    ] =
        rotatePoint(
            localX,
            localZ,
            village.rotation
        );

    return {

        x:
            village.x +
            rx,

        z:
            village.z +
            rz

    };

}

function getVillageType(
    biomeId
) {

    if (
        biomeId ===
        'cherry_grove'
    ) {

        return 'cherry';

    }

    if (
        biomeId ===
        'desert'
    ) {

        return 'desert';

    }

    if (
        biomeId ===
        'savanna'
    ) {

        return 'savanna';

    }

    if (
        biomeId ===
            'snowy_plains' ||

        biomeId ===
            'snowy_taiga'
    ) {

        return 'snowy';

    }

    if (
        biomeId ===
            'taiga' ||

        biomeId ===
            'old_growth_taiga'
    ) {

        return 'taiga';

    }

    return 'plains';

}

function isMountainBiome(
    biomeId
) {

    return (
        biomeId ===
            'mountains' ||

        biomeId ===
            'windswept_hills' ||

        biomeId ===
            'stony_peaks' ||

        biomeId ===
            'frozen_peaks'
    );

}

function keepCacheSmall(
    cache
) {

    if (
        cache.size <=
        MAX_CACHE_SIZE
    ) {

        return;

    }

    const firstKey =
        cache
            .keys()
            .next()
            .value;

    cache.delete(
        firstKey
    );

}

function isValidVillageSurface(
    x,
    z,
    expectedType
) {

    const profile =
        getTerrainProfile(
            x,
            z
        );

    if (
        !profile
            ?.biome
            ?.village
    ) {

        return null;

    }

    if (
        profile.isOcean ||
        profile.isRiver ||
        profile.hasSurfaceWater
    ) {

        return null;

    }

    if (
        profile.height <
            SEA_LEVEL +
                1 ||

        profile.height >
            104
    ) {

        return null;

    }

    if (
        getVillageType(
            profile.biome.id
        ) !==
        expectedType
    ) {

        return null;

    }

    if (
        isUndergroundAir(
            x,
            profile.height,
            z,
            profile
        )
    ) {

        return null;

    }

    return profile;

}

function createVillageCandidate(
    regionX,
    regionZ
) {

    if (
        random2D(
            regionX,
            regionZ,
            20001
        ) >
        VILLAGE_CHANCE
    ) {

        return null;

    }

    const margin =
        31;

    const usable =
        VILLAGE_REGION_SIZE -
        margin *
            2;

    const x =
        regionX *
            VILLAGE_REGION_SIZE +

        margin +

        Math.floor(
            random2D(
                regionX,
                regionZ,
                20017
            ) *
            usable
        );

    const z =
        regionZ *
            VILLAGE_REGION_SIZE +

        margin +

        Math.floor(
            random2D(
                regionX,
                regionZ,
                20029
            ) *
            usable
        );

    const centerProfile =
        getTerrainProfile(
            x,
            z
        );

    if (
        !centerProfile
            ?.biome
            ?.village ||

        centerProfile.isOcean ||

        centerProfile.isRiver ||

        centerProfile
            .hasSurfaceWater
    ) {

        return null;

    }

    const type =
        getVillageType(
            centerProfile
                .biome
                .id
        );

    const sampleOffsets = [

        [0, 0],

        [16, 0],
        [-16, 0],

        [0, 16],
        [0, -16],

        [26, 16],
        [-26, 16],

        [26, -16],
        [-26, -16],

        [0, 31],
        [0, -31]

    ];

    const heights =
        [];

    let validSamples =
        0;

    for (
        const [
            dx,
            dz
        ]
        of sampleOffsets
    ) {

        const profile =
            isValidVillageSurface(
                x + dx,
                z + dz,
                type
            );

        if (!profile) {

            continue;

        }

        validSamples++;

        heights.push(
            profile.height
        );

    }

    if (
        validSamples <
        9
    ) {

        return null;

    }

    const spread =
        Math.max(
            ...heights
        ) -
        Math.min(
            ...heights
        );

    if (
        spread < 3 ||
        spread >
        16
    ) {

        return null;

    }

    return Object.freeze({

        id:
            `${regionX}:${regionZ}`,

        regionX,

        regionZ,

        x,

        z,

        y:
            centerProfile
                .height,

        type,

        rotation:
            Math.floor(
                random2D(
                    regionX,
                    regionZ,
                    20041
                ) *
                4
            ),

        variant:
            Math.floor(
                random2D(
                    regionX,
                    regionZ,
                    20051
                ) *
                4
            ),

        radius:
            VILLAGE_RADIUS,

        palette:
            VILLAGE_PALETTES[
                type
            ]

    });

}

function getVillageCandidate(
    regionX,
    regionZ
) {

    const key =
        `${getWorldSeedHash()}:v:${regionX},${regionZ}`;

    if (
        villageRegionCache
            .has(
                key
            )
    ) {

        return villageRegionCache
            .get(
                key
            );

    }

    const village =
        createVillageCandidate(
            regionX,
            regionZ
        );

    villageRegionCache
        .set(
            key,
            village
        );

    keepCacheSmall(
        villageRegionCache
    );

    return village;

}

function getVillageCandidatesInBounds(
    minX,
    maxX,
    minZ,
    maxZ
) {

    const padding =
        VILLAGE_RADIUS +
        3;

    const minRegionX =
        Math.floor(
            (
                minX -
                padding
            ) /
            VILLAGE_REGION_SIZE
        );

    const maxRegionX =
        Math.floor(
            (
                maxX +
                padding
            ) /
            VILLAGE_REGION_SIZE
        );

    const minRegionZ =
        Math.floor(
            (
                minZ -
                padding
            ) /
            VILLAGE_REGION_SIZE
        );

    const maxRegionZ =
        Math.floor(
            (
                maxZ +
                padding
            ) /
            VILLAGE_REGION_SIZE
        );

    const result =
        [];

    for (
        let rx =
            minRegionX;

        rx <=
            maxRegionX;

        rx++
    ) {

        for (
            let rz =
                minRegionZ;

            rz <=
                maxRegionZ;

            rz++
        ) {

            const village =
                getVillageCandidate(
                    rx,
                    rz
                );

            if (!village) {

                continue;

            }

            const nearestX =
                Math.max(
                    minX,

                    Math.min(
                        village.x,
                        maxX
                    )
                );

            const nearestZ =
                Math.max(
                    minZ,

                    Math.min(
                        village.z,
                        maxZ
                    )
                );

            const dx =
                village.x -
                nearestX;

            const dz =
                village.z -
                nearestZ;

            if (
                dx * dx +
                    dz * dz <=

                village.radius *
                    village.radius
            ) {

                result.push(
                    village
                );

            }

        }

    }

    return result;

}

function getLandmarkType(
    biomeId,
    roll
) {

    if (
        biomeId ===
            'plains' ||

        biomeId ===
            'sunflower_plains' ||

        biomeId ===
            'meadow'
    ) {

        return (
            roll <
            0.62
        )
            ? 'abandoned_farmstead'
            : 'windmill';

    }

    if (
        biomeId ===
        'cherry_grove'
    ) {

        return (
            roll <
            0.88
        )
            ? 'cherry_lodge'
            : 'windmill';

    }

    if (
        biomeId ===
            'jungle' ||

        biomeId ===
            'sparse_jungle'
    ) {

        return 'jungle_shrine';

    }

    if (
        biomeId ===
        'desert'
    ) {

        return (
            roll <
            0.78
        )
            ? 'desert_ruin'
            : null;

    }

    if (
        biomeId ===
            'savanna' ||

        biomeId ===
            'badlands'
    ) {

        return (
            roll <
            0.74
        )
            ? 'frontier_outpost'
            : null;

    }

    if (
        biomeId ===
            'swamp' ||

        biomeId ===
            'mangrove_swamp'
    ) {

        return 'swamp_sanctuary';

    }

    if (
        isMountainBiome(
            biomeId
        )
    ) {

        return 'mountain_lodge';

    }

    if (
        biomeId ===
            'forest' ||

        biomeId ===
            'birch_forest' ||

        biomeId ===
            'dark_forest' ||

        biomeId ===
            'taiga' ||

        biomeId ===
            'old_growth_taiga'
    ) {

        return (
            roll <
            0.68
        )
            ? 'abandoned_farmstead'
            : null;

    }

    return null;

}

function isNearVillage(
    x,
    z,
    distance
) {

    const villages =
        getVillageCandidatesInBounds(

            x -
                distance,

            x +
                distance,

            z -
                distance,

            z +
                distance
        );

    for (
        const village
        of villages
    ) {

        const dx =
            x -
            village.x;

        const dz =
            z -
            village.z;

        const minDistance =
            distance +
            village.radius;

        if (
            dx * dx +
                dz * dz <

            minDistance *
                minDistance
        ) {

            return true;

        }

    }

    return false;

}

function createLandmarkCandidate(
    regionX,
    regionZ
) {

    if (
        random2D(
            regionX,
            regionZ,
            30001
        ) >
        LANDMARK_CHANCE
    ) {

        return null;

    }

    const margin =
        22;

    const usable =
        LANDMARK_REGION_SIZE -
        margin *
            2;

    const x =
        regionX *
            LANDMARK_REGION_SIZE +

        margin +

        Math.floor(
            random2D(
                regionX,
                regionZ,
                30017
            ) *
            usable
        );

    const z =
        regionZ *
            LANDMARK_REGION_SIZE +

        margin +

        Math.floor(
            random2D(
                regionX,
                regionZ,
                30029
            ) *
            usable
        );

    const profile =
        getTerrainProfile(
            x,
            z
        );

    if (
        !profile ||

        profile.isOcean ||

        profile.isRiver ||

        profile.hasSurfaceWater
    ) {

        return null;

    }

    const roll =
        random2D(
            regionX,
            regionZ,
            30041
        );

    const type =
        getLandmarkType(
            profile.biome
                ?.id,
            roll
        );

    if (!type) {

        return null;

    }

    const radius =
        LANDMARK_RADII[
            type
        ] ||
        18;

    if (
        isNearVillage(
            x,
            z,
            radius +
                25
        )
    ) {

        return null;

    }

    const sampleDistance =
        Math.max(

            7,

            Math.floor(
                radius *
                0.48
            )

        );

    const samples = [

        [0, 0],

        [sampleDistance, 0],
        [-sampleDistance, 0],

        [0, sampleDistance],
        [0, -sampleDistance]

    ];

    const heights =
        [];

    for (
        const [
            dx,
            dz
        ]
        of samples
    ) {

        const sample =
            getTerrainProfile(
                x + dx,
                z + dz
            );

        if (
            sample.isOcean ||
            sample.hasSurfaceWater
        ) {

            return null;

        }

        heights.push(
            sample.height
        );

    }

    const spread =
        Math.max(
            ...heights
        ) -
        Math.min(
            ...heights
        );

    const allowedSpread =
        (
            type ===
                'mountain_lodge' ||

            type ===
                'forest_watchtower' ||

            type ===
                'ancient_keep'
        )
            ? 11
            : 8;

    if (
        spread >
        allowedSpread
    ) {

        return null;

    }

    if (
        isUndergroundAir(
            x,
            profile.height,
            z,
            profile
        )
    ) {

        return null;

    }

    return Object.freeze({

        id:
            `${regionX}:${regionZ}:${type}`,

        regionX,

        regionZ,

        type,

        x,

        z,

        y:
            profile.height,

        radius,

        rotation:
            Math.floor(
                random2D(
                    regionX,
                    regionZ,
                    30053
                ) *
                4
            ),

        variant:
            Math.floor(
                random2D(
                    regionX,
                    regionZ,
                    30071
                ) *
                3
            )

    });

}

function getLandmarkCandidate(
    regionX,
    regionZ
) {

    const key =
        `${getWorldSeedHash()}:l:${regionX},${regionZ}`;

    if (
        landmarkRegionCache
            .has(
                key
            )
    ) {

        return landmarkRegionCache
            .get(
                key
            );

    }

    const landmark =
        createLandmarkCandidate(
            regionX,
            regionZ
        );

    landmarkRegionCache
        .set(
            key,
            landmark
        );

    keepCacheSmall(
        landmarkRegionCache
    );

    return landmark;

}

function getLandmarkCandidatesInBounds(
    minX,
    maxX,
    minZ,
    maxZ
) {

    const padding =
        34;

    const minRegionX =
        Math.floor(
            (
                minX -
                padding
            ) /
            LANDMARK_REGION_SIZE
        );

    const maxRegionX =
        Math.floor(
            (
                maxX +
                padding
            ) /
            LANDMARK_REGION_SIZE
        );

    const minRegionZ =
        Math.floor(
            (
                minZ -
                padding
            ) /
            LANDMARK_REGION_SIZE
        );

    const maxRegionZ =
        Math.floor(
            (
                maxZ +
                padding
            ) /
            LANDMARK_REGION_SIZE
        );

    const result =
        [];

    for (
        let rx =
            minRegionX;

        rx <=
            maxRegionX;

        rx++
    ) {

        for (
            let rz =
                minRegionZ;

            rz <=
                maxRegionZ;

            rz++
        ) {

            const landmark =
                getLandmarkCandidate(
                    rx,
                    rz
                );

            if (!landmark) {

                continue;

            }

            const nearestX =
                Math.max(
                    minX,

                    Math.min(
                        landmark.x,
                        maxX
                    )
                );

            const nearestZ =
                Math.max(
                    minZ,

                    Math.min(
                        landmark.z,
                        maxZ
                    )
                );

            const dx =
                landmark.x -
                nearestX;

            const dz =
                landmark.z -
                nearestZ;

            if (
                dx * dx +
                    dz * dz <=

                landmark.radius *
                    landmark.radius
            ) {

                result.push(
                    landmark
                );

            }

        }

    }

    return result;

}

export function getMapPointsOfInterestInBounds(
    minX,
    maxX,
    minZ,
    maxZ
) {

    const villages =
        getVillageCandidatesInBounds(
            minX,
            maxX,
            minZ,
            maxZ
        );

    const landmarks =
        getLandmarkCandidatesInBounds(
            minX,
            maxX,
            minZ,
            maxZ
        );

    return [
        ...villages.map(
            village => ({
                id:
                    `village:${village.id}`,
                kind:
                    'village',
                subtype:
                    village.type,
                x:
                    village.x,
                y:
                    village.y,
                z:
                    village.z,
                radius:
                    village.radius
            })
        ),

        ...landmarks.map(
            landmark => ({
                id:
                    `landmark:${landmark.id}`,
                kind:
                    'landmark',
                subtype:
                    landmark.type,
                x:
                    landmark.x,
                y:
                    landmark.y,
                z:
                    landmark.z,
                radius:
                    landmark.radius
            })
        )
    ];

}

export function isStructureReservedAt(
    x,
    z
) {

    const villageRegionX =
        Math.floor(
            x /
            VILLAGE_REGION_SIZE
        );

    const villageRegionZ =
        Math.floor(
            z /
            VILLAGE_REGION_SIZE
        );

    for (
        let dx = -1;
        dx <= 1;
        dx++
    ) {

        for (
            let dz = -1;
            dz <= 1;
            dz++
        ) {

            const village =
                getVillageCandidate(

                    villageRegionX +
                        dx,

                    villageRegionZ +
                        dz

                );

            if (!village) {

                continue;

            }

            const vx =
                x -
                village.x;

            const vz =
                z -
                village.z;

            if (
                vx * vx +
                    vz * vz <=

                village.radius *
                    village.radius
            ) {

                return true;

            }

        }

    }

    const landmarkRegionX =
        Math.floor(
            x /
            LANDMARK_REGION_SIZE
        );

    const landmarkRegionZ =
        Math.floor(
            z /
            LANDMARK_REGION_SIZE
        );

    for (
        let dx = -1;
        dx <= 1;
        dx++
    ) {

        for (
            let dz = -1;
            dz <= 1;
            dz++
        ) {

            const landmark =
                getLandmarkCandidate(

                    landmarkRegionX +
                        dx,

                    landmarkRegionZ +
                        dz

                );

            if (!landmark) {

                continue;

            }

            const lx =
                x -
                landmark.x;

            const lz =
                z -
                landmark.z;

            const radius =
                landmark.radius +
                2;

            if (
                lx * lx +
                    lz * lz <=

                radius *
                    radius
            ) {

                return true;

            }

        }

    }

    return false;

}

export function isVillageReservedAt(
    x,
    z
) {

    return isStructureReservedAt(
        x,
        z
    );

}

function createWriter({
    minX,
    maxX,
    minZ,
    maxZ,
    setBlock,
    clearBlock
}) {

    const protectedBlocks =
        new Set();

    // Structures ask for the same terrain columns repeatedly while preparing
    // foundations, roads and decorations. Cache them for this chunk build so
    // detailed villages do not recompute biome/noise profiles dozens of times.
    const profileCache =
        new Map();

    function inside(
        x,
        z
    ) {

        return (
            x >= minX &&
            x <= maxX &&
            z >= minZ &&
            z <= maxZ
        );

    }

    function key(
        x,
        y,
        z
    ) {

        return `${x},${y},${z}`;

    }

    return {

        set(
            x,
            y,
            z,
            blockType
        ) {

            if (
                !inside(
                    x,
                    z
                )
            ) {

                return;

            }

            setBlock(
                x,
                y,
                z,
                blockType
            );

            protectedBlocks.add(
                key(
                    x,
                    y,
                    z
                )
            );

        },

        clear(
            x,
            y,
            z
        ) {

            if (
                !inside(
                    x,
                    z
                )
            ) {

                return;

            }

            if (
                protectedBlocks.has(
                    key(
                        x,
                        y,
                        z
                    )
                )
            ) {

                return;

            }

            clearBlock(
                x,
                y,
                z
            );

        },

        profile(
            x,
            z
        ) {
            const profileKey =
                `${x},${z}`;

            if (
                profileCache.has(
                    profileKey
                )
            ) {
                return profileCache.get(
                    profileKey
                );
            }

            const profile =
                getTerrainProfile(
                    x,
                    z
                );

            profileCache.set(
                profileKey,
                profile
            );

            return profile;

        },

        inside

    };

}

function prepareColumn(
    writer,
    x,
    z,
    baseY,
    foundation,
    clearHeight =
        8
) {

    const profile =
        writer.profile(
            x,
            z
        );

    const clearTop =
        Math.max(

            profile.height +
                3,

            baseY +
                clearHeight

        );

    for (
        let y =
            baseY +
                1;

        y <=
            clearTop;

        y++
    ) {

        writer.clear(
            x,
            y,
            z
        );

    }

    const bottom =
        Math.max(

            baseY -
                6,

            Math.min(
                profile.height,
                baseY
            )

        );

    for (
        let y =
            bottom;

        y <=
            baseY;

        y++
    ) {

        writer.set(
            x,
            y,
            z,
            foundation
        );

    }

}

function prepareRect(
    writer,
    transform,
    width,
    depth,
    baseY,
    foundation,
    clearHeight =
        9,
    margin =
        0
) {

    const halfW =
        Math.floor(
            width /
            2
        );

    const halfD =
        Math.floor(
            depth /
            2
        );

    for (
        let x =
            -halfW -
                margin;

        x <=
            halfW +
                margin;

        x++
    ) {

        for (
            let z =
                -halfD -
                    margin;

            z <=
                halfD +
                    margin;

            z++
        ) {

            const point =
                transform(
                    x,
                    z
                );

            prepareColumn(
                writer,
                point.x,
                point.z,
                baseY,
                foundation,
                clearHeight
            );

        }

    }

}

function setLocal(
    writer,
    transform,
    x,
    y,
    z,
    type
) {

    const point =
        transform(
            x,
            z
        );

    writer.set(
        point.x,
        y,
        point.z,
        type
    );

}

function getArchitecturalAccent(
    palette
) {

    const wall =
        String(
            palette.wall ||
            ''
        );

    if (
        wall.includes(
            'spruce'
        )
    ) {

        return 'calcite';

    }

    if (
        wall.includes(
            'cherry'
        )
    ) {

        return 'calcite';

    }

    if (
        wall.includes(
            'acacia'
        )
    ) {

        return 'white_terracotta';

    }

    if (
        wall.includes(
            'oak'
        )
    ) {

        return 'smooth_stone';

    }

    if (
        wall.includes(
            'sandstone'
        )
    ) {

        return 'cut_sandstone';

    }

    return (
        palette.stoneAccent ||
        palette.stone ||
        'stone_bricks'
    );

}

function getStrippedBeam(
    palette
) {

    const log =
        String(
            palette.log ||
            ''
        );

    if (
        log ===
        'oak_log'
    ) {

        return 'stripped_oak_log';

    }

    if (
        log ===
        'spruce_log'
    ) {

        return 'stripped_spruce_log';

    }

    if (
        log ===
        'cherry_log'
    ) {

        return 'stripped_cherry_log';

    }

    if (
        log ===
        'dark_oak_log'
    ) {

        return 'stripped_dark_oak_log';

    }

    return (
        palette.log ||
        'oak_log'
    );

}

function decorateBuildingInterior(
    writer,
    transform,
    {
        baseY,

        halfW,
        halfD,

        width,

        wallHeight,

        storeys,

        role,

        palette,

        grand
    }
) {

    const beam =
        getStrippedBeam(
            palette
        );

    const accent =
        getArchitecturalAccent(
            palette
        );

    for (
        let z =
            -halfD +
                1;

        z <=
            halfD -
                1;

        z += 4
    ) {

        for (
            let x =
                -halfW +
                    1;

            x <=
                halfW -
                    1;

            x++
        ) {

            setLocal(
                writer,
                transform,
                x,
                baseY +
                    wallHeight -
                    1,
                z,
                beam
            );

        }

    }

    if (
        width >= 11
    ) {

        for (
            let z =
                -halfD +
                    2;

            z <=
                halfD -
                    2;

            z++
        ) {

            if (
                z === 0 ||
                z === 1
            ) {

                continue;

            }

            for (
                let level = 1;
                level <= 3;
                level++
            ) {

                setLocal(
                    writer,
                    transform,
                    0,
                    baseY +
                        level,
                    z,

                    level === 1
                        ? palette.wall
                        : accent
                );

            }

        }

        for (
            let z =
                -halfD +
                    2;

            z <=
                halfD -
                    2;

            z++
        ) {

            setLocal(
                writer,
                transform,
                0,
                baseY + 4,
                z,
                beam
            );

        }

    }

    if (
        role ===
            'house' ||
        role ===
            'library'
    ) {

        setLocal(
            writer,
            transform,
            -halfW + 1,
            baseY + 1,
            -halfD + 1,
            'furnace'
        );

        setLocal(
            writer,
            transform,
            -halfW + 2,
            baseY + 1,
            -halfD + 1,
            'smoker'
        );

        setLocal(
            writer,
            transform,
            -halfW + 1,
            baseY + 1,
            -halfD + 2,
            'crafting_table'
        );

        setLocal(
            writer,
            transform,
            -halfW + 2,
            baseY + 1,
            -halfD + 2,
            'barrel'
        );

        setLocal(
            writer,
            transform,
            -2,
            baseY + 1,
            1,
            'barrel'
        );

        setLocal(
            writer,
            transform,
            -1,
            baseY + 1,
            1,
            'barrel'
        );

        if (grand) {

            setLocal(
                writer,
                transform,
                -2,
                baseY + 2,
                1,
                'flower_pot'
            );

            setLocal(
                writer,
                transform,
                -1,
                baseY + 2,
                1,
                'cake'
            );

        }

    }

    if (
        role ===
            'library' ||
        grand
    ) {

        for (
            let x =
                1;

            x <=
                halfW -
                    2;

            x++
        ) {

            setLocal(
                writer,
                transform,
                x,
                baseY + 1,
                -halfD + 1,
                'bookshelf'
            );

            if (
                x %
                    2 ===
                0
            ) {

                setLocal(
                    writer,
                    transform,
                    x,
                    baseY + 2,
                    -halfD + 1,
                    'bookshelf'
                );

            }

        }

        setLocal(
            writer,
            transform,
            halfW - 2,
            baseY + 1,
            0,
            'lectern'
        );

    }

    if (
        role ===
        'workshop'
    ) {

        const machines = [

            'furnace',
            'smithing_table',
            'crafting_table',
            'barrel'

        ];

        for (
            let index = 0;
            index <
                machines.length;
            index++
        ) {

            setLocal(
                writer,
                transform,

                -halfW +
                    1 +
                    index,

                baseY + 1,

                -halfD +
                    1,

                machines[
                    index
                ]
            );

        }

    }

    if (
        role ===
        'barn'
    ) {

        for (
            const [
                x,
                z
            ]
            of [
                [-2, -2],
                [-1, -2],

                [2, -2],

                [-2, 1],
                [2, 1],

                [2, 2]
            ]
        ) {

            setLocal(
                writer,
                transform,
                x,
                baseY + 1,
                z,
                'hay_block'
            );

        }

        setLocal(
            writer,
            transform,
            0,
            baseY + 1,
            -halfD + 1,
            'barrel'
        );

    }

    if (
        role ===
            'house' &&
        halfW >=
            4
    ) {

        setLocal(
            writer,
            transform,
            halfW - 2,
            baseY + 1,
            halfD - 2,
            'red_wool'
        );

        setLocal(
            writer,
            transform,
            halfW - 2,
            baseY + 1,
            halfD - 3,
            'white_wool'
        );

        setLocal(
            writer,
            transform,
            halfW - 3,
            baseY + 1,
            halfD - 2,
            'barrel'
        );

    }

    setLocal(
        writer,
        transform,
        -2,
        baseY +
            wallHeight -
            2,
        0,
        'lantern'
    );

    if (
        width >=
        11
    ) {

        setLocal(
            writer,
            transform,
            2,
            baseY +
                wallHeight -
                2,
            0,
            'lantern'
        );

    }

    if (
        storeys >
        1
    ) {

        for (
            let x =
                -halfW +
                    2;

            x <=
                halfW -
                    2;

            x += 2
        ) {

            setLocal(
                writer,
                transform,
                x,
                baseY + 5,
                -halfD + 1,
                'bookshelf'
            );

        }

        setLocal(
            writer,
            transform,
            halfW - 2,
            baseY + 5,
            halfD - 2,
            'red_wool'
        );

        setLocal(
            writer,
            transform,
            halfW - 2,
            baseY + 5,
            halfD - 3,
            'white_wool'
        );

        setLocal(
            writer,
            transform,
            -halfW + 2,
            baseY + 5,
            halfD - 2,
            'barrel'
        );

        setLocal(
            writer,
            transform,
            0,
            baseY + 6,
            0,
            'lantern'
        );

    }

}

function buildWindowBox(
    writer,
    transform,
    x,
    baseY,
    z,
    palette
) {

    setLocal(
        writer,
        transform,
        x,
        baseY + 1,
        z,
        palette.log
    );

    setLocal(
        writer,
        transform,
        x,
        baseY + 2,
        z,
        'flowering_azalea_leaves'
    );

}

function buildGabledBuilding(
    writer,
    {
        x,
        z,

        rotation = 0,

        palette,

        width = 9,
        depth = 9,

        wallHeight = 4,

        storeys = 1,

        role = 'house',

        porch = true,

        chimney = false,

        stoneLower = false,

        decay = 0,

        flatRoof =
            palette
                ?.flatRoof ||
            false
    }
) {

    const centerProfile =
        writer.profile(
            x,
            z
        );

    if (
        centerProfile
            .hasSurfaceWater
    ) {

        return;

    }

    const baseY =
        centerProfile.height;

    const transform =
        createTransform(
            x,
            z,
            rotation
        );

    const halfW =
        Math.floor(
            width /
            2
        );

    const halfD =
        Math.floor(
            depth /
            2
        );

    const windowBlock =
        palette.window ||
        'glass';

    const beam =
        getStrippedBeam(
            palette
        );

    const accent =
        getArchitecturalAccent(
            palette
        );

    const roofTrim =
        palette.roofAccent ||
        palette.roof ||
        palette.stone ||
        'stone_bricks';

    const grand =
        width >= 11 ||
        storeys > 1;

    prepareRect(
        writer,
        transform,

        width,
        depth,

        baseY,

        palette.foundation,

        wallHeight +
            12,

        2
    );

    for (
        let lx =
            -halfW;

        lx <=
            halfW;

        lx++
    ) {

        for (
            let lz =
                -halfD;

            lz <=
                halfD;

            lz++
        ) {

            setLocal(
                writer,
                transform,
                lx,
                baseY,
                lz,
                palette.floor
            );

        }

    }

    for (
        let lx =
            -halfW;

        lx <=
            halfW;

        lx++
    ) {

        for (
            const lz
            of [
                -halfD,
                halfD
            ]
        ) {

            setLocal(
                writer,
                transform,
                lx,
                baseY + 1,
                lz,

                stoneLower
                    ? roofTrim
                    : palette.wall
            );

        }

    }

    for (
        let lz =
            -halfD + 1;

        lz <=
            halfD - 1;

        lz++
    ) {

        for (
            const lx
            of [
                -halfW,
                halfW
            ]
        ) {

            setLocal(
                writer,
                transform,
                lx,
                baseY + 1,
                lz,

                stoneLower
                    ? roofTrim
                    : palette.wall
            );

        }

    }

    for (
        let level = 1;

        level <=
            wallHeight;

        level++
    ) {

        for (
            let lx =
                -halfW;

            lx <=
                halfW;

            lx++
        ) {

            for (
                let lz =
                    -halfD;

                lz <=
                    halfD;

                lz++
            ) {

                const boundary =
                    Math.abs(
                        lx
                    ) ===
                        halfW ||

                    Math.abs(
                        lz
                    ) ===
                        halfD;

                if (!boundary) {

                    continue;

                }

                const doorway =
                    lz ===
                        halfD &&

                    lx ===
                        0 &&

                    level <=
                        2;

                if (doorway) {

                    continue;

                }

                const upperDoor =
                    grand &&

                    storeys >
                        1 &&

                    lz ===
                        halfD &&

                    lx ===
                        0 &&

                    (
                        level ===
                            5 ||
                        level ===
                            6
                    );

                if (upperDoor) {

                    continue;

                }

                const lowerWindow =
                    level === 2;

                const upperWindow =
                    storeys >
                        1 &&
                    level === 6;

                const windowLevel =
                    lowerWindow ||
                    upperWindow;

                const frontBackWindow =
                    windowLevel &&

                    Math.abs(
                        lz
                    ) ===
                        halfD &&

                    (
                        lx ===
                            -halfW +
                                2 ||

                        lx ===
                            halfW -
                                2
                    );

                const sideWindow =
                    windowLevel &&

                    Math.abs(
                        lx
                    ) ===
                        halfW &&

                    (
                        lz ===
                            -halfD +
                                2 ||

                        lz ===
                            halfD -
                                2
                    );

                if (
                    frontBackWindow ||
                    sideWindow
                ) {

                    setLocal(
                        writer,
                        transform,
                        lx,
                        baseY +
                            level,
                        lz,
                        windowBlock
                    );

                    continue;

                }

                const corner =
                    Math.abs(
                        lx
                    ) ===
                        halfW &&

                    Math.abs(
                        lz
                    ) ===
                        halfD;

                const verticalBeam =
                    (
                        Math.abs(
                            lz
                        ) ===
                            halfD &&

                        lx %
                            4 ===
                            0
                    ) ||

                    (
                        Math.abs(
                            lx
                        ) ===
                            halfW &&

                        lz %
                            4 ===
                            0
                    );

                const world =
                    transform(
                        lx,
                        lz
                    );

                if (
                    !corner &&
                    !verticalBeam &&

                    decay >
                        0 &&

                    random2D(
                        world.x +
                            level *
                                19,

                        world.z -
                            level *
                                11,

                        41001
                    ) <
                    decay
                ) {

                    continue;

                }

                let type =
                    palette.wall;

                if (
                    corner ||
                    verticalBeam
                ) {

                    type =
                        beam;

                }

                if (
                    stoneLower &&
                    level === 1 &&
                    !corner &&
                    !verticalBeam
                ) {

                    type =
                        roofTrim;

                }

                if (
                    grand &&

                    level >= 2 &&
                    level <= 3 &&

                    !corner &&
                    !verticalBeam &&

                    Math.abs(
                        lz
                    ) ===
                        halfD &&

                    Math.abs(
                        lx
                    ) <=
                        2
                ) {

                    type =
                        accent;

                }

                setLocal(
                    writer,
                    transform,
                    lx,
                    baseY +
                        level,
                    lz,
                    type
                );

            }

        }

    }

    const beamLevels =
        storeys >
            1
            ? [
                4,
                wallHeight
            ]
            : [
                wallHeight
            ];

    for (
        const level
        of beamLevels
    ) {

        for (
            let lx =
                -halfW;

            lx <=
                halfW;

            lx++
        ) {

            for (
                const lz
                of [
                    -halfD,
                    halfD
                ]
            ) {

                if (
                    lz ===
                        halfD &&
                    lx ===
                        0 &&
                    level ===
                        wallHeight
                ) {

                    continue;

                }

                setLocal(
                    writer,
                    transform,
                    lx,
                    baseY +
                        level,
                    lz,
                    beam
                );

            }

        }

        for (
            let lz =
                -halfD + 1;

            lz <=
                halfD - 1;

            lz++
        ) {

            for (
                const lx
                of [
                    -halfW,
                    halfW
                ]
            ) {

                setLocal(
                    writer,
                    transform,
                    lx,
                    baseY +
                        level,
                    lz,
                    beam
                );

            }

        }

    }

    if (
        storeys >
        1
    ) {

        const floorY =
            baseY +
            4;

        for (
            let lx =
                -halfW +
                    1;

            lx <=
                halfW -
                    1;

            lx++
        ) {

            for (
                let lz =
                    -halfD +
                        1;

                lz <=
                    halfD -
                        1;

                lz++
            ) {

                if (
                    lx ===
                        halfW -
                            1 &&

                    lz >=
                        halfD -
                            4
                ) {

                    continue;

                }

                setLocal(
                    writer,
                    transform,
                    lx,
                    floorY,
                    lz,
                    palette.floor
                );

            }

        }

        for (
            let step = 0;
            step < 4;
            step++
        ) {

            setLocal(
                writer,
                transform,

                halfW -
                    1,

                baseY +
                    1 +
                    step,

                halfD -
                    1 -
                    step,

                palette.floor
            );

        }

    }

    if (flatRoof) {

        const roofY =
            baseY +
            wallHeight +
            1;

        for (
            let lx =
                -halfW -
                    1;

            lx <=
                halfW +
                    1;

            lx++
        ) {

            for (
                let lz =
                    -halfD -
                        1;

                lz <=
                    halfD +
                        1;

                lz++
            ) {

                setLocal(
                    writer,
                    transform,
                    lx,
                    roofY,
                    lz,
                    palette.roof
                );

            }

        }

        for (
            let lx =
                -halfW -
                    1;

            lx <=
                halfW +
                    1;

            lx++
        ) {

            for (
                const lz
                of [
                    -halfD - 1,
                    halfD + 1
                ]
            ) {

                if (
                    lx %
                        2 ===
                        0
                ) {

                    setLocal(
                        writer,
                        transform,
                        lx,
                        roofY + 1,
                        lz,
                        palette.roofAccent
                    );

                }

            }

        }

        for (
            let lz =
                -halfD;

            lz <=
                halfD;

            lz++
        ) {

            for (
                const lx
                of [
                    -halfW - 1,
                    halfW + 1
                ]
            ) {

                if (
                    lz %
                        2 ===
                        0
                ) {

                    setLocal(
                        writer,
                        transform,
                        lx,
                        roofY + 1,
                        lz,
                        palette.roofAccent
                    );

                }

            }

        }

    }

    else {

        const roofHalf =
            halfW +
            1;

        for (
            let layer = 0;

            layer <=
                roofHalf;

            layer++
        ) {

            const left =
                -roofHalf +
                layer;

            const right =
                roofHalf -
                layer;

            const roofY =
                baseY +
                wallHeight +
                1 +
                layer;

            for (
                let lz =
                    -halfD -
                        1;

                lz <=
                    halfD +
                        1;

                lz++
            ) {

                const xs =
                    left ===
                        right
                        ? [
                            left
                        ]
                        : [
                            left,
                            right
                        ];

                for (
                    const lx
                    of xs
                ) {

                    const world =
                        transform(
                            lx,
                            lz
                        );

                    if (
                        decay >
                            0 &&

                        random2D(
                            world.x +
                                roofY,

                            world.z,

                            41101
                        ) <
                        decay *
                            0.35
                    ) {

                        continue;

                    }

                    const gableEdge =
                        lz ===
                            -halfD -
                                1 ||

                        lz ===
                            halfD +
                                1;

                    setLocal(
                        writer,
                        transform,
                        lx,
                        roofY,
                        lz,

                        gableEdge
                            ? roofTrim
                            : palette.roof
                    );

                }

            }

        }

        for (
            let layer = 0;

            layer <
                roofHalf;

            layer++
        ) {

            const innerRadius =
                halfW -
                layer;

            if (
                innerRadius <
                0
            ) {

                continue;

            }

            const y =
                baseY +
                wallHeight +
                1 +
                layer;

            for (
                const gableZ
                of [
                    -halfD,
                    halfD
                ]
            ) {

                for (
                    let lx =
                        -innerRadius;

                    lx <=
                        innerRadius;

                    lx++
                ) {

                    let type =
                        grand
                            ? accent
                            : palette.wall;

                    if (
                        lx === 0
                    ) {

                        type =
                            beam;

                    }

                    if (
                        Math.abs(
                            lx
                        ) ===
                            innerRadius
                    ) {

                        type =
                            roofTrim;

                    }

                    if (
                        grand &&

                        lx === 0 &&

                        (
                            layer === 1 ||
                            layer === 2
                        )
                    ) {

                        type =
                            windowBlock;

                    }

                    setLocal(
                        writer,
                        transform,
                        lx,
                        y,
                        gableZ,
                        type
                    );

                }

            }

        }

        const ridgeY =
            baseY +
            wallHeight +
            1 +
            roofHalf;

        for (
            let lz =
                -halfD -
                    1;

            lz <=
                halfD +
                    1;

            lz++
        ) {

            setLocal(
                writer,
                transform,
                0,
                ridgeY,
                lz,
                roofTrim
            );

        }

    }

    if (
        grand &&
        !flatRoof
    ) {

        const projectionDepth =
            halfD +
            2;

        for (
            let lx = -4;
            lx <= 4;
            lx++
        ) {

            for (
                let lz =
                    halfD +
                        1;

                lz <=
                    halfD +
                        2;

                lz++
            ) {

                const world =
                    transform(
                        lx,
                        lz
                    );

                prepareColumn(
                    writer,
                    world.x,
                    world.z,
                    baseY,
                    palette.foundation,
                    8
                );

                setLocal(
                    writer,
                    transform,
                    lx,
                    baseY,
                    lz,
                    palette.floor
                );

            }

        }

        for (
            let lx = -3;
            lx <= 3;
            lx++
        ) {

            for (
                let level = 1;
                level <= 3;
                level++
            ) {

                if (
                    lx === 0 &&
                    level <= 2
                ) {

                    continue;

                }

                const window =
                    level === 2 &&
                    Math.abs(
                        lx
                    ) === 2;

                setLocal(
                    writer,
                    transform,
                    lx,
                    baseY + level,
                    projectionDepth,

                    window
                        ? windowBlock

                        : Math.abs(
                            lx
                        ) === 3
                            ? beam
                            : accent
                );

            }

        }

        for (
            const lx
            of [
                -3,
                3
            ]
        ) {

            for (
                let zOffset = 1;
                zOffset <= 2;
                zOffset++
            ) {

                for (
                    let level = 1;
                    level <= 3;
                    level++
                ) {

                    setLocal(
                        writer,
                        transform,
                        lx,
                        baseY + level,
                        halfD +
                            zOffset,
                        beam
                    );

                }

            }

        }

        for (
            let lx = -4;
            lx <= 4;
            lx++
        ) {

            for (
                let lz =
                    halfD +
                        1;

                lz <=
                    halfD +
                        3;

                lz++
            ) {

                setLocal(
                    writer,
                    transform,
                    lx,
                    baseY + 4,
                    lz,
                    palette.floor
                );

            }

        }

        if (
            storeys >
            1
        ) {

            for (
                let lx = -4;
                lx <= 4;
                lx++
            ) {

                setLocal(
                    writer,
                    transform,
                    lx,
                    baseY + 5,
                    halfD + 3,

                    (
                        lx === -4 ||
                        lx === 4 ||
                        lx === 0
                    )
                        ? beam
                        : windowBlock
                );

            }

            for (
                const lx
                of [
                    -4,
                    4
                ]
            ) {

                for (
                    let level = 1;
                    level <= 4;
                    level++
                ) {

                    setLocal(
                        writer,
                        transform,
                        lx,
                        baseY + level,
                        halfD + 3,
                        beam
                    );

                }

            }

        }

        for (
            let layer = 0;
            layer <= 4;
            layer++
        ) {

            const left =
                -4 +
                layer;

            const right =
                4 -
                layer;

            const y =
                baseY +
                5 +
                layer;

            for (
                let zOffset = 1;
                zOffset <= 3;
                zOffset++
            ) {

                const roofZ =
                    halfD +
                    zOffset;

                const xs =
                    left ===
                        right
                        ? [
                            left
                        ]
                        : [
                            left,
                            right
                        ];

                for (
                    const lx
                    of xs
                ) {

                    setLocal(
                        writer,
                        transform,
                        lx,
                        y,
                        roofZ,

                        zOffset === 3
                            ? roofTrim
                            : palette.roof
                    );

                }

            }

        }

        for (
            let layer = 0;
            layer < 4;
            layer++
        ) {

            const radius =
                3 -
                layer;

            const y =
                baseY +
                5 +
                layer;

            for (
                let lx =
                    -radius;

                lx <=
                    radius;

                lx++
            ) {

                let type =
                    accent;

                if (
                    lx === 0
                ) {

                    type =
                        beam;

                }

                if (
                    Math.abs(
                        lx
                    ) === radius
                ) {

                    type =
                        roofTrim;

                }

                setLocal(
                    writer,
                    transform,
                    lx,
                    y,
                    halfD + 2,
                    type
                );

            }

        }

        buildWindowBox(
            writer,
            transform,
            -2,
            baseY,
            halfD + 3,
            palette
        );

        buildWindowBox(
            writer,
            transform,
            2,
            baseY,
            halfD + 3,
            palette
        );

    }

    else if (
        porch &&
        !flatRoof
    ) {

        for (
            let lx = -3;
            lx <= 3;
            lx++
        ) {

            for (
                let lz =
                    halfD +
                        1;

                lz <=
                    halfD +
                        2;

                lz++
            ) {

                const point =
                    transform(
                        lx,
                        lz
                    );

                prepareColumn(
                    writer,
                    point.x,
                    point.z,
                    baseY,
                    palette.foundation,
                    5
                );

                setLocal(
                    writer,
                    transform,
                    lx,
                    baseY,
                    lz,
                    palette.floor
                );

            }

        }

        for (
            const lx
            of [
                -2,
                2
            ]
        ) {

            for (
                let level = 1;
                level <= 3;
                level++
            ) {

                setLocal(
                    writer,
                    transform,
                    lx,
                    baseY + level,
                    halfD + 2,
                    beam
                );

            }

        }

        for (
            let lx = -3;
            lx <= 3;
            lx++
        ) {

            for (
                let lz =
                    halfD +
                        1;

                lz <=
                    halfD +
                        3;

                lz++
            ) {

                setLocal(
                    writer,
                    transform,
                    lx,
                    baseY + 4,
                    lz,

                    (
                        lx === -3 ||
                        lx === 3
                    )
                        ? roofTrim
                        : palette.roof
                );

            }

        }

    }

    if (chimney) {

        const chimneyX =
            -halfW +
            1;

        const chimneyZ =
            -halfD +
            1;

        const roofTop =
            baseY +
            wallHeight +
            halfW +
            3;

        const chimneyBlock =
            palette.stone === 'sandstone'
                ? 'cut_sandstone'
                : 'stone_bricks';

        for (
            let y =
                baseY + 1;

            y <=
                roofTop;

            y++
        ) {

            setLocal(
                writer,
                transform,
                chimneyX,
                y,
                chimneyZ,
                chimneyBlock
            );

        }

        setLocal(
            writer,
            transform,
            chimneyX,
            roofTop + 1,
            chimneyZ,
            'campfire'
        );

    }

    setLocal(
        writer,
        transform,
        -2,
        baseY + 3,
        halfD + 1,
        'lantern'
    );

    setLocal(
        writer,
        transform,
        2,
        baseY + 3,
        halfD + 1,
        'lantern'
    );

    // Hand-built facade pass: deepen the silhouette with flower boxes,
    // exposed timber and a small front gable instead of relying on a single
    // rectangular shell. This is deliberately block-light so large villages
    // still generate comfortably.
    if (
        !flatRoof &&
        role !== 'barn' &&
        width >= 9
    ) {

        const planterXs = [
            -halfW + 2,
            halfW - 2
        ];

        for (const planterX of planterXs) {
            setLocal(
                writer,
                transform,
                planterX,
                baseY + 1,
                halfD + 1,
                palette.floor
            );

            setLocal(
                writer,
                transform,
                planterX,
                baseY + 2,
                halfD + 1,
                'flowering_azalea_leaves'
            );
        }

        for (const supportX of [-halfW, halfW]) {
            setLocal(
                writer,
                transform,
                supportX,
                baseY + 2,
                halfD + 1,
                beam
            );

            setLocal(
                writer,
                transform,
                supportX,
                baseY + 3,
                halfD + 1,
                beam
            );
        }

        // Smaller houses receive a projecting entrance gable inspired by
        // timber-frame cottages. Grand/two-storey buildings already have the
        // larger projecting facade above.
        if (!grand && porch) {
            const frontZ = halfD + 2;

            for (let level = 1; level <= 3; level++) {
                setLocal(writer, transform, -2, baseY + level, frontZ, beam);
                setLocal(writer, transform, 2, baseY + level, frontZ, beam);
            }

            for (let layer = 0; layer <= 3; layer++) {
                const radius = 3 - layer;
                const y = baseY + 4 + layer;
                const xs = radius === 0 ? [0] : [-radius, radius];

                for (const lx of xs) {
                    for (let zOffset = -1; zOffset <= 1; zOffset++) {
                        setLocal(
                            writer,
                            transform,
                            lx,
                            y,
                            frontZ + zOffset,
                            zOffset === 1 ? roofTrim : palette.roof
                        );
                    }
                }
            }

            setLocal(
                writer,
                transform,
                0,
                baseY + 5,
                frontZ,
                windowBlock
            );
        }
    }

    // Side bay windows give larger homes a second readable volume instead
    // of a single box with a roof. Keep the footprint shallow so roads and
    // neighbouring plots remain clear.
    if (
        !flatRoof &&
        role !== 'barn' &&
        width >= 9 &&
        random2D(x, z, 41277) > 0.24
    ) {
        const side =
            random2D(x, z, 41291) < 0.5
                ? -1
                : 1;

        const bayX =
            side * (halfW + 1);

        for (let lz = -2; lz <= 2; lz++) {
            setLocal(
                writer,
                transform,
                bayX,
                baseY,
                lz,
                palette.foundation
            );

            setLocal(
                writer,
                transform,
                bayX,
                baseY + 1,
                lz,
                Math.abs(lz) === 2
                    ? beam
                    : accent
            );

            setLocal(
                writer,
                transform,
                bayX,
                baseY + 2,
                lz,
                Math.abs(lz) <= 1
                    ? windowBlock
                    : beam
            );

            setLocal(
                writer,
                transform,
                bayX,
                baseY + 3,
                lz,
                Math.abs(lz) <= 1
                    ? windowBlock
                    : beam
            );

            setLocal(
                writer,
                transform,
                bayX,
                baseY + 4,
                lz,
                palette.roofAccent || palette.roof
            );
        }

        const outerX =
            side * (halfW + 2);

        for (let lz = -2; lz <= 2; lz++) {
            setLocal(
                writer,
                transform,
                outerX,
                baseY + 4,
                lz,
                palette.roof
            );
        }

        setLocal(
            writer,
            transform,
            outerX,
            baseY + 2,
            0,
            'lantern'
        );
    }

    decorateBuildingInterior(
        writer,
        transform,
        {

            baseY,

            halfW,
            halfD,

            width,

            wallHeight,

            storeys,

            role,

            palette,

            grand

        }
    );

}

function buildSquareTower(
    writer,
    {
        x,
        z,

        rotation = 0,

        palette,

        width = 7,

        height = 10
    }
) {

    const profile =
        writer.profile(
            x,
            z
        );

    const baseY =
        profile.height;

    const transform =
        createTransform(
            x,
            z,
            rotation
        );

    const half =
        Math.floor(
            width /
            2
        );

    const windowBlock =
        palette.window ||
        'glass';

    prepareRect(
        writer,
        transform,
        width,
        width,
        baseY,
        palette.foundation,
        height +
            6,
        1
    );

    for (
        let lx =
            -half;

        lx <=
            half;

        lx++
    ) {

        for (
            let lz =
                -half;

            lz <=
                half;

            lz++
        ) {

            setLocal(
                writer,
                transform,
                lx,
                baseY,
                lz,
                palette.stone
            );

        }

    }

    for (
        let level = 1;

        level <=
            height;

        level++
    ) {

        for (
            let lx =
                -half;

            lx <=
                half;

            lx++
        ) {

            for (
                let lz =
                    -half;

                lz <=
                    half;

                lz++
            ) {

                const boundary =
                    Math.abs(
                        lx
                    ) ===
                        half ||

                    Math.abs(
                        lz
                    ) ===
                        half;

                if (!boundary) {

                    continue;

                }

                const doorway =
                    lz ===
                        half &&

                    lx ===
                        0 &&

                    level <=
                        2;

                if (doorway) {

                    continue;

                }

                const corner =
                    Math.abs(
                        lx
                    ) ===
                        half &&

                    Math.abs(
                        lz
                    ) ===
                        half;

                const window =
                    !corner &&

                    (
                        level === 3 ||
                        level ===
                            height -
                                2
                    ) &&

                    (
                        (
                            Math.abs(
                                lx
                            ) ===
                                half &&

                            lz === 0
                        ) ||

                        (
                            Math.abs(
                                lz
                            ) ===
                                half &&

                            lx === 0
                        )
                    );

                setLocal(
                    writer,
                    transform,
                    lx,
                    baseY +
                        level,
                    lz,

                    window
                        ? windowBlock
                        : corner
                            ? palette.log
                            : palette.wall
                );

            }

        }

    }

    for (
        const floorLevel
        of [
            3,
            6,
            height - 2
        ]
    ) {

        if (
            floorLevel <= 0 ||
            floorLevel >= height
        ) {

            continue;

        }

        for (
            let lx =
                -half +
                    1;

            lx <=
                half -
                    1;

            lx++
        ) {

            for (
                let lz =
                    -half +
                        1;

                lz <=
                    half -
                        1;

                lz++
            ) {

                if (
                    lx ===
                        half -
                            1 &&

                    lz >=
                        half -
                            3
                ) {

                    continue;

                }

                setLocal(
                    writer,
                    transform,
                    lx,
                    baseY +
                        floorLevel,
                    lz,
                    palette.floor
                );

            }

        }

    }

    for (
        let layer = 0;

        layer <=
            half +
                1;

        layer++
    ) {

        const radius =
            Math.max(
                0,
                half +
                    1 -
                    layer
            );

        const y =
            baseY +
            height +
            1 +
            layer;

        for (
            let lx =
                -radius;

            lx <=
                radius;

            lx++
        ) {

            for (
                let lz =
                    -radius;

                lz <=
                    radius;

                lz++
            ) {

                if (
                    radius >
                        0 &&

                    Math.abs(
                        lx
                    ) !==
                        radius &&

                    Math.abs(
                        lz
                    ) !==
                        radius
                ) {

                    continue;

                }

                setLocal(
                    writer,
                    transform,
                    lx,
                    y,
                    lz,
                    palette.roof
                );

            }

        }

    }

    const spireBaseY =
        baseY +
        height +
        half +
        3;

    const spireBlock =
        palette.stone === 'sandstone'
            ? palette.stoneAccent
            : palette.log;

    setLocal(writer, transform, 0, spireBaseY, 0, spireBlock);
    setLocal(writer, transform, 0, spireBaseY + 1, 0, spireBlock);
    setLocal(writer, transform, 0, spireBaseY + 2, 0, 'lantern');

}

function buildPathAt(
    writer,
    village,
    localX,
    localZ,
    width = 0
) {

    for (
        let ox =
            -width;

        ox <=
            width;

        ox++
    ) {

        for (
            let oz =
                -width;

            oz <=
                width;

            oz++
        ) {

            if (
                width >
                    0 &&

                ox * ox +
                    oz * oz >

                width *
                    width +
                    1
            ) {

                continue;

            }

            const point =
                toVillageWorld(
                    village,

                    localX +
                        ox,

                    localZ +
                        oz
                );

            const profile =
                writer.profile(
                    point.x,
                    point.z
                );

            if (
                profile.isOcean ||
                profile.hasSurfaceWater
            ) {

                continue;

            }

            writer.set(
                point.x,
                profile.height,
                point.z,
                village.palette
                    .path
            );

            writer.clear(
                point.x,
                profile.height +
                    1,
                point.z
            );

            writer.clear(
                point.x,
                profile.height +
                    2,
                point.z
            );

        }

    }

}

function buildRoadSegment(
    writer,
    village,
    ax,
    az,
    bx,
    bz,
    width = 1
) {

    const dx =
        bx -
        ax;

    const dz =
        bz -
        az;

    const steps =
        Math.max(
            Math.abs(
                dx
            ),
            Math.abs(
                dz
            )
        );

    if (
        steps <= 0
    ) {

        return;

    }

    for (
        let step = 0;

        step <=
            steps;

        step++
    ) {

        const t =
            step /
            steps;

        const x =
            Math.round(
                ax +
                dx *
                    t
            );

        const z =
            Math.round(
                az +
                dz *
                    t
            );

        buildPathAt(
            writer,
            village,
            x,
            z,
            width
        );

    }

}

function buildRoadPolyline(
    writer,
    village,
    points,
    width = 1
) {

    for (
        let index = 0;

        index <
            points.length -
                1;

        index++
    ) {

        const a =
            points[
                index
            ];

        const b =
            points[
                index +
                    1
            ];

        buildRoadSegment(
            writer,
            village,
            a[0],
            a[1],
            b[0],
            b[1],
            width
        );

    }

}

function buildVillagePlaza(
    writer,
    village
) {

    for (
        let x = -6;
        x <= 6;
        x++
    ) {

        for (
            let z = -6;
            z <= 6;
            z++
        ) {

            if (
                Math.sqrt(
                    x * x +
                    z * z
                ) >
                6.4
            ) {

                continue;

            }

            const point =
                toVillageWorld(
                    village,
                    x,
                    z
                );

            const profile =
                writer.profile(
                    point.x,
                    point.z
                );

            const stone =
                random2D(
                    point.x,
                    point.z,
                    50001
                ) <
                0.32;

            writer.set(
                point.x,
                profile.height,
                point.z,

                stone
                    ? village
                        .palette
                        .stone
                    : village
                        .palette
                        .path
            );

            writer.clear(
                point.x,
                profile.height +
                    1,
                point.z
            );

            writer.clear(
                point.x,
                profile.height +
                    2,
                point.z
            );

        }

    }

}

function buildVillageWell(
    writer,
    village
) {

    const center =
        toVillageWorld(
            village,
            0,
            0
        );

    const baseY =
        writer.profile(
            center.x,
            center.z
        ).height;

    const transform =
        createTransform(
            center.x,
            center.z,
            village.rotation
        );

    for (
        let lx = -2;
        lx <= 2;
        lx++
    ) {

        for (
            let lz = -2;
            lz <= 2;
            lz++
        ) {

            const point =
                transform(
                    lx,
                    lz
                );

            prepareColumn(
                writer,
                point.x,
                point.z,
                baseY,
                village.palette
                    .stone,
                6
            );

            setLocal(
                writer,
                transform,
                lx,
                baseY,
                lz,
                village.palette
                    .stone
            );

        }

    }

    for (
        let lx = -1;
        lx <= 1;
        lx++
    ) {

        for (
            let lz = -1;
            lz <= 1;
            lz++
        ) {

            setLocal(
                writer,
                transform,
                lx,
                baseY + 1,
                lz,
                'sandstone'
            );

        }

    }

    for (
        let lx = -2;
        lx <= 2;
        lx++
    ) {

        for (
            const lz
            of [
                -2,
                2
            ]
        ) {

            setLocal(
                writer,
                transform,
                lx,
                baseY + 1,
                lz,
                village.palette
                    .stoneAccent
            );

        }

    }

    for (
        let lz = -1;
        lz <= 1;
        lz++
    ) {

        for (
            const lx
            of [
                -2,
                2
            ]
        ) {

            setLocal(
                writer,
                transform,
                lx,
                baseY + 1,
                lz,
                village.palette
                    .stoneAccent
            );

        }

    }

    for (
        const [
            lx,
            lz
        ]
        of [
            [-2, -2],
            [2, -2],
            [-2, 2],
            [2, 2]
        ]
    ) {

        for (
            let level = 2;
            level <= 5;
            level++
        ) {

            setLocal(
                writer,
                transform,
                lx,
                baseY + level,
                lz,
                village.palette
                    .log
            );

        }

    }

    for (
        let lx = -2;
        lx <= 2;
        lx++
    ) {

        for (
            let lz = -2;
            lz <= 2;
            lz++
        ) {

            if (
                Math.abs(
                    lx
                ) === 2 ||

                Math.abs(
                    lz
                ) === 2
            ) {

                setLocal(
                    writer,
                    transform,
                    lx,
                    baseY + 6,
                    lz,
                    village.palette
                        .roof
                );

            }

        }

    }

}

function buildMarketStall(
    writer,
    village,
    localX,
    localZ,
    facing,
    clothType
) {

    const center =
        toVillageWorld(
            village,
            localX,
            localZ
        );

    const rotation =
        (
            village.rotation +
            facing
        ) &
        3;

    const transform =
        createTransform(
            center.x,
            center.z,
            rotation
        );

    const baseY =
        writer.profile(
            center.x,
            center.z
        ).height;

    for (
        let lx = -2;
        lx <= 2;
        lx++
    ) {

        for (
            let lz = -1;
            lz <= 1;
            lz++
        ) {

            const point =
                transform(
                    lx,
                    lz
                );

            prepareColumn(
                writer,
                point.x,
                point.z,
                baseY,
                village.palette
                    .foundation,
                5
            );

            setLocal(
                writer,
                transform,
                lx,
                baseY,
                lz,
                village.palette
                    .floor
            );

        }

    }

    for (
        const lx
        of [
            -2,
            2
        ]
    ) {

        for (
            const lz
            of [
                -1,
                1
            ]
        ) {

            for (
                let level = 1;
                level <= 3;
                level++
            ) {

                setLocal(
                    writer,
                    transform,
                    lx,
                    baseY + level,
                    lz,
                    village.palette
                        .log
                );

            }

        }

    }

    for (
        let lx = -2;
        lx <= 2;
        lx++
    ) {

        for (
            let lz = -1;
            lz <= 1;
            lz++
        ) {

            setLocal(
                writer,
                transform,
                lx,
                baseY + 4,
                lz,

                (
                    (
                        lx +
                        lz
                    ) &
                    1
                ) === 0

                    ? clothType

                    : village
                        .palette
                        .marketA
            );

        }

    }

    setLocal(
        writer,
        transform,
        -1,
        baseY + 1,
        0,
        'barrel'
    );

    setLocal(
        writer,
        transform,
        1,
        baseY + 1,
        0,
        'hay_block'
    );

}

function buildFarm(
    writer,
    village,
    localX,
    localZ,
    width = 13,
    depth = 11
) {

    const center =
        toVillageWorld(
            village,
            localX,
            localZ
        );

    const baseY =
        writer.profile(
            center.x,
            center.z
        ).height;

    const transform =
        createTransform(
            center.x,
            center.z,
            village.rotation
        );

    const halfW =
        Math.floor(
            width /
            2
        );

    const halfD =
        Math.floor(
            depth /
            2
        );

    prepareRect(
        writer,
        transform,
        width,
        depth,
        baseY,
        village.palette
            .foundation,
        4,
        0
    );

    for (
        let x =
            -halfW;

        x <=
            halfW;

        x++
    ) {

        for (
            let z =
                -halfD;

            z <=
                halfD;

            z++
        ) {

            const border =
                Math.abs(
                    x
                ) ===
                    halfW ||

                Math.abs(
                    z
                ) ===
                    halfD;

            if (border) {

                setLocal(
                    writer,
                    transform,
                    x,
                    baseY,
                    z,
                    village.palette
                        .log
                );

                continue;

            }

            if (
                x === 0
            ) {

                setLocal(
                    writer,
                    transform,
                    x,
                    baseY,
                    z,
                    'farmland_moist'
                );

                continue;

            }

            setLocal(
                writer,
                transform,
                x,
                baseY,
                z,
                'farmland_moist'
            );

            const world =
                transform(
                    x,
                    z
                );

            if (
                random2D(
                    world.x,
                    world.z,
                    52001
                ) >
                0.08
            ) {

                const cropRoll =
                    random2D(
                        world.x,
                        world.z,
                        52011
                    );

                const cropType =
                    cropRoll < 0.52
                        ? 'wheat_stage7'
                        : cropRoll < 0.72
                            ? 'carrots_stage3'
                            : cropRoll < 0.88
                                ? 'potatoes_stage3'
                                : 'beetroots_stage3';

                setLocal(
                    writer,
                    transform,
                    x,
                    baseY + 1,
                    z,
                    cropType
                );

            }

        }

    }

    setLocal(
        writer,
        transform,
        halfW - 1,
        baseY + 1,
        halfD - 1,
        'composter'
    );

}

function buildHayPile(
    writer,
    village,
    localX,
    localZ
) {

    const center =
        toVillageWorld(
            village,
            localX,
            localZ
        );

    const baseY =
        writer.profile(
            center.x,
            center.z
        ).height;

    const transform =
        createTransform(
            center.x,
            center.z,
            village.rotation
        );

    const blocks = [

        [0, 0, 0],
        [1, 0, 0],
        [-1, 0, 0],

        [0, 0, 1],
        [1, 0, 1],

        [0, 1, 0],
        [1, 1, 0],

        [0, 2, 0]

    ];

    for (
        const [
            x,
            y,
            z
        ]
        of blocks
    ) {

        setLocal(
            writer,
            transform,
            x,
            baseY + 1 + y,
            z,
            'hay_block'
        );

    }

}

function buildStreetLight(
    writer,
    village,
    localX,
    localZ
) {

    const point =
        toVillageWorld(
            village,
            localX,
            localZ
        );

    const baseY =
        writer.profile(
            point.x,
            point.z
        ).height;

    writer.set(
        point.x,
        baseY,
        point.z,
        village.palette
            .stone
    );

    writer.set(
        point.x,
        baseY + 1,
        point.z,
        village.palette
            .log
    );

    writer.set(
        point.x,
        baseY + 2,
        point.z,
        village.palette
            .log
    );

    writer.set(
        point.x,
        baseY + 3,
        point.z,
        'lantern'
    );

}

function buildVillageBuilding(
    writer,
    village,
    plot
) {

    const point =
        toVillageWorld(
            village,
            plot.x,
            plot.z
        );

    const rotation =
        (
            village.rotation +
            plot.facing
        ) &
        3;

    buildGabledBuilding(
        writer,
        {

            x:
                point.x,

            z:
                point.z,

            rotation,

            palette:
                village.palette,

            width:
                plot.width,

            depth:
                plot.depth,

            wallHeight:
                plot.storeys >
                    1
                    ? 7
                    : 4,

            storeys:
                plot.storeys ||
                1,

            role:
                plot.role ||
                'house',

            porch:
                plot.porch !==
                false,

            chimney:
                Boolean(
                    plot.chimney
                ),

            stoneLower:
                Boolean(
                    plot.stoneLower
                ),

            flatRoof:
                village.palette
                    .flatRoof

        }
    );

    // Selected homes gain a perpendicular secondary volume. The resulting
    // L-shape breaks the copy-pasted cottage silhouette and produces the kind
    // of layered manor/riverside profiles seen in handcrafted villages.
    if (
        plot.wing &&
        !village.palette.flatRoof
    ) {
        const local = createTransform(point.x, point.z, rotation);
        const side = plot.wingSide === -1 ? -1 : 1;
        const wingCenter = local(
            side * (Math.floor(plot.width / 2) + 3),
            -1
        );

        buildGabledBuilding(
            writer,
            {
                x: wingCenter.x,
                z: wingCenter.z,
                rotation: (rotation + 1) & 3,
                palette: village.palette,
                width: 7,
                depth: 7,
                wallHeight: 4,
                storeys: 1,
                role: plot.role === 'library' ? 'library' : 'house',
                porch: false,
                chimney: false,
                stoneLower: Boolean(plot.stoneLower),
                flatRoof: false
            }
        );
    }

}

function buildTownHall(
    writer,
    village
) {

    const point =
        toVillageWorld(
            village,
            0,
            -18
        );

    buildGabledBuilding(
        writer,
        {

            x:
                point.x,

            z:
                point.z,

            rotation:
                village.rotation,

            palette:
                village.palette,

            width:
                13,

            depth:
                15,

            wallHeight:
                7,

            storeys:
                2,

            role:
                'library',

            porch:
                true,

            chimney:
                village.type !==
                    'desert',

            stoneLower:
                true,

            flatRoof:
                village.palette
                    .flatRoof

        }
    );

    const towerPoint =
        toVillageWorld(
            village,
            0,
            -27
        );

    buildSquareTower(
        writer,
        {

            x:
                towerPoint.x,

            z:
                towerPoint.z,

            rotation:
                village.rotation,

            palette:
                village.palette,

            width:
                7,

            height:
                village.type ===
                    'desert'
                    ? 11
                    : 14

        }
    );

    if (village.type !== 'desert') {
        for (const [wingX, facing] of [[-11, 3], [11, 1]]) {
            const wing = toVillageWorld(village, wingX, -18);
            buildGabledBuilding(
                writer,
                {
                    x: wing.x,
                    z: wing.z,
                    rotation: (village.rotation + facing) & 3,
                    palette: village.palette,
                    width: 7,
                    depth: 9,
                    wallHeight: 4,
                    storeys: 1,
                    role: wingX < 0 ? 'library' : 'workshop',
                    porch: true,
                    chimney: wingX > 0,
                    stoneLower: true,
                    flatRoof: false
                }
            );
        }
    }

}

function getVillagePlots(
    village
) {

    const variant =
        village.variant;

    const jitter =
        (
            index,
            axis
        ) => {

            const value =
                random2D(

                    village.regionX *
                        31 +
                        index,

                    village.regionZ *
                        47 +
                        axis,

                    53001
                );

            return (
                Math.floor(
                    value *
                    5
                ) -
                2
            );

        };

    const raw = [

        {
            x: -27,
            z: -7,
            facing: 3,
            width: 9,
            depth: 7,
            role: 'house',
            chimney: true
        },

        {
            x: 27,
            z: -4,
            facing: 1,
            width: 9,
            depth: 7,
            role: 'workshop',
            chimney: true,
            stoneLower: true
        },

        {
            x: -22,
            z: 19,
            facing: 3,
            width: 9,
            depth: 9,
            role: 'library'
        },

        {
            x: 22,
            z: 20,
            facing: 1,
            width: 9,
            depth: 9,
            role: 'house',
            chimney: true,
            wing: true,
            wingSide: 1,

            storeys:
                variant === 1
                    ? 2
                    : 1
        },

        {
            x: -8,
            z: 34,
            facing: 2,
            width: 11,
            depth: 9,
            role: 'barn',
            porch: false
        },

        {
            x: 29,
            z: 33,
            facing: 2,
            width: 9,
            depth: 7,
            role: 'house'
        },

        {
            x: -36,
            z: 10,
            facing: 3,
            width: 9,
            depth: 7,
            role: 'house',
            chimney: true
        },

        {
            x: 36,
            z: 13,
            facing: 1,
            width: 9,
            depth: 7,
            role: 'house'
        },

        {
            x: -17,
            z: -28,
            facing: 0,
            width: 9,
            depth: 7,
            role: 'workshop',
            chimney: true,
            stoneLower: true
        },

        {
            x: 16,
            z: -24,
            facing: 0,
            width: 9,
            depth: 7,
            role: 'house',
            porch: true
        },

        {
            x: -2,
            z: 50,
            facing: 2,
            width: 11,
            depth: 9,
            role: 'house',
            chimney: true,
            storeys: 2,
            wing: true,
            wingSide: -1
        },

        {
            x: 39,
            z: -18,
            facing: 1,
            width: 11,
            depth: 9,
            role: 'library',
            storeys: 2
        },

        {
            x: -53,
            z: -8,
            facing: 3,
            width: 9,
            depth: 9,
            role: 'house',
            chimney: true,
            stoneLower: true
        },

        {
            x: 54,
            z: 10,
            facing: 1,
            width: 11,
            depth: 9,
            role: 'house',
            chimney: true,
            storeys: variant === 2 ? 2 : 1,
            wing: true,
            wingSide: -1
        },

        {
            x: -44,
            z: -36,
            facing: 0,
            width: 11,
            depth: 9,
            role: 'workshop',
            chimney: true,
            stoneLower: true
        },

        {
            x: 44,
            z: -38,
            facing: 0,
            width: 9,
            depth: 9,
            role: 'house',
            chimney: true,
            stoneLower: true
        },

        {
            x: -27,
            z: 59,
            facing: 2,
            width: 11,
            depth: 9,
            role: 'house',
            chimney: true,
            storeys: variant === 0 ? 2 : 1
        },

        {
            x: 27,
            z: 61,
            facing: 2,
            width: 9,
            depth: 9,
            role: variant === 3 ? 'library' : 'house',
            chimney: true
        },

        {
            x: -25,
            z: -56,
            facing: 0,
            width: 11,
            depth: 9,
            role: 'house',
            chimney: true,
            storeys: 2,
            wing: true,
            wingSide: 1,
            stoneLower: true
        },

        {
            x: 25,
            z: -57,
            facing: 0,
            width: 9,
            depth: 9,
            role: 'house',
            chimney: true,
            wing: variant % 2 === 0,
            wingSide: -1
        },

        {
            x: -64,
            z: 20,
            facing: 3,
            width: 9,
            depth: 9,
            role: 'house',
            chimney: true,
            stoneLower: true
        },

        {
            x: 64,
            z: 22,
            facing: 1,
            width: 11,
            depth: 9,
            role: 'workshop',
            chimney: true,
            stoneLower: true
        },

        {
            x: -72,
            z: -18,
            facing: 3,
            width: 11,
            depth: 9,
            role: 'house',
            chimney: true,
            storeys: 2,
            wing: true,
            wingSide: 1,
            stoneLower: true
        },

        {
            x: 73,
            z: -14,
            facing: 1,
            width: 11,
            depth: 9,
            role: 'house',
            chimney: true,
            storeys: variant === 1 ? 2 : 1,
            wing: true,
            wingSide: -1
        },

        {
            x: -49,
            z: 67,
            facing: 2,
            width: 9,
            depth: 9,
            role: 'library',
            chimney: true,
            stoneLower: true
        },

        {
            x: 51,
            z: 69,
            facing: 2,
            width: 11,
            depth: 9,
            role: 'house',
            chimney: true,
            storeys: 2,
            stoneLower: true
        }

    ];

    return raw.map(
        (
            plot,
            index
        ) => ({

            ...plot,

            x:
                plot.x +
                jitter(
                    index,
                    1
                ),

            z:
                plot.z +
                jitter(
                    index,
                    2
                )

        })
    );

}

function getVillageTreeBlocks(
    village
) {

    if (village.type === 'taiga' || village.type === 'snowy') {
        return {
            log: 'spruce_log',
            leaves: 'spruce_leaves'
        };
    }

    if (village.type === 'savanna') {
        return {
            log: 'acacia_log',
            leaves: 'acacia_leaves'
        };
    }

    if (village.type === 'cherry') {
        return {
            log: 'cherry_log',
            leaves: 'cherry_leaves'
        };
    }

    return {
        log: 'oak_log',
        leaves: 'oak_leaves'
    };

}

function buildVillageOrnamentalTree(
    writer,
    village,
    localX,
    localZ,
    salt = 0
) {

    if (village.type === 'desert') {
        return;
    }

    const point =
        toVillageWorld(
            village,
            localX,
            localZ
        );

    const profile =
        writer.profile(
            point.x,
            point.z
        );

    if (
        profile.isOcean ||
        profile.isRiver ||
        profile.hasSurfaceWater
    ) {
        return;
    }

    const { log, leaves } =
        getVillageTreeBlocks(
            village
        );

    const trunkHeight =
        4 +
        Math.floor(
            random2D(
                point.x,
                point.z,
                56001 + salt
            ) * 2
        );

    for (let y = 1; y <= trunkHeight; y++) {
        writer.set(
            point.x,
            profile.height + y,
            point.z,
            log
        );
    }

    for (let dy = -1; dy <= 1; dy++) {
        const radius =
            dy === 1
                ? 1
                : 2;

        for (let dx = -radius; dx <= radius; dx++) {
            for (let dz = -radius; dz <= radius; dz++) {
                if (
                    Math.abs(dx) === radius &&
                    Math.abs(dz) === radius &&
                    random2D(point.x + dx, point.z + dz, 56019 + salt) < 0.44
                ) {
                    continue;
                }

                if (dx === 0 && dz === 0 && dy <= 0) {
                    continue;
                }

                writer.set(
                    point.x + dx,
                    profile.height + trunkHeight + dy,
                    point.z + dz,
                    leaves
                );
            }
        }
    }

    writer.set(
        point.x,
        profile.height + trunkHeight + 2,
        point.z,
        leaves
    );

}

function buildVillageGarden(
    writer,
    village,
    localX,
    localZ,
    width = 7,
    depth = 5,
    salt = 0
) {

    const center =
        toVillageWorld(
            village,
            localX,
            localZ
        );

    const transform =
        createTransform(
            center.x,
            center.z,
            village.rotation
        );

    const halfW = Math.floor(width / 2);
    const halfD = Math.floor(depth / 2);
    const beam = getStrippedBeam(village.palette);
    const flowers = village.type === 'desert'
        ? ['dead_bush', 'flower_pot']
        : village.type === 'snowy'
            ? ['fern', 'dandelion', 'oxeye_daisy']
            : village.type === 'cherry'
                ? ['pink_tulip', 'pink_petals', 'peony', 'allium', 'flowering_azalea_leaves']
                : ['poppy', 'dandelion', 'cornflower', 'pink_tulip', 'oxeye_daisy', 'allium'];

    for (let lx = -halfW; lx <= halfW; lx++) {
        for (let lz = -halfD; lz <= halfD; lz++) {
            const world = transform(lx, lz);
            const profile = writer.profile(world.x, world.z);

            if (
                profile.isOcean ||
                profile.isRiver ||
                profile.hasSurfaceWater
            ) {
                continue;
            }

            const border =
                Math.abs(lx) === halfW ||
                Math.abs(lz) === halfD;

            if (border) {
                if ((Math.abs(lx + lz) & 1) === 0) {
                    writer.set(
                        world.x,
                        profile.height,
                        world.z,
                        village.palette.stoneAccent || village.palette.stone
                    );
                }
                continue;
            }

            writer.set(
                world.x,
                profile.height,
                world.z,
                village.type === 'desert'
                    ? 'sand'
                    : 'grass_block'
            );

            writer.clear(world.x, profile.height + 1, world.z);

            const roll = random2D(world.x, world.z, 56101 + salt);
            if (roll < 0.58) {
                const flower = flowers[
                    Math.floor(
                        random2D(world.x, world.z, 56131 + salt) * flowers.length
                    ) % flowers.length
                ];
                writer.set(
                    world.x,
                    profile.height + 1,
                    world.z,
                    flower
                );
            }
        }
    }

    for (const [lx, lz] of [[-halfW, -halfD], [halfW, halfD]]) {
        const world = transform(lx, lz);
        const profile = writer.profile(world.x, world.z);
        if (profile.hasSurfaceWater) continue;

        writer.set(world.x, profile.height + 1, world.z, beam);
        writer.set(world.x, profile.height + 2, world.z, 'lantern');
    }

}

function buildVillage(
    writer,
    village
) {

    const bend =
        village.variant -
        1;

    buildRoadPolyline(
        writer,
        village,
        [
            [1, 64],
            [1, 49],
            [2, 33],
            [-1, 20],
            [0, 8],
            [0, 0]
        ],
        1
    );

    buildRoadPolyline(
        writer,
        village,
        [
            [-63, -4 + bend],
            [-48, 0 + bend],
            [-31, 0],
            [-18, 3],
            [-7, 1],
            [0, 0]
        ],
        1
    );

    buildRoadPolyline(
        writer,
        village,
        [
            [0, 0],
            [10, -1],
            [23, 3],
            [35, 7],
            [48, 7],
            [64, 10]
        ],
        1
    );

    buildRoadPolyline(
        writer,
        village,
        [
            [-4, -4],
            [-11, -14],
            [-22, -24],
            [-36, -31],
            [-50, -40]
        ],
        1
    );

    buildRoadPolyline(
        writer,
        village,
        [
            [4, -4],
            [12, -12],
            [23, -19],
            [36, -27],
            [50, -41]
        ],
        1
    );

    buildRoadPolyline(
        writer,
        village,
        [
            [-1, 7],
            [-8, 18],
            [-9, 32],
            [-13, 45]
        ],
        0
    );

    buildRoadPolyline(
        writer,
        village,
        [
            [3, 7],
            [12, 19],
            [25, 28],
            [38, 35]
        ],
        0
    );

    buildRoadPolyline(
        writer,
        village,
        [
            [-13, 45],
            [-20, 53],
            [-27, 59]
        ],
        0
    );

    buildRoadPolyline(
        writer,
        village,
        [
            [38, 35],
            [39, 48],
            [27, 61]
        ],
        0
    );

    buildRoadPolyline(
        writer,
        village,
        [
            [-36, -31],
            [-31, -45],
            [-25, -56]
        ],
        0
    );

    buildRoadPolyline(
        writer,
        village,
        [
            [36, -27],
            [31, -44],
            [25, -57]
        ],
        0
    );

    buildRoadPolyline(
        writer,
        village,
        [
            [-48, 0 + bend],
            [-57, 10],
            [-64, 20]
        ],
        0
    );

    buildRoadPolyline(
        writer,
        village,
        [
            [48, 7],
            [57, 13],
            [64, 22]
        ],
        0
    );

    buildRoadPolyline(
        writer,
        village,
        [
            [-63, -4 + bend],
            [-70, -10],
            [-72, -18]
        ],
        0
    );

    buildRoadPolyline(
        writer,
        village,
        [
            [64, 10],
            [70, 0],
            [73, -14]
        ],
        0
    );

    buildRoadPolyline(
        writer,
        village,
        [
            [-27, 59],
            [-38, 64],
            [-49, 67]
        ],
        0
    );

    buildRoadPolyline(
        writer,
        village,
        [
            [27, 61],
            [39, 66],
            [51, 69]
        ],
        0
    );

    buildVillagePlaza(
        writer,
        village
    );

    buildVillageWell(
        writer,
        village
    );

    buildTownHall(
        writer,
        village
    );

    for (
        const plot
        of getVillagePlots(
            village
        )
    ) {

        buildVillageBuilding(
            writer,
            village,
            plot
        );

    }

    buildMarketStall(
        writer,
        village,
        -8,
        7,
        1,
        village.palette
            .marketB
    );

    buildMarketStall(
        writer,
        village,
        8,
        7,
        3,
        village.palette
            .marketB
    );

    buildMarketStall(
        writer,
        village,
        -14,
        11,
        1,
        village.palette
            .marketA
    );

    buildMarketStall(
        writer,
        village,
        15,
        11,
        3,
        village.palette
            .marketA
    );

    const farmX =
        village.variant %
            2 ===
            0
            ? -33
            : 33;

    const farmZ =
        34;

    buildFarm(
        writer,
        village,
        farmX,
        farmZ,
        13,
        11
    );

    buildFarm(
        writer,
        village,
        -farmX,
        farmZ + 6,
        11,
        9
    );

    buildFarm(
        writer,
        village,
        -55,
        43,
        15,
        11
    );

    buildFarm(
        writer,
        village,
        55,
        46,
        15,
        11
    );

    buildVillageGarden(writer, village, -14, 26, 7, 5, 1);
    buildVillageGarden(writer, village, 15, 29, 7, 5, 2);
    buildVillageGarden(writer, village, -46, 20, 9, 5, 3);
    buildVillageGarden(writer, village, 47, 25, 9, 5, 4);
    buildVillageGarden(writer, village, -27, -45, 7, 5, 5);
    buildVillageGarden(writer, village, 29, -46, 7, 5, 6);

    for (const [treeX, treeZ, salt] of [
        [-17, 12, 11],
        [17, 14, 12],
        [-42, 29, 13],
        [42, 32, 14],
        [-12, 57, 15],
        [12, 58, 16]
    ]) {
        buildVillageOrnamentalTree(
            writer,
            village,
            treeX,
            treeZ,
            salt
        );
    }

    buildRoadPolyline(
        writer,
        village,
        [
            [0, 14],

            [
                farmX *
                    0.42,
                24
            ],

            [
                farmX *
                    0.72,
                31
            ],

            [
                farmX,
                farmZ
            ]
        ],
        0
    );


    buildRoadPolyline(
        writer,
        village,
        [
            [0, 16],
            [
                -farmX *
                    0.38,
                26
            ],
            [
                -farmX *
                    0.66,
                34
            ],
            [
                -farmX,
                farmZ + 6
            ]
        ],
        0
    );

    buildRoadPolyline(
        writer,
        village,
        [
            [-13, 45],
            [-34, 44],
            [-55, 43]
        ],
        0
    );

    buildRoadPolyline(
        writer,
        village,
        [
            [38, 35],
            [48, 40],
            [55, 46]
        ],
        0
    );

    buildHayPile(
        writer,
        village,

        farmX >
            0
            ? 20
            : -20,

        35
    );

    buildHayPile(
        writer,
        village,
        farmX >
            0
            ? -22
            : 22,
        41
    );

    const lights = [

        [-8, -3],
        [8, 3],

        [-18, 5],
        [18, 8],

        [-8, 22],
        [12, 24],

        [-25, -20],
        [27, -18],

        [-34, 10],
        [34, 12],

        [-14, 35],
        [15, 38],

        [-47, -4],
        [49, 8],
        [-39, -33],
        [40, -32],
        [-24, 54],
        [24, 56],
        [-52, 42],
        [52, 44]

    ];

    for (
        const [
            x,
            z
        ]
        of lights
    ) {

        buildStreetLight(
            writer,
            village,
            x,
            z
        );

    }

}

function landmarkTransform(
    landmark
) {

    return createTransform(
        landmark.x,
        landmark.z,
        landmark.rotation
    );

}

function buildLandmarkPath(
    writer,
    landmark,
    points,
    blockType =
        'dirt_path'
) {

    const transform =
        landmarkTransform(
            landmark
        );

    for (
        let index = 0;

        index <
            points.length -
                1;

        index++
    ) {

        const a =
            points[
                index
            ];

        const b =
            points[
                index +
                    1
            ];

        const dx =
            b[0] -
            a[0];

        const dz =
            b[1] -
            a[1];

        const steps =
            Math.max(
                Math.abs(
                    dx
                ),
                Math.abs(
                    dz
                )
            );

        for (
            let step = 0;

            step <=
                steps;

            step++
        ) {

            const t =
                step /
                Math.max(
                    1,
                    steps
                );

            const lx =
                Math.round(
                    a[0] +
                    dx *
                        t
                );

            const lz =
                Math.round(
                    a[1] +
                    dz *
                        t
                );

            const world =
                transform(
                    lx,
                    lz
                );

            const profile =
                writer.profile(
                    world.x,
                    world.z
                );

            writer.set(
                world.x,
                profile.height,
                world.z,
                blockType
            );

            writer.clear(
                world.x,
                profile.height + 1,
                world.z
            );

        }

    }

}

function buildForestWatchtower(
    writer,
    landmark
) {

    const palette = {

        foundation:
            'mossy_cobblestone',

        stone:
            'cobblestone',

        wall:
            'spruce_planks',

        log:
            'spruce_log',

        floor:
            'spruce_planks',

        roof:
            'spruce_planks',

        roofAccent:
            'stone_bricks',

        window:
            'glass'

    };

    buildSquareTower(
        writer,
        {

            x:
                landmark.x,

            z:
                landmark.z,

            rotation:
                landmark.rotation,

            palette,

            width:
                9,

            height:
                12

        }
    );

    buildLandmarkPath(
        writer,
        landmark,
        [
            [0, 5],
            [1, 11],
            [-1, 18]
        ]
    );

}

function buildAbandonedFarmstead(
    writer,
    landmark
) {

    const palette = {

        foundation:
            'mossy_cobblestone',

        stone:
            'cobblestone',

        stoneAccent:
            'mossy_cobblestone',

        wall:
            'oak_planks',

        log:
            'oak_log',

        floor:
            'oak_planks',

        roof:
            'dark_oak_planks',

        roofAccent:
            'spruce_planks',

        window:
            'glass',

        flatRoof:
            false

    };

    buildGabledBuilding(
        writer,
        {

            x:
                landmark.x -
                4,

            z:
                landmark.z,

            rotation:
                landmark.rotation,

            palette,

            width:
                9,

            depth:
                9,

            wallHeight:
                4,

            role:
                'house',

            porch:
                true,

            chimney:
                true,

            stoneLower:
                true,

            decay:
                0.045

        }
    );

    const transform =
        landmarkTransform(
            landmark
        );

    const farmCenter =
        transform(
            9,
            4
        );

    const baseY =
        writer.profile(
            farmCenter.x,
            farmCenter.z
        ).height;

    const farmTransform =
        createTransform(
            farmCenter.x,
            farmCenter.z,
            landmark.rotation
        );

    prepareRect(
        writer,
        farmTransform,
        9,
        11,
        baseY,
        'cobblestone',
        4,
        0
    );

    for (
        let x = -4;
        x <= 4;
        x++
    ) {

        for (
            let z = -5;
            z <= 5;
            z++
        ) {

            if (
                Math.abs(
                    x
                ) === 4 ||

                Math.abs(
                    z
                ) === 5
            ) {

                continue;

            }

            if (
                x === 0
            ) {

                setLocal(
                    writer,
                    farmTransform,
                    x,
                    baseY,
                    z,
                    'farmland_moist'
                );

                continue;

            }

            setLocal(
                writer,
                farmTransform,
                x,
                baseY,
                z,
                'farmland'
            );

            const world =
                farmTransform(
                    x,
                    z
                );

            if (
                random2D(
                    world.x,
                    world.z,
                    61001
                ) >
                0.48
            ) {

                setLocal(
                    writer,
                    farmTransform,
                    x,
                    baseY + 1,
                    z,
                    'wheat_stage7'
                );

            }

        }

    }

    buildLandmarkPath(
        writer,
        landmark,
        [
            [-4, 5],
            [0, 11],
            [2, 18]
        ]
    );

}

function buildDesertRuin(
    writer,
    landmark
) {

    const transform =
        landmarkTransform(
            landmark
        );

    const baseY =
        writer.profile(
            landmark.x,
            landmark.z
        ).height;

    prepareRect(
        writer,
        transform,
        17,
        17,
        baseY,
        'sandstone',
        10,
        1
    );

    for (
        let tier = 0;
        tier < 3;
        tier++
    ) {

        const radius =
            7 -
            tier *
                2;

        const y =
            baseY +
            tier;

        for (
            let x =
                -radius;

            x <=
                radius;

            x++
        ) {

            for (
                let z =
                    -radius;

                z <=
                    radius;

                z++
            ) {

                const edge =
                    Math.abs(
                        x
                    ) ===
                        radius ||

                    Math.abs(
                        z
                    ) ===
                        radius;

                if (
                    tier !== 0 &&
                    !edge
                ) {

                    continue;

                }

                setLocal(
                    writer,
                    transform,
                    x,
                    y,
                    z,

                    edge
                        ? 'sandstone'
                        : 'cut_sandstone'
                );

            }

        }

    }

    for (
        let level = 3;
        level <= 7;
        level++
    ) {

        for (
            let x = -3;
            x <= 3;
            x++
        ) {

            for (
                let z = -3;
                z <= 3;
                z++
            ) {

                const boundary =
                    Math.abs(
                        x
                    ) === 3 ||

                    Math.abs(
                        z
                    ) === 3;

                if (!boundary) {

                    continue;

                }

                if (
                    z === 3 &&
                    x === 0 &&
                    level <= 5
                ) {

                    continue;

                }

                const pillar =
                    Math.abs(
                        x
                    ) === 3 &&

                    Math.abs(
                        z
                    ) === 3;

                setLocal(
                    writer,
                    transform,
                    x,
                    baseY + level,
                    z,

                    pillar
                        ? 'chiseled_sandstone'
                        : 'sandstone'
                );

            }

        }

    }

    for (
        let x = -4;
        x <= 4;
        x++
    ) {

        for (
            let z = -4;
            z <= 4;
            z++
        ) {

            if (
                Math.abs(
                    x
                ) === 4 ||

                Math.abs(
                    z
                ) === 4 ||

                (
                    Math.abs(
                        x
                    ) <= 2 &&

                    Math.abs(
                        z
                    ) <= 2
                )
            ) {

                setLocal(
                    writer,
                    transform,
                    x,
                    baseY + 8,
                    z,
                    'cut_sandstone'
                );

            }

        }

    }

    setLocal(
        writer,
        transform,
        0,
        baseY + 4,
        -3,
        'glass'
    );

    setLocal(
        writer,
        transform,
        0,
        baseY + 3,
        -1,
        'chiseled_sandstone'
    );

    buildLandmarkPath(
        writer,
        landmark,
        [
            [0, 7],
            [1, 13],
            [0, 20]
        ],
        'cut_sandstone'
    );

}

function buildJungleShrine(
    writer,
    landmark
) {

    const transform =
        landmarkTransform(
            landmark
        );

    const baseY =
        writer.profile(
            landmark.x,
            landmark.z
        ).height;

    prepareRect(
        writer,
        transform,
        17,
        17,
        baseY,
        'mossy_cobblestone',
        10,
        1
    );

    for (
        let tier = 0;
        tier < 3;
        tier++
    ) {

        const radius =
            7 -
            tier *
                2;

        const y =
            baseY +
            tier;

        for (
            let x =
                -radius;

            x <=
                radius;

            x++
        ) {

            for (
                let z =
                    -radius;

                z <=
                    radius;

                z++
            ) {

                const world =
                    transform(
                        x,
                        z
                    );

                const mossy =
                    random2D(
                        world.x,
                        world.z,
                        63001 +
                            tier
                    ) <
                    0.42;

                setLocal(
                    writer,
                    transform,
                    x,
                    y,
                    z,

                    mossy
                        ? 'mossy_stone_bricks'
                        : 'stone_bricks'
                );

            }

        }

    }

    for (
        let level = 3;
        level <= 7;
        level++
    ) {

        for (
            let x = -3;
            x <= 3;
            x++
        ) {

            for (
                let z = -3;
                z <= 3;
                z++
            ) {

                const boundary =
                    Math.abs(
                        x
                    ) === 3 ||

                    Math.abs(
                        z
                    ) === 3;

                if (!boundary) {

                    continue;

                }

                if (
                    z === 3 &&
                    x === 0 &&
                    level <= 5
                ) {

                    continue;

                }

                const world =
                    transform(
                        x,
                        z
                    );

                const mossy =
                    random2D(
                        world.x +
                            level,
                        world.z,
                        63041
                    ) <
                    0.34;

                setLocal(
                    writer,
                    transform,
                    x,
                    baseY + level,
                    z,

                    mossy
                        ? 'mossy_stone_bricks'
                        : 'stone_bricks'
                );

            }

        }

    }

    for (
        let x = -4;
        x <= 4;
        x++
    ) {

        for (
            let z = -4;
            z <= 4;
            z++
        ) {

            if (
                Math.abs(
                    x
                ) +
                    Math.abs(
                        z
                    ) <=
                6
            ) {

                setLocal(
                    writer,
                    transform,
                    x,
                    baseY + 8,
                    z,

                    random2D(
                        x +
                            landmark.x,
                        z +
                            landmark.z,
                        63101
                    ) <
                    0.35
                        ? 'mossy_cobblestone'
                        : 'stone_bricks'
                );

            }

        }

    }

    setLocal(
        writer,
        transform,
        0,
        baseY + 3,
        -1,
        'chiseled_stone_bricks'
    );

    setLocal(
        writer,
        transform,
        -1,
        baseY + 3,
        -1,
        'barrel'
    );

}

function buildMountainLodge(
    writer,
    landmark
) {

    const palette = {

        foundation:
            'stone_bricks',

        stone:
            'cobblestone',

        stoneAccent:
            'mossy_cobblestone',

        wall:
            'spruce_planks',

        log:
            'spruce_log',

        floor:
            'spruce_planks',

        roof:
            'spruce_planks',

        roofAccent:
            'stone_bricks',

        window:
            'glass',

        flatRoof:
            false

    };

    buildGabledBuilding(
        writer,
        {

            x:
                landmark.x,

            z:
                landmark.z,

            rotation:
                landmark.rotation,

            palette,

            width:
                13,

            depth:
                11,

            wallHeight:
                4,

            role:
                'house',

            porch:
                true,

            chimney:
                true,

            stoneLower:
                true

        }
    );

    buildLandmarkPath(
        writer,
        landmark,
        [
            [0, 7],
            [-2, 13],
            [0, 19]
        ]
    );

}

function buildCherryLodge(
    writer,
    landmark
) {

    const palette = {

        foundation:
            'cobblestone',

        stone:
            'stone_bricks',

        stoneAccent:
            'mossy_cobblestone',

        wall:
            'cherry_planks',

        log:
            'cherry_log',

        floor:
            'cherry_planks',

        roof:
            'dark_oak_planks',

        roofAccent:
            'spruce_planks',

        window:
            'glass',

        flatRoof:
            false

    };

    buildGabledBuilding(
        writer,
        {

            x:
                landmark.x,

            z:
                landmark.z,

            rotation:
                landmark.rotation,

            palette,

            width:
                13,

            depth:
                11,

            wallHeight:
                7,

            storeys:
                2,

            role:
                'library',

            porch:
                true,

            chimney:
                true,

            stoneLower:
                true

        }
    );

    const transform =
        landmarkTransform(
            landmark
        );

    const side =
        transform(
            12,
            -1
        );

    buildGabledBuilding(
        writer,
        {

            x:
                side.x,

            z:
                side.z,

            rotation:
                landmark.rotation,

            palette,

            width:
                7,

            depth:
                9,

            wallHeight:
                4,

            role:
                'house',

            porch:
                false,

            chimney:
                false,

            stoneLower:
                false

        }
    );

    buildLandmarkPath(
        writer,
        landmark,
        [
            [0, 7],
            [-2, 13],
            [0, 20]
        ]
    );

}

function buildSwampSanctuary(
    writer,
    landmark
) {

    const transform =
        landmarkTransform(
            landmark
        );

    const baseY =
        writer.profile(
            landmark.x,
            landmark.z
        ).height;

    prepareRect(
        writer,
        transform,
        13,
        13,
        baseY,
        'mud_bricks',
        9,
        1
    );

    for (
        let x = -5;
        x <= 5;
        x++
    ) {

        for (
            let z = -5;
            z <= 5;
            z++
        ) {

            if (
                Math.sqrt(
                    x * x +
                    z * z
                ) >
                5.5
            ) {

                continue;

            }

            setLocal(
                writer,
                transform,
                x,
                baseY,
                z,

                random2D(
                    landmark.x +
                        x,

                    landmark.z +
                        z,

                    64001
                ) <
                0.46
                    ? 'mossy_cobblestone'
                    : 'mud_bricks'
            );

        }

    }

    for (
        const [
            x,
            z
        ]
        of [
            [-4, -4],
            [4, -4],
            [-4, 4],
            [4, 4]
        ]
    ) {

        const height =
            4 +

            Math.floor(
                random2D(

                    landmark.x +
                        x,

                    landmark.z +
                        z,

                    64031
                ) *
                3
            );

        for (
            let level = 1;
            level <= height;
            level++
        ) {

            setLocal(
                writer,
                transform,
                x,
                baseY +
                    level,
                z,

                level %
                    2 ===
                    0
                    ? 'mossy_stone_bricks'
                    : 'stone_bricks'
            );

        }

    }

    setLocal(
        writer,
        transform,
        0,
        baseY + 1,
        0,
        'chiseled_stone_bricks'
    );

    setLocal(
        writer,
        transform,
        0,
        baseY + 2,
        0,
        'moss_block'
    );

}

function buildFrontierOutpost(
    writer,
    landmark
) {

    const palette = {

        foundation:
            'cobblestone',

        stone:
            'cobblestone',

        stoneAccent:
            'bricks',

        wall:
            'acacia_planks',

        log:
            'acacia_log',

        floor:
            'acacia_planks',

        roof:
            'dark_oak_planks',

        roofAccent:
            'acacia_planks',

        window:
            'glass',

        flatRoof:
            false

    };

    buildSquareTower(
        writer,
        {

            x:
                landmark.x,

            z:
                landmark.z,

            rotation:
                landmark.rotation,

            palette,

            width:
                7,

            height:
                9

        }
    );

    const transform =
        landmarkTransform(
            landmark
        );

    const side =
        transform(
            10,
            2
        );

    buildGabledBuilding(
        writer,
        {

            x:
                side.x,

            z:
                side.z,

            rotation:
                landmark.rotation,

            palette,

            width:
                7,

            depth:
                9,

            wallHeight:
                4,

            role:
                'workshop',

            porch:
                true,

            stoneLower:
                true

        }
    );

    const cottage =
        transform(
            -10,
            4
        );

    buildGabledBuilding(
        writer,
        {

            x:
                cottage.x,

            z:
                cottage.z,

            rotation:
                landmark.rotation,

            palette,

            width:
                7,

            depth:
                7,

            wallHeight:
                4,

            role:
                'house',

            porch:
                true,

            chimney:
                true,

            stoneLower:
                true

        }
    );

    const farmCenter =
        transform(
            0,
            13
        );

    const baseY =
        writer.profile(
            farmCenter.x,
            farmCenter.z
        ).height;

    const farmTransform =
        createTransform(
            farmCenter.x,
            farmCenter.z,
            landmark.rotation
        );

    prepareRect(
        writer,
        farmTransform,
        9,
        9,
        baseY,
        'cobblestone',
        4,
        0
    );

    for (let x = -4; x <= 4; x++) {
        for (let z = -4; z <= 4; z++) {
            const border = Math.abs(x) === 4 || Math.abs(z) === 4;
            if (border) {
                setLocal(writer, farmTransform, x, baseY, z, 'acacia_log');
                continue;
            }
            setLocal(writer, farmTransform, x, baseY, z, x === 0 ? 'water' : 'farmland_moist');
            if (x !== 0 && random2D(farmCenter.x + x, farmCenter.z + z, 77231) > 0.10) {
                setLocal(writer, farmTransform, x, baseY + 1, z, random2D(farmCenter.x + x, farmCenter.z + z, 77233) < 0.5 ? 'wheat_stage7' : 'carrots_stage3');
            }
        }
    }

    buildLandmarkPath(
        writer,
        landmark,
        [
            [0, 0],
            [0, 8],
            [0, 16]
        ]
    );

}

function buildWindmill(
    writer,
    landmark
) {

    const palette = {

        foundation:
            'cobblestone',

        stone:
            'stone_bricks',

        stoneAccent:
            'cobblestone',

        wall:
            'oak_planks',

        log:
            'oak_log',

        floor:
            'oak_planks',

        roof:
            'dark_oak_planks',

        roofAccent:
            'spruce_planks',

        window:
            'glass'

    };

    buildSquareTower(
        writer,
        {

            x:
                landmark.x,

            z:
                landmark.z,

            rotation:
                landmark.rotation,

            palette,

            width:
                7,

            height:
                11

        }
    );

    const transform =
        landmarkTransform(
            landmark
        );

    const baseY =
        writer.profile(
            landmark.x,
            landmark.z
        ).height;

    setLocal(
        writer,
        transform,
        0,
        baseY + 8,
        4,
        'oak_log'
    );

    for (
        let offset = 1;
        offset <= 5;
        offset++
    ) {

        setLocal(
            writer,
            transform,
            offset,
            baseY + 8,
            5,
            'white_wool'
        );

        setLocal(
            writer,
            transform,
            -offset,
            baseY + 8,
            5,
            'white_wool'
        );

        setLocal(
            writer,
            transform,
            0,
            baseY + 8 + offset,
            5,
            'white_wool'
        );

        setLocal(
            writer,
            transform,
            0,
            baseY + 8 - offset,
            5,
            'white_wool'
        );

        if (
            offset >= 3
        ) {

            setLocal(
                writer,
                transform,
                offset,
                baseY + 9,
                5,
                'oak_planks'
            );

            setLocal(
                writer,
                transform,
                -offset,
                baseY + 7,
                5,
                'oak_planks'
            );

        }

    }

    setLocal(
        writer,
        transform,
        0,
        baseY + 8,
        5,
        'oak_log'
    );

    const cottage =
        transform(
            -11,
            4
        );

    buildGabledBuilding(
        writer,
        {
            x:
                cottage.x,
            z:
                cottage.z,
            rotation:
                landmark.rotation,
            palette,
            width:
                7,
            depth:
                9,
            wallHeight:
                4,
            role:
                'house',
            porch:
                true,
            chimney:
                true,
            stoneLower:
                true
        }
    );

    const shed =
        transform(
            10,
            -5
        );

    buildGabledBuilding(
        writer,
        {
            x:
                shed.x,
            z:
                shed.z,
            rotation:
                landmark.rotation,
            palette,
            width:
                7,
            depth:
                7,
            wallHeight:
                4,
            role:
                'workshop',
            porch:
                true,
            stoneLower:
                true
        }
    );

    const farmCenter =
        transform(
            11,
            11
        );

    const farmY =
        writer.profile(
            farmCenter.x,
            farmCenter.z
        ).height;

    const farmTransform =
        createTransform(
            farmCenter.x,
            farmCenter.z,
            landmark.rotation
        );

    prepareRect(
        writer,
        farmTransform,
        9,
        11,
        farmY,
        'cobblestone',
        4,
        0
    );

    for (let x = -4; x <= 4; x++) {
        for (let z = -5; z <= 5; z++) {
            const border = Math.abs(x) === 4 || Math.abs(z) === 5;
            if (border) {
                setLocal(writer, farmTransform, x, farmY, z, 'oak_log');
                continue;
            }
            setLocal(writer, farmTransform, x, farmY, z, x === 0 ? 'water' : 'farmland_moist');
            if (x !== 0 && random2D(farmCenter.x + x, farmCenter.z + z, 78191) > 0.08) {
                setLocal(writer, farmTransform, x, farmY + 1, z, random2D(farmCenter.x + x, farmCenter.z + z, 78199) < 0.55 ? 'wheat_stage7' : 'beetroots_stage3');
            }
        }
    }

    buildHayPile(
        writer,
        { x: farmCenter.x, z: farmCenter.z, rotation: landmark.rotation },
        -7,
        -3
    );

    buildLandmarkPath(
        writer,
        landmark,
        [
            [0, 4],
            [-4, 8],
            [-10, 8],
            [-10, 12]
        ]
    );

    buildLandmarkPath(
        writer,
        landmark,
        [
            [0, 4],
            [4, 8],
            [10, 8],
            [10, 14]
        ]
    );

}

function buildAncientKeep(
    writer,
    landmark
) {

    const palette = {

        foundation:
            'stone_bricks',

        stone:
            'stone_bricks',

        stoneAccent:
            'mossy_stone_bricks',

        wall:
            'stone_bricks',

        log:
            'spruce_log',

        floor:
            'spruce_planks',

        roof:
            'spruce_planks',

        roofAccent:
            'cobblestone',

        window:
            'glass',

        flatRoof:
            false

    };

    const transform =
        landmarkTransform(
            landmark
        );

    const baseY =
        writer.profile(
            landmark.x,
            landmark.z
        ).height;

    const half =
        13;

    prepareRect(
        writer,
        transform,
        29,
        29,
        baseY,
        'stone_bricks',
        14,
        1
    );

    for (
        let x =
            -half +
                1;

        x <=
            half -
                1;

        x++
    ) {

        for (
            let z =
                -half +
                    1;

            z <=
                half -
                    1;

            z++
        ) {

            const mossy =
                (
                    Math.abs(
                        x
                    ) +
                    Math.abs(
                        z
                    )
                ) %
                    5 ===
                0;

            setLocal(
                writer,
                transform,
                x,
                baseY,
                z,

                mossy
                    ? 'mossy_cobblestone'
                    : 'cobblestone'
            );

        }

    }

    for (
        let level = 1;
        level <= 5;
        level++
    ) {

        for (
            let x =
                -half;

            x <=
                half;

            x++
        ) {

            for (
                const z
                of [
                    -half,
                    half
                ]
            ) {

                const gate =
                    z ===
                        half &&

                    Math.abs(
                        x
                    ) <=
                        1 &&

                    level <=
                        3;

                if (gate) {

                    continue;

                }

                setLocal(
                    writer,
                    transform,
                    x,
                    baseY + level,
                    z,

                    random2D(

                        landmark.x +
                            x +
                            level,

                        landmark.z +
                            z,

                        70001
                    ) <
                    0.16
                        ? 'mossy_stone_bricks'
                        : 'stone_bricks'
                );

            }

        }

        for (
            let z =
                -half +
                    1;

            z <=
                half -
                    1;

            z++
        ) {

            for (
                const x
                of [
                    -half,
                    half
                ]
            ) {

                setLocal(
                    writer,
                    transform,
                    x,
                    baseY + level,
                    z,

                    random2D(

                        landmark.x +
                            x,

                        landmark.z +
                            z +
                            level,

                        70017
                    ) <
                    0.16
                        ? 'mossy_stone_bricks'
                        : 'stone_bricks'
                );

            }

        }

    }

    for (
        let x =
            -half;

        x <=
            half;

        x += 2
    ) {

        setLocal(
            writer,
            transform,
            x,
            baseY + 6,
            -half,
            'stone_bricks'
        );

        setLocal(
            writer,
            transform,
            x,
            baseY + 6,
            half,
            'stone_bricks'
        );

    }

    for (
        let z =
            -half +
                2;

        z <=
            half -
                2;

        z += 2
    ) {

        setLocal(
            writer,
            transform,
            -half,
            baseY + 6,
            z,
            'stone_bricks'
        );

        setLocal(
            writer,
            transform,
            half,
            baseY + 6,
            z,
            'stone_bricks'
        );

    }

    for (
        let x = -2;
        x <= 2;
        x++
    ) {

        setLocal(
            writer,
            transform,
            x,
            baseY + 4,
            half,
            'stone_bricks'
        );

    }

    const towers = [

        [-11, -11],
        [11, -11],

        [-11, 11],
        [11, 11]

    ];

    for (
        const [
            lx,
            lz
        ]
        of towers
    ) {

        const world =
            transform(
                lx,
                lz
            );

        buildSquareTower(
            writer,
            {

                x:
                    world.x,

                z:
                    world.z,

                rotation:
                    landmark.rotation,

                palette,

                width:
                    7,

                height:
                    9

            }
        );

    }

    const hall =
        transform(
            0,
            -4
        );

    buildGabledBuilding(
        writer,
        {

            x:
                hall.x,

            z:
                hall.z,

            rotation:
                landmark.rotation,

            palette: {

                ...palette,

                wall:
                    'spruce_planks',

                foundation:
                    'stone_bricks'

            },

            width:
                11,

            depth:
                13,

            wallHeight:
                7,

            storeys:
                2,

            role:
                'library',

            porch:
                true,

            chimney:
                true,

            stoneLower:
                true

        }
    );

    setLocal(
        writer,
        transform,
        0,
        baseY + 1,
        5,
        'chiseled_stone_bricks'
    );

    setLocal(
        writer,
        transform,
        0,
        baseY + 2,
        5,
        'lantern'
    );

    buildLandmarkPath(
        writer,
        landmark,
        [
            [0, 13],
            [0, 18],
            [2, 24]
        ],
        'cobblestone'
    );

}

function buildLandmark(
    writer,
    landmark
) {

    switch (
        landmark.type
    ) {

        case 'forest_watchtower':

            buildForestWatchtower(
                writer,
                landmark
            );

            break;

        case 'abandoned_farmstead':

            buildAbandonedFarmstead(
                writer,
                landmark
            );

            break;

        case 'desert_ruin':

            buildDesertRuin(
                writer,
                landmark
            );

            break;

        case 'jungle_shrine':

            buildJungleShrine(
                writer,
                landmark
            );

            break;

        case 'mountain_lodge':

            buildMountainLodge(
                writer,
                landmark
            );

            break;

        case 'cherry_lodge':

            buildCherryLodge(
                writer,
                landmark
            );

            break;

        case 'swamp_sanctuary':

            buildSwampSanctuary(
                writer,
                landmark
            );

            break;

        case 'frontier_outpost':

            buildFrontierOutpost(
                writer,
                landmark
            );

            break;

        case 'windmill':

            buildWindmill(
                writer,
                landmark
            );

            break;

        case 'ancient_keep':

            buildAncientKeep(
                writer,
                landmark
            );

            break;

    }

}

function createStructureBlueprintWriter() {
    const operations = [];
    const protectedBlocks = new Set();
    const profileCache = new Map();
    const key = (x, y, z) => `${x},${y},${z}`;

    return {
        operations,
        writer: {
            set(x, y, z, blockType) {
                operations.push({ op: 'set', x, y, z, blockType });
                protectedBlocks.add(key(x, y, z));
            },
            clear(x, y, z) {
                if (protectedBlocks.has(key(x, y, z))) return;
                operations.push({ op: 'clear', x, y, z });
            },
            profile(x, z) {
                const profileKey = `${x},${z}`;
                if (!profileCache.has(profileKey)) {
                    profileCache.set(profileKey, getTerrainProfile(x, z));
                }
                return profileCache.get(profileKey);
            },
            inside() {
                return true;
            }
        }
    };
}

function trimBlueprintCache(cache, limit) {
    while (cache.size > limit) {
        cache.delete(cache.keys().next().value);
    }
}

function getVillageBlueprint(village) {
    const key = `${village.x},${village.y},${village.z},${village.type},${village.variant},${village.rotation || 0}`;
    if (villageBlueprintCache.has(key)) return villageBlueprintCache.get(key);

    const blueprint = createStructureBlueprintWriter();
    buildVillage(blueprint.writer, village);
    villageBlueprintCache.set(key, blueprint.operations);
    trimBlueprintCache(villageBlueprintCache, VILLAGE_BLUEPRINT_CACHE_LIMIT);
    return blueprint.operations;
}

function getLandmarkBlueprint(landmark) {
    const key = `${landmark.x},${landmark.y},${landmark.z},${landmark.type},${landmark.variant || 0},${landmark.rotation || 0}`;
    if (landmarkBlueprintCache.has(key)) return landmarkBlueprintCache.get(key);

    const blueprint = createStructureBlueprintWriter();
    buildLandmark(blueprint.writer, landmark);
    landmarkBlueprintCache.set(key, blueprint.operations);
    trimBlueprintCache(landmarkBlueprintCache, LANDMARK_BLUEPRINT_CACHE_LIMIT);
    return blueprint.operations;
}

function applyStructureBlueprint(writer, operations) {
    for (const operation of operations) {
        if (operation.op === 'set') {
            writer.set(operation.x, operation.y, operation.z, operation.blockType);
        }
        else {
            writer.clear(operation.x, operation.y, operation.z);
        }
    }
}

export function generateStructuresForChunk({
    chunkX,
    chunkZ,
    chunkSize,
    setBlock,
    clearBlock
}) {

    const minX =
        chunkX *
        chunkSize;

    const minZ =
        chunkZ *
        chunkSize;

    const maxX =
        minX +
        chunkSize -
        1;

    const maxZ =
        minZ +
        chunkSize -
        1;

    const writer =
        createWriter({

            minX,

            maxX,

            minZ,

            maxZ,

            setBlock,

            clearBlock

        });

    const villages =
        getVillageCandidatesInBounds(
            minX,
            maxX,
            minZ,
            maxZ
        );

    for (
        const village
        of villages
    ) {

        applyStructureBlueprint(
            writer,
            getVillageBlueprint(village)
        );

        if (
            village.x >= minX &&
            village.x <= maxX &&

            village.z >= minZ &&
            village.z <= maxZ
        ) {

            console.info(

                `[Village 3.0] type=${village.type} center=${village.x},${village.y},${village.z} variant=${village.variant}`

            );

        }

    }

    const landmarks =
        getLandmarkCandidatesInBounds(
            minX,
            maxX,
            minZ,
            maxZ
        );

    for (
        const landmark
        of landmarks
    ) {

        applyStructureBlueprint(
            writer,
            getLandmarkBlueprint(landmark)
        );

        if (
            landmark.x >= minX &&
            landmark.x <= maxX &&

            landmark.z >= minZ &&
            landmark.z <= maxZ
        ) {

            console.info(

                `[Structure 3.0] ${landmark.type} center=${landmark.x},${landmark.y},${landmark.z}`

            );

        }

    }

    return (
        villages.length +
        landmarks.length
    );

}
