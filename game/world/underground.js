import {
    SEA_LEVEL,
    WORLD_MIN_Y,
    WORLD_MAX_Y
} from './biomes.js';

import {
    fbm2D,
    fbm3D,
    signedNoise2D,
    signedNoise3D,
    random3D
} from './world_seed.js';

const columnCache =
    new Map();

const COLUMN_CACHE_LIMIT =
    12000;

function clamp01(value) {

    return Math.max(
        0,
        Math.min(
            1,
            value
        )
    );

}

function getDepth(
    profile,
    y
) {

    return (
        profile.height -
        y
    );

}

function inRange(
    value,
    min,
    max
) {

    return (
        value >= min &&
        value <= max
    );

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

function createColumnData(
    x,
    z,
    profile
) {

    const ravineRegion =
        fbm2D(
            x * 0.0017 + 317,
            z * 0.0017 - 191,
            {
                octaves: 3,
                gain: 0.54,
                salt: 8001
            }
        );

    const ravineLine =
        Math.abs(
            signedNoise2D(
                x * 0.0082 + 83,
                z * 0.0082 - 151,
                {
                    octaves: 3,
                    gain: 0.53,
                    salt: 8011
                }
            )
        );

    const widthNoise =
        fbm2D(
            x * 0.013 + 41,
            z * 0.013 - 73,
            {
                octaves: 2,
                gain: 0.5,
                salt: 8021
            }
        );

    const ravineWidth =
        0.026 +
        widthNoise *
        0.032;

    const ravineOpenNoise =
        fbm2D(
            x * 0.0047 - 227,
            z * 0.0047 + 149,
            {
                octaves: 3,
                gain: 0.52,
                salt: 8039
            }
        );

    const ravineDepthNoise =
        fbm2D(
            x * 0.0061 + 503,
            z * 0.0061 - 281,
            {
                octaves: 3,
                gain: 0.52,
                salt: 8053
            }
        );

    const ravineActive =
        ravineRegion >
            0.56 &&
        ravineLine <
            ravineWidth;

    const ravineOpen =
        ravineOpenNoise >
        0.64;

    const ravineBottom =
        Math.max(

            WORLD_MIN_Y + 3,

            Math.round(
                profile.height -
                (
                    31 +
                    ravineDepthNoise *
                    35
                )
            )

        );

    const ravineTop =
        ravineOpen
            ? profile.height + 1
            : Math.round(
                profile.height -
                (
                    6 +
                    ravineOpenNoise *
                    10
                )
            );

    const entranceRegion =
        fbm2D(
            x * 0.018 + 417,
            z * 0.018 - 293,
            {
                octaves: 3,
                gain: 0.51,
                salt: 8101
            }
        );

    const entranceLine =
        Math.abs(
            signedNoise2D(
                x * 0.011 - 91,
                z * 0.011 + 331,
                {
                    octaves: 3,
                    gain: 0.54,
                    salt: 8111
                }
            )
        );

    const caveEntrance =
        entranceRegion >
            0.67 &&
        entranceLine <
            0.095;

    return {

        ravineActive,

        ravineLine,

        ravineWidth,

        ravineBottom,

        ravineTop,

        caveEntrance,

        airCache:
            new Uint8Array(
                WORLD_MAX_Y -
                WORLD_MIN_Y +
                1
            )

    };

}

function getColumnData(
    x,
    z,
    profile
) {

    const key =
        `${x},${z}`;

    if (
        columnCache.has(key)
    ) {

        return columnCache.get(
            key
        );

    }

    const data =
        createColumnData(
            x,
            z,
            profile
        );

    columnCache.set(
        key,
        data
    );

    if (
        columnCache.size >
        COLUMN_CACHE_LIMIT
    ) {

        const firstKey =
            columnCache
                .keys()
                .next()
                .value;

        columnCache.delete(
            firstKey
        );

    }

    return data;

}

function isRavineAir(
    x,
    y,
    z,
    profile,
    column
) {

    if (
        !column.ravineActive
    ) {

        return false;

    }

    if (
        y <
            column.ravineBottom ||
        y >
            column.ravineTop
    ) {

        return false;

    }

    const totalHeight =
        Math.max(
            1,
            column.ravineTop -
                column.ravineBottom
        );

    const normalizedY =
        clamp01(
            (
                y -
                column.ravineBottom
            ) /
            totalHeight
        );

    const verticalShape =
        Math.sin(
            normalizedY *
            Math.PI
        );

    const allowedWidth =
        column.ravineWidth *
        (
            0.65 +
            verticalShape *
            0.65
        );

    return (
        column.ravineLine <
        allowedWidth
    );

}

function isCheeseCave(
    x,
    y,
    z,
    depth
) {

    if (
        depth <
        7
    ) {

        return false;

    }

    const noise =
        fbm3D(
            x * 0.031,
            y * 0.041,
            z * 0.031,
            {
                octaves: 3,
                gain: 0.53,
                salt: 8201
            }
        );

    const deepBoost =
        clamp01(
            (
                38 -
                y
            ) /
            70
        );

    const threshold =
        0.735 -
        deepBoost *
        0.055;

    return (
        noise >
        threshold
    );

}

function isLargeCave(
    x,
    y,
    z,
    depth
) {

    if (
        depth <
            18 ||
        y >
            48
    ) {

        return false;

    }

    const large =
        fbm3D(
            x * 0.017,
            y * 0.022,
            z * 0.017,
            {
                octaves: 3,
                gain: 0.56,
                salt: 8219
            }
        );

    return (
        large >
        0.775
    );

}

function isSpaghettiCave(
    x,
    y,
    z,
    depth
) {

    if (
        depth <
        5
    ) {

        return false;

    }

    const a =
        Math.abs(
            signedNoise3D(
                x * 0.027,
                y * 0.032,
                z * 0.027,
                {
                    octaves: 3,
                    gain: 0.54,
                    salt: 8243
                }
            )
        );

    const b =
        Math.abs(
            signedNoise3D(
                x * 0.024 + 37,
                y * 0.036 - 19,
                z * 0.024 + 61,
                {
                    octaves: 3,
                    gain: 0.54,
                    salt: 8263
                }
            )
        );

    return (
        a <
            0.115 &&
        b <
            0.145
    );

}

function isEntranceTunnel(
    x,
    y,
    z,
    profile,
    column
) {

    if (
        !column.caveEntrance
    ) {

        return false;

    }

    const depth =
        getDepth(
            profile,
            y
        );

    if (
        depth <
            -1 ||
        depth >
            15
    ) {

        return false;

    }

    const tunnel =
        Math.abs(
            signedNoise3D(
                x * 0.045,
                y * 0.050,
                z * 0.045,
                {
                    octaves: 2,
                    gain: 0.56,
                    salt: 8291
                }
            )
        );

    const opening =
        0.22 +
        clamp01(
            depth /
            15
        ) *
        0.05;

    return (
        tunnel <
        opening
    );

}

export function isUndergroundAir(
    x,
    y,
    z,
    profile
) {

    if (
        !profile ||
        y >
            profile.height
    ) {

        return false;

    }

    if (
        y <=
        WORLD_MIN_Y +
            2
    ) {

        return false;

    }

    const depth =
        getDepth(
            profile,
            y
        );

    const column =
        getColumnData(
            x,
            z,
            profile
        );

    const cacheIndex =
        y -
        WORLD_MIN_Y;

    const canCache =
        Number.isInteger(
            cacheIndex
        ) &&
        cacheIndex >= 0 &&
        cacheIndex <
            column.airCache.length;

    if (canCache) {

        const cached =
            column.airCache[
                cacheIndex
            ];

        if (cached !== 0) {

            return cached === 2;

        }

    }

    let result = false;

    if (
        isRavineAir(
            x,
            y,
            z,
            profile,
            column
        )
    ) {

        result = true;

    }
    else if (
        isEntranceTunnel(
            x,
            y,
            z,
            profile,
            column
        )
    ) {

        result = true;

    }
    else if (
        profile.isOcean &&
        depth <
            9
    ) {

        result = false;

    }
    else if (
        depth <
        5
    ) {

        result = false;

    }
    else if (
        isSpaghettiCave(
            x,
            y,
            z,
            depth
        )
    ) {

        result = true;

    }
    else if (
        isCheeseCave(
            x,
            y,
            z,
            depth
        )
    ) {

        result = true;

    }
    else if (
        isLargeCave(
            x,
            y,
            z,
            depth
        )
    ) {

        result = true;

    }

    if (canCache) {

        column.airCache[
            cacheIndex
        ] =
            result
                ? 2
                : 1;

    }

    return result;

}

export function getCaveBiomeAt(
    x,
    y,
    z,
    profile
) {

    if (!profile) {

        return 'normal';

    }

    const depth =
        getDepth(
            profile,
            y
        );

    if (
        depth <
        9
    ) {

        return 'normal';

    }

    const humidity =
        profile.climate
            ?.humidity ??
        0.5;

    const lushNoise =
        fbm3D(
            x * 0.008,
            y * 0.010,
            z * 0.008,
            {
                octaves: 3,
                gain: 0.56,
                salt: 12001
            }
        );

    const lushScore =
        lushNoise +
        humidity *
            0.13;

    if (
        y >
            WORLD_MIN_Y +
                6 &&

        y <
            SEA_LEVEL +
                15 &&

        lushScore >
            0.725
    ) {

        return 'lush';

    }

    const dripstoneNoise =
        fbm3D(
            x * 0.0085 + 91,
            y * 0.011 - 43,
            z * 0.0085 - 117,
            {
                octaves: 3,
                gain: 0.56,
                salt: 12101
            }
        );

    if (
        depth >
            13 &&

        y <
            SEA_LEVEL +
                20 &&

        dripstoneNoise >
            0.705
    ) {

        return 'dripstone';

    }

    return 'normal';

}

function isDeepStone(
    x,
    y,
    z
) {

    if (
        y <=
        0
    ) {

        return true;

    }

    if (
        y >=
        16
    ) {

        return false;

    }

    const transition =
        (
            16 -
            y
        ) /
        16;

    return (
        random3D(
            x,
            y,
            z,
            9001
        ) <
        transition
    );

}

function getGeologyType(
    x,
    y,
    z
) {

    const deep =
        isDeepStone(
            x,
            y,
            z
        );

    if (
        y <
        24
    ) {

        const tuff =
            fbm3D(
                x * 0.070,
                y * 0.075,
                z * 0.070,
                {
                    octaves: 2,
                    gain: 0.55,
                    salt: 9101
                }
            );

        if (
            tuff >
            0.735
        ) {

            return 'tuff';

        }

    }

    if (
        y >
            -10 &&
        y <
            82
    ) {

        const granite =
            fbm3D(
                x * 0.060,
                y * 0.065,
                z * 0.060,
                {
                    octaves: 2,
                    gain: 0.54,
                    salt: 9127
                }
            );

        if (
            granite >
            0.755
        ) {

            return 'granite';

        }

    }

    if (
        y >
            -8 &&
        y <
            90
    ) {

        const diorite =
            fbm3D(
                x * 0.057 + 31,
                y * 0.062,
                z * 0.057 - 29,
                {
                    octaves: 2,
                    gain: 0.54,
                    salt: 9151
                }
            );

        if (
            diorite >
            0.765
        ) {

            return 'diorite';

        }

    }

    if (
        y >
            -4 &&
        y <
            96
    ) {

        const andesite =
            fbm3D(
                x * 0.055 - 47,
                y * 0.060,
                z * 0.055 + 53,
                {
                    octaves: 2,
                    gain: 0.54,
                    salt: 9173
                }
            );

        if (
            andesite >
            0.765
        ) {

            return 'andesite';

        }

    }

    return deep
        ? 'deepslate'
        : 'stone';

}

function oreVein(
    x,
    y,
    z,
    {
        salt,

        cellSize = 4,

        regionChance = 0.05,

        scale = 0.16,

        threshold = 0.52,

        density = 0.48
    }
) {

    const cellX =
        Math.floor(
            x /
            cellSize
        );

    const cellY =
        Math.floor(
            y /
            cellSize
        );

    const cellZ =
        Math.floor(
            z /
            cellSize
        );

    const regionRoll =
        random3D(
            cellX,
            cellY,
            cellZ,
            salt
        );

    if (
        regionRoll >
        regionChance
    ) {

        return false;

    }

    const shape =
        fbm3D(
            x * scale,
            y * scale,
            z * scale,
            {
                octaves: 2,
                gain: 0.57,
                salt:
                    salt +
                    137
            }
        );

    if (
        shape <
        threshold
    ) {

        return false;

    }

    return (
        random3D(
            x,
            y,
            z,
            salt +
                991
        ) <
        density
    );

}

function getOreVariant(
    normalOre,
    deepOre,
    x,
    y,
    z
) {

    return (
        isDeepStone(
            x,
            y,
            z
        )
    )
        ? deepOre
        : normalOre;

}

function getOreType(
    x,
    y,
    z,
    profile
) {

    if (
        inRange(
            y,
            WORLD_MIN_Y + 3,
            -5
        ) &&

        oreVein(
            x,
            y,
            z,
            {
                salt: 10001,
                cellSize: 3,
                regionChance: 0.004,
                scale: 0.21,
                threshold: 0.55,
                density: 0.42
            }
        )
    ) {

        return getOreVariant(
            'diamond_ore',
            'deepslate_diamond_ore',
            x,
            y,
            z
        );

    }

    if (
        isMountainBiome(
            profile.biome
                ?.id
        ) &&

        inRange(
            y,
            18,
            120
        ) &&

        oreVein(
            x,
            y,
            z,
            {
                salt: 10037,
                cellSize: 3,
                regionChance: 0.003,
                scale: 0.22,
                threshold: 0.56,
                density: 0.34
            }
        )
    ) {

        return getOreVariant(
            'emerald_ore',
            'deepslate_emerald_ore',
            x,
            y,
            z
        );

    }

    if (
        inRange(
            y,
            WORLD_MIN_Y + 3,
            5
        ) &&

        oreVein(
            x,
            y,
            z,
            {
                salt: 10069,
                cellSize: 4,
                regionChance: 0.020,
                scale: 0.17,
                threshold: 0.53,
                density: 0.48
            }
        )
    ) {

        return getOreVariant(
            'redstone_ore',
            'deepslate_redstone_ore',
            x,
            y,
            z
        );

    }

    if (
        inRange(
            y,
            WORLD_MIN_Y + 3,
            34
        ) &&

        oreVein(
            x,
            y,
            z,
            {
                salt: 10103,
                cellSize: 4,
                regionChance: 0.018,
                scale: 0.18,
                threshold: 0.54,
                density: 0.43
            }
        )
    ) {

        return getOreVariant(
            'gold_ore',
            'deepslate_gold_ore',
            x,
            y,
            z
        );

    }

    if (
        inRange(
            y,
            -20,
            42
        ) &&

        oreVein(
            x,
            y,
            z,
            {
                salt: 10133,
                cellSize: 4,
                regionChance: 0.032,
                scale: 0.18,
                threshold: 0.53,
                density: 0.44
            }
        )
    ) {

        return getOreVariant(
            'lapis_ore',
            'deepslate_lapis_ore',
            x,
            y,
            z
        );

    }

    if (
        inRange(
            y,
            -24,
            112
        ) &&

        oreVein(
            x,
            y,
            z,
            {
                salt: 10169,
                cellSize: 4,
                regionChance: 0.070,
                scale: 0.17,
                threshold: 0.51,
                density: 0.50
            }
        )
    ) {

        return getOreVariant(
            'iron_ore',
            'deepslate_iron_ore',
            x,
            y,
            z
        );

    }

    if (
        inRange(
            y,
            -8,
            88
        ) &&

        oreVein(
            x,
            y,
            z,
            {
                salt: 10211,
                cellSize: 5,
                regionChance: 0.095,
                scale: 0.15,
                threshold: 0.50,
                density: 0.52
            }
        )
    ) {

        return getOreVariant(
            'copper_ore',
            'deepslate_copper_ore',
            x,
            y,
            z
        );

    }

    if (
        inRange(
            y,
            0,
            138
        ) &&

        oreVein(
            x,
            y,
            z,
            {
                salt: 10247,
                cellSize: 5,
                regionChance: 0.115,
                scale: 0.15,
                threshold: 0.49,
                density: 0.54
            }
        )
    ) {

        return getOreVariant(
            'coal_ore',
            'deepslate_coal_ore',
            x,
            y,
            z
        );

    }

    return null;

}

export function getUndergroundRockType(
    x,
    y,
    z,
    profile
) {

    const ore =
        getOreType(
            x,
            y,
            z,
            profile
        );

    if (ore) {

        return ore;

    }

    return getGeologyType(
        x,
        y,
        z
    );

}

export function getCaveSurfaceBlockType(
    baseBlockType,
    x,
    y,
    z,
    profile,
    surfaceKind =
        'wall'
) {

    if (
        !baseBlockType
    ) {

        return null;

    }

    if (
        baseBlockType
            .includes(
                '_ore'
            ) ||

        baseBlockType ===
            'bedrock'
    ) {

        return baseBlockType;

    }

    const depth =
        getDepth(
            profile,
            y
        );

    if (
        depth <
        7
    ) {

        return baseBlockType;

    }

    const caveBiome =
        getCaveBiomeAt(
            x,
            y,
            z,
            profile
        );

    const salt =
        surfaceKind ===
            'floor'
            ? 13001
            : surfaceKind ===
                'ceiling'
                ? 13017
                : 13031;

    const roll =
        random3D(
            x,
            y,
            z,
            salt
        );

    if (
        caveBiome ===
        'lush'
    ) {

        if (
            surfaceKind ===
                'floor' &&
            roll <
                0.72
        ) {

            return 'moss_block';

        }

        if (
            surfaceKind ===
                'wall' &&
            roll <
                0.11
        ) {

            return 'moss_block';

        }

        if (
            surfaceKind ===
                'ceiling' &&
            roll <
                0.075
        ) {

            return 'moss_block';

        }

    }

    if (
        caveBiome ===
        'dripstone'
    ) {

        if (
            (
                surfaceKind ===
                    'floor' ||
                surfaceKind ===
                    'ceiling'
            ) &&
            roll <
                0.52
        ) {

            return 'dripstone_block';

        }

        if (
            surfaceKind ===
                'wall' &&
            roll <
                0.14
        ) {

            return 'dripstone_block';

        }

        if (
            roll >
                0.72 &&
            roll <
                0.83
        ) {

            return 'tuff';

        }

    }

    return baseBlockType;

}

export function getCaveFluidType(
    x,
    y,
    z,
    profile
) {

    if (
        !isUndergroundAir(
            x,
            y,
            z,
            profile
        )
    ) {

        return null;

    }

    if (
        y <=
        WORLD_MIN_Y +
            11
    ) {

        const lavaRegion =
            fbm2D(
                x * 0.009 + 79,
                z * 0.009 - 211,
                {
                    octaves: 3,
                    gain: 0.54,
                    salt: 14001
                }
            );

        const lavaLevelNoise =
            fbm2D(
                x * 0.017 - 41,
                z * 0.017 + 97,
                {
                    octaves: 2,
                    gain: 0.5,
                    salt: 14017
                }
            );

        const lavaLevel =
            WORLD_MIN_Y +
            4 +
            Math.floor(
                lavaLevelNoise *
                4
            );

        if (
            lavaRegion >
                0.70 &&
            y <=
                lavaLevel
        ) {

            return 'lava_still';

        }

    }

    return null;

}

export function getCaveFloorDecoration(
    x,
    y,
    z,
    profile
) {

    const caveBiome =
        getCaveBiomeAt(
            x,
            y,
            z,
            profile
        );

    const roll =
        random3D(
            x,
            y,
            z,
            15001
        );

    if (
        caveBiome ===
        'lush'
    ) {

        if (
            roll <
            0.025
        ) {

            return 'azalea_plant';

        }

        if (
            roll <
            0.060
        ) {

            return 'brown_mushroom';

        }

        if (
            roll <
            0.078
        ) {

            return 'red_mushroom';

        }

        return null;

    }

    if (
        caveBiome ===
            'normal' &&
        roll <
            0.006
    ) {

        return (
            random3D(
                x,
                y,
                z,
                15017
            ) <
            0.72
        )
            ? 'brown_mushroom'
            : 'red_mushroom';

    }

    return null;

}

export function getCaveVineLength(
    x,
    y,
    z,
    profile
) {

    if (
        getCaveBiomeAt(
            x,
            y,
            z,
            profile
        ) !==
        'lush'
    ) {

        return 0;

    }

    const roll =
        random3D(
            x,
            y,
            z,
            15101
        );

    if (
        roll >
        0.12
    ) {

        return 0;

    }

    return (
        1 +
        Math.floor(
            random3D(
                x,
                y,
                z,
                15117
            ) *
            3
        )
    );

}

export function isCaveVineLit(
    x,
    y,
    z
) {

    return (
        random3D(
            x,
            y,
            z,
            15131
        ) <
        0.34
    );

}

export function getCaveFloorSpikeLength(
    x,
    y,
    z,
    profile
) {

    if (
        getCaveBiomeAt(
            x,
            y,
            z,
            profile
        ) !==
        'dripstone'
    ) {

        return 0;

    }

    if (
        random3D(
            x,
            y,
            z,
            15201
        ) >
        0.105
    ) {

        return 0;

    }

    return (
        1 +
        Math.floor(
            random3D(
                x,
                y,
                z,
                15217
            ) *
            3
        )
    );

}

export function getCaveCeilingSpikeLength(
    x,
    y,
    z,
    profile
) {

    if (
        getCaveBiomeAt(
            x,
            y,
            z,
            profile
        ) !==
        'dripstone'
    ) {

        return 0;

    }

    if (
        random3D(
            x,
            y,
            z,
            15231
        ) >
        0.12
    ) {

        return 0;

    }

    return (
        1 +
        Math.floor(
            random3D(
                x,
                y,
                z,
                15247
            ) *
            3
        )
    );

}

export function getUndergroundDebugInfo(
    x,
    y,
    z,
    profile
) {

    return {

        air:
            isUndergroundAir(
                x,
                y,
                z,
                profile
            ),

        biome:
            getCaveBiomeAt(
                x,
                y,
                z,
                profile
            ),

        depth:
            getDepth(
                profile,
                y
            ),

        geology:
            getGeologyType(
                x,
                y,
                z
            ),

        ore:
            getOreType(
                x,
                y,
                z,
                profile
            ),

        fluid:
            getCaveFluidType(
                x,
                y,
                z,
                profile
            ),

        belowSea:
            y <
            SEA_LEVEL

    };

}
