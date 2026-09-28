import * as THREE from 'three';

import {
    fbm2D,
    ridgeNoise2D,
    signedNoise2D
} from './world_seed.js';

export const SEA_LEVEL =
    50;

export const WORLD_MIN_Y =
    -32;

export const WORLD_MAX_Y =
    160;

function clamp01(
    value
) {

    return THREE.MathUtils.clamp(
        value,
        0,
        1
    );

}

function createBiome({
    id,

    surface =
        'grass_block',

    subsurface =
        'dirt',

    tree =
        null,

    treeVariants =
        null,

    treeChance =
        0,

    treeMinDistance =
        4,

    decorations =
        [],

    village =
        false,

    grassColor =
        0x91bd59,

    foliageColor =
        0x77ab2f,

    waterColor =
        0x3f76e4
}) {

    return Object.freeze({

        id,

        surface,

        subsurface,

        tree,

        treeVariants:
            Array.isArray(treeVariants) && treeVariants.length
                ? Object.freeze(treeVariants.map(entry => String(entry)))
                : null,

        treeChance,

        treeMinDistance,

        decorations:
            Object.freeze(
                decorations.map(
                    entry =>
                        Object.freeze({
                            ...entry
                        })
                )
            ),

        village,

        grassColor,

        foliageColor,

        waterColor

    });

}

export const BIOMES =
    Object.freeze({

        ocean:
            createBiome({
                id:
                    'ocean',

                surface:
                    'sand',

                subsurface:
                    'sand',

                waterColor:
                    0x3f76e4,

                grassColor:
                    0x6fae4b,

                foliageColor:
                    0x5d963d
            }),

        deep_ocean:
            createBiome({
                id:
                    'deep_ocean',

                surface:
                    'gravel',

                subsurface:
                    'stone',

                waterColor:
                    0x315bba,

                grassColor:
                    0x6fae4b,

                foliageColor:
                    0x5d963d
            }),

        beach:
            createBiome({
                id:
                    'beach',

                surface:
                    'sand',

                subsurface:
                    'sand',

                grassColor:
                    0x91bd59,

                foliageColor:
                    0x77ab4a,

                waterColor:
                    0x3f76e4
            }),

        stony_shore:
            createBiome({
                id:
                    'stony_shore',

                surface:
                    'stone',

                subsurface:
                    'stone',

                grassColor:
                    0x8fae72,

                foliageColor:
                    0x75965e,

                waterColor:
                    0x3f76e4
            }),

        river:
            createBiome({
                id:
                    'river',

                surface:
                    'sand',

                subsurface:
                    'dirt',

                grassColor:
                    0x84bb58,

                foliageColor:
                    0x69a34b,

                waterColor:
                    0x3d94ec
            }),

        frozen_river:
            createBiome({
                id:
                    'frozen_river',

                surface:
                    'gravel',

                subsurface:
                    'dirt',

                grassColor:
                    0x80ad94,

                foliageColor:
                    0x6b977f,

                waterColor:
                    0x5676bb
            }),

        plains:
            createBiome({
                id:
                    'plains',

                tree:
                    'oak',

                treeVariants: [
                    'oak',
                    'oak',
                    'giant_oak'
                ],

                treeChance:
                    0.014,

                treeMinDistance:
                    6,

                village:
                    true,

                decorations: [
                    {
                        block:
                            'short_grass',
                        chance:
                            0.26
                    },

                    {
                        block:
                            'dandelion',
                        chance:
                            0.026
                    },

                    {
                        block:
                            'poppy',
                        chance:
                            0.018
                    },

                    {
                        block:
                            'cornflower',
                        chance:
                            0.012
                    }
                ],

                grassColor:
                    0x91bd59,

                foliageColor:
                    0x77ab2f,

                waterColor:
                    0x44aff5
            }),

        sunflower_plains:
            createBiome({
                id:
                    'sunflower_plains',

                tree:
                    'oak',

                treeVariants: [
                    'oak',
                    'oak',
                    'giant_oak'
                ],

                treeChance:
                    0.010,

                treeMinDistance:
                    7,

                village:
                    true,

                decorations: [
                    {
                        block:
                            'short_grass',
                        chance:
                            0.20
                    },

                    {
                        block:
                            'dandelion',
                        chance:
                            0.035
                    },

                    {
                        block:
                            'oxeye_daisy',
                        chance:
                            0.022
                    },

                    {
                        block:
                            'poppy',
                        chance:
                            0.015
                    }
                ],

                grassColor:
                    0x94c85d,

                foliageColor:
                    0x7bad34,

                waterColor:
                    0x44aff5
            }),

        meadow:
            createBiome({
                id:
                    'meadow',

                tree:
                    'oak',

                treeVariants: [
                    'oak',
                    'birch',
                    'giant_oak'
                ],

                treeChance:
                    0.012,

                treeMinDistance:
                    7,

                village:
                    true,

                decorations: [
                    {
                        block:
                            'short_grass',
                        chance:
                            0.22
                    },

                    {
                        block:
                            'dandelion',
                        chance:
                            0.036
                    },

                    {
                        block:
                            'poppy',
                        chance:
                            0.032
                    },

                    {
                        block:
                            'cornflower',
                        chance:
                            0.034
                    },

                    {
                        block:
                            'azure_bluet',
                        chance:
                            0.018
                    },

                    {
                        block:
                            'oxeye_daisy',
                        chance:
                            0.020
                    }
                ],

                grassColor:
                    0x83c65a,

                foliageColor:
                    0x68ae41,

                waterColor:
                    0x3f91e4
            }),

        cherry_grove:
            createBiome({
                id:
                    'cherry_grove',

                tree:
                    'cherry',

                treeVariants: [
                    'cherry',
                    'birch'
                ],

                treeChance:
                    0.052,

                treeMinDistance:
                    4,

                village:
                    true,

                decorations: [
                    {
                        block:
                            'pink_petals',
                        chance:
                            0.20
                    },

                    {
                        block:
                            'short_grass',
                        chance:
                            0.18
                    },

                    {
                        block:
                            'dandelion',
                        chance:
                            0.018
                    },

                    {
                        block:
                            'pink_tulip',
                        chance:
                            0.016
                    }
                ],

                grassColor:
                    0x8cc76a,

                foliageColor:
                    0xa7c66b,

                waterColor:
                    0x4ba4e8
            }),

        forest:
            createBiome({
                id:
                    'forest',

                tree:
                    'oak',

                treeVariants: [
                    'oak',
                    'birch',
                    'giant_oak',
                    'giant_birch'
                ],

                treeChance:
                    0.078,

                treeMinDistance:
                    3,

                decorations: [
                    {
                        block:
                            'short_grass',
                        chance:
                            0.18
                    },

                    {
                        block:
                            'fern',
                        chance:
                            0.082
                    },

                    {
                        block:
                            'brown_mushroom',
                        chance:
                            0.007
                    },

                    {
                        block:
                            'red_mushroom',
                        chance:
                            0.004
                    }
                ],

                grassColor:
                    0x79c05a,

                foliageColor:
                    0x59ae30,

                waterColor:
                    0x3f76e4
            }),

        flower_forest:
            createBiome({
                id:
                    'flower_forest',

                tree:
                    'oak',

                treeVariants: [
                    'oak',
                    'birch',
                    'cherry',
                    'giant_oak',
                    'giant_birch'
                ],

                treeChance:
                    0.056,

                treeMinDistance:
                    4,

                village:
                    true,

                decorations: [
                    {
                        block:
                            'short_grass',
                        chance:
                            0.18
                    },

                    {
                        block:
                            'dandelion',
                        chance:
                            0.040
                    },

                    {
                        block:
                            'poppy',
                        chance:
                            0.040
                    },

                    {
                        block:
                            'cornflower',
                        chance:
                            0.038
                    },

                    {
                        block:
                            'azure_bluet',
                        chance:
                            0.034
                    },

                    {
                        block:
                            'oxeye_daisy',
                        chance:
                            0.034
                    },

                    {
                        block:
                            'pink_tulip',
                        chance:
                            0.018
                    },

                    {
                        block:
                            'orange_tulip',
                        chance:
                            0.015
                    },

                    {
                        block:
                            'red_tulip',
                        chance:
                            0.015
                    }
                ],

                grassColor:
                    0x7fca5e,

                foliageColor:
                    0x5fb73b,

                waterColor:
                    0x42a2ee
            }),

        birch_forest:
            createBiome({
                id:
                    'birch_forest',

                tree:
                    'birch',

                treeVariants: [
                    'birch',
                    'giant_birch',
                    'birch',
                    'giant_birch'
                ],

                treeChance:
                    0.070,

                treeMinDistance:
                    3,

                decorations: [
                    {
                        block:
                            'short_grass',
                        chance:
                            0.15
                    },

                    {
                        block:
                            'fern',
                        chance:
                            0.035
                    },

                    {
                        block:
                            'dandelion',
                        chance:
                            0.012
                    }
                ],

                grassColor:
                    0x88bb67,

                foliageColor:
                    0x80a755,

                waterColor:
                    0x3f76e4
            }),

        dark_forest:
            createBiome({
                id:
                    'dark_forest',

                tree:
                    'dark_oak',

                treeChance:
                    0.075,

                treeMinDistance:
                    3,

                decorations: [
                    {
                        block:
                            'fern',
                        chance:
                            0.13
                    },

                    {
                        block:
                            'short_grass',
                        chance:
                            0.06
                    },

                    {
                        block:
                            'brown_mushroom',
                        chance:
                            0.016
                    },

                    {
                        block:
                            'red_mushroom',
                        chance:
                            0.010
                    }
                ],

                grassColor:
                    0x507a3c,

                foliageColor:
                    0x3f6d2d,

                waterColor:
                    0x3f6eb8
            }),

        taiga:
            createBiome({
                id:
                    'taiga',

                tree:
                    'spruce',

                treeVariants: [
                    'spruce',
                    'giant_spruce',
                    'spruce'
                ],

                treeChance:
                    0.068,

                treeMinDistance:
                    4,

                village:
                    true,

                decorations: [
                    {
                        block:
                            'fern',
                        chance:
                            0.12
                    },

                    {
                        block:
                            'short_grass',
                        chance:
                            0.07
                    },

                    {
                        block:
                            'brown_mushroom',
                        chance:
                            0.009
                    }
                ],

                grassColor:
                    0x86b783,

                foliageColor:
                    0x68a464,

                waterColor:
                    0x3f76e4
            }),

        old_growth_taiga:
            createBiome({
                id:
                    'old_growth_taiga',

                surface:
                    'podzol',

                subsurface:
                    'dirt',

                tree:
                    'spruce',

                treeVariants: [
                    'giant_spruce',
                    'spruce',
                    'giant_spruce',
                    'spruce'
                ],

                treeChance:
                    0.086,

                treeMinDistance:
                    4,

                decorations: [
                    {
                        block:
                            'fern',
                        chance:
                            0.18
                    },

                    {
                        block:
                            'brown_mushroom',
                        chance:
                            0.018
                    },

                    {
                        block:
                            'red_mushroom',
                        chance:
                            0.009
                    }
                ],

                grassColor:
                    0x6b965e,

                foliageColor:
                    0x4f8150,

                waterColor:
                    0x3e6fa9
            }),

        snowy_taiga:
            createBiome({
                id:
                    'snowy_taiga',

                surface:
                    'snow',

                subsurface:
                    'dirt',

                tree:
                    'spruce',

                treeVariants: [
                    'spruce',
                    'giant_spruce',
                    'spruce'
                ],

                treeChance:
                    0.060,

                treeMinDistance:
                    4,

                village:
                    true,

                grassColor:
                    0x82aa98,

                foliageColor:
                    0x668f7c,

                waterColor:
                    0x4a68ae
            }),

        snowy_plains:
            createBiome({
                id:
                    'snowy_plains',

                surface:
                    'snow',

                subsurface:
                    'dirt',

                tree:
                    'spruce',

                treeVariants: [
                    'spruce',
                    'giant_spruce'
                ],

                treeChance:
                    0.018,

                treeMinDistance:
                    7,

                village:
                    true,

                grassColor:
                    0x80b497,

                foliageColor:
                    0x60a17b,

                waterColor:
                    0x405caa
            }),

        jungle:
            createBiome({
                id:
                    'jungle',

                tree:
                    'jungle',

                treeVariants: [
                    'jungle',
                    'giant_jungle',
                    'jungle',
                    'giant_jungle'
                ],

                treeChance:
                    0.092,

                treeMinDistance:
                    3,

                decorations: [
                    {
                        block:
                            'fern',
                        chance:
                            0.18
                    },

                    {
                        block:
                            'short_grass',
                        chance:
                            0.16
                    },

                    {
                        block:
                            'blue_orchid',
                        chance:
                            0.012
                    }
                ],

                grassColor:
                    0x59c93c,

                foliageColor:
                    0x30b52e,

                waterColor:
                    0x2f9a9a
            }),

        sparse_jungle:
            createBiome({
                id:
                    'sparse_jungle',

                tree:
                    'jungle',

                treeVariants: [
                    'jungle',
                    'giant_jungle'
                ],

                treeChance:
                    0.042,

                treeMinDistance:
                    5,

                decorations: [
                    {
                        block:
                            'short_grass',
                        chance:
                            0.16
                    },

                    {
                        block:
                            'fern',
                        chance:
                            0.09
                    }
                ],

                grassColor:
                    0x68bd48,

                foliageColor:
                    0x49a93a,

                waterColor:
                    0x329c9b
            }),

        swamp:
            createBiome({
                id:
                    'swamp',

                tree:
                    'oak',

                treeVariants: [
                    'oak',
                    'giant_oak'
                ],

                treeChance:
                    0.044,

                treeMinDistance:
                    5,

                decorations: [
                    {
                        block:
                            'fern',
                        chance:
                            0.10
                    },

                    {
                        block:
                            'short_grass',
                        chance:
                            0.08
                    },

                    {
                        block:
                            'blue_orchid',
                        chance:
                            0.028
                    }
                ],

                grassColor:
                    0x5c7f42,

                foliageColor:
                    0x557a3d,

                waterColor:
                    0x4b6b4a
            }),

        mangrove_swamp:
            createBiome({
                id:
                    'mangrove_swamp',

                surface:
                    'mud',

                subsurface:
                    'mud',

                tree:
                    'mangrove',

                treeChance:
                    0.048,

                treeMinDistance:
                    4,

                decorations: [
                    {
                        block:
                            'fern',
                        chance:
                            0.09
                    },

                    {
                        block:
                            'blue_orchid',
                        chance:
                            0.022
                    }
                ],

                grassColor:
                    0x4f7946,

                foliageColor:
                    0x4f823f,

                waterColor:
                    0x466c57
            }),

        desert:
            createBiome({
                id:
                    'desert',

                surface:
                    'sand',

                subsurface:
                    'sand',

                village:
                    true,

                decorations: [
                    {
                        block:
                            'cactus',
                        chance:
                            0.058
                    },

                    {
                        block:
                            'dead_bush',
                        chance:
                            0.060
                    },

                    {
                        block:
                            'short_dry_grass',
                        chance:
                            0.090
                    },

                    {
                        block:
                            'tall_dry_grass',
                        chance:
                            0.032
                    }
                ],

                grassColor:
                    0xbfb755,

                foliageColor:
                    0xaea42a,

                waterColor:
                    0x32a598
            }),

        savanna:
            createBiome({
                id:
                    'savanna',

                tree:
                    'acacia',

                treeChance:
                    0.028,

                treeMinDistance:
                    5,

                village:
                    true,

                decorations: [
                    {
                        block:
                            'short_dry_grass',
                        chance:
                            0.22
                    },

                    {
                        block:
                            'short_grass',
                        chance:
                            0.07
                    },

                    {
                        block:
                            'tall_dry_grass',
                        chance:
                            0.020
                    }
                ],

                grassColor:
                    0xbdb25f,

                foliageColor:
                    0x9eaa44,

                waterColor:
                    0x2c8b9c
            }),

        badlands:
            createBiome({
                id:
                    'badlands',

                surface:
                    'red_sand',

                subsurface:
                    'red_sandstone',

                decorations: [
                    {
                        block:
                            'dead_bush',
                        chance:
                            0.012
                    }
                ],

                grassColor:
                    0xa28c58,

                foliageColor:
                    0x8f8140,

                waterColor:
                    0x2f8791
            }),

        windswept_hills:
            createBiome({
                id:
                    'windswept_hills',

                tree:
                    'oak',

                treeChance:
                    0.014,

                treeMinDistance:
                    7,

                decorations: [
                    {
                        block:
                            'short_grass',
                        chance:
                            0.08
                    }
                ],

                grassColor:
                    0x7ba65e,

                foliageColor:
                    0x648f4d,

                waterColor:
                    0x3f76e4
            }),

        stony_peaks:
            createBiome({
                id:
                    'stony_peaks',

                surface:
                    'grass_block',

                subsurface:
                    'dirt',

                grassColor:
                    0x809276,

                foliageColor:
                    0x687d65,

                waterColor:
                    0x3f76e4
            }),

        frozen_peaks:
            createBiome({
                id:
                    'frozen_peaks',

                surface:
                    'snow',

                subsurface:
                    'stone',

                grassColor:
                    0x92afa3,

                foliageColor:
                    0x79988d,

                waterColor:
                    0x536db0
            }),


        lavender_fields:
            createBiome({
                id:
                    'lavender_fields',

                tree:
                    'birch',

                treeVariants: [
                    'birch',
                    'cherry'
                ],

                treeChance:
                    0.012,

                treeMinDistance:
                    7,

                decorations: [
                    {
                        block:
                            'short_grass',
                        chance:
                            0.24
                    },

                    {
                        block:
                            'allium',
                        chance:
                            0.070
                    },

                    {
                        block:
                            'cornflower',
                        chance:
                            0.034
                    },

                    {
                        block:
                            'azure_bluet',
                        chance:
                            0.030
                    },

                    {
                        block:
                            'pink_tulip',
                        chance:
                            0.030
                    }
                ],

                grassColor:
                    0x8dcf71,

                foliageColor:
                    0x75bc63,

                waterColor:
                    0x5aa8ef
            }),

        conifer_forest:
            createBiome({
                id:
                    'conifer_forest',

                tree:
                    'giant_spruce',

                treeVariants: [
                    'giant_spruce',
                    'giant_spruce',
                    'spruce'
                ],

                treeChance:
                    0.052,

                treeMinDistance:
                    5,

                decorations: [
                    {
                        block:
                            'fern',
                        chance:
                            0.20
                    },

                    {
                        block:
                            'short_grass',
                        chance:
                            0.12
                    },

                    {
                        block:
                            'tall_grass',
                        chance:
                            0.040
                    },

                    {
                        block:
                            'cornflower',
                        chance:
                            0.008
                    },

                    {
                        block:
                            'brown_mushroom',
                        chance:
                            0.010
                    }
                ],

                grassColor:
                    0x78b57b,

                foliageColor:
                    0x5d965f,

                waterColor:
                    0x4c90d8
            }),

        mountains:
            createBiome({
                id:
                    'mountains',

                surface:
                    'grass_block',

                subsurface:
                    'dirt',

                tree:
                    'spruce',

                treeChance:
                    0.010,

                treeMinDistance:
                    7,

                grassColor:
                    0x8ab689,

                foliageColor:
                    0x6da06c,

                waterColor:
                    0x3f76e4
            })

    });

export function getClimateAt(
    x,
    z
) {

    const continentalnessRaw =
        signedNoise2D(
            x * 0.00095,
            z * 0.00095,
            {
                octaves:
                    5,

                gain:
                    0.52,

                salt:
                    101
            }
        );

    const distanceFromSpawn =
        Math.hypot(
            x,
            z
        );

    const spawnLandBias =
        1 -
        THREE.MathUtils
            .smoothstep(
                distanceFromSpawn,
                22,
                130
            );

    const continentalness =
        THREE.MathUtils.clamp(
            continentalnessRaw +
                spawnLandBias *
                    0.38,
            -1,
            1
        );

    const temperature =
        clamp01(
            fbm2D(
                x * 0.00110 +
                    47.2,

                z * 0.00110 -
                    91.7,

                {
                    octaves:
                        4,

                    gain:
                        0.55,

                    salt:
                        303
                }
            )
        );

    const humidity =
        clamp01(
            fbm2D(
                x * 0.00112 -
                    18.5,

                z * 0.00112 +
                    63.9,

                {
                    octaves:
                        4,

                    gain:
                        0.55,

                    salt:
                        509
                }
            )
        );

    const erosion =
        clamp01(
            fbm2D(
                x * 0.00135 +
                    13,

                z * 0.00135 -
                    17,

                {
                    octaves:
                        4,

                    gain:
                        0.5,

                    salt:
                        701
                }
            )
        );

    const peaks =
        clamp01(
            ridgeNoise2D(
                x * 0.00155,
                z * 0.00155,
                {
                    octaves:
                        5,

                    gain:
                        0.52,

                    salt:
                        907
                }
            )
        );

    const weirdness =
        clamp01(
            fbm2D(
                x * 0.00145 +
                    173,

                z * 0.00145 -
                    219,

                {
                    octaves:
                        4,

                    gain:
                        0.52,

                    salt:
                        977
                }
            )
        );

    const river =
        Math.abs(
            signedNoise2D(
                x * 0.0026 +
                    311,

                z * 0.0026 -
                    147,

                {
                    octaves:
                        3,

                    gain:
                        0.56,

                    salt:
                        1201
                }
            )
        );

    return {

        continentalness,

        temperature,

        humidity,

        erosion,

        peaks,

        weirdness,

        river

    };

}

export function getBiomeFromClimate(
    climate,
    terrainHeight =
        SEA_LEVEL
) {

    const {
        continentalness,
        temperature,
        humidity,
        erosion,
        peaks,
        weirdness,
        river
    } =
        climate;

    // Low continentalness represents lowland/coastal terrain, not an
    // automatic desert. Desert now comes from actual hot + dry climate below,
    // which prevents enormous sand regions from dominating most seeds.
    if (
        terrainHeight <=
            SEA_LEVEL +
                1 &&
        continentalness <
            -0.22
    ) {

        return BIOMES.beach;

    }

    const veryHigh =
        terrainHeight >
        SEA_LEVEL +
            52;

    const mountainous =
        terrainHeight >
            SEA_LEVEL +
                46 ||
        (
            peaks >
                0.91 &&
            erosion <
                0.36
        );

    if (veryHigh) {

        if (
            temperature <
            0.38
        ) {

            return BIOMES
                .frozen_peaks;

        }

        return BIOMES
            .windswept_hills;

    }

    if (mountainous) {

        if (
            terrainHeight >
                SEA_LEVEL +
                    41 &&
            temperature <
                0.36
        ) {

            return BIOMES
                .frozen_peaks;

        }

        if (
            weirdness >
            0.57
        ) {

            return BIOMES
                .windswept_hills;

        }

        return BIOMES
            .windswept_hills;

    }

    if (
        humidity >
            0.73 &&
        terrainHeight <=
            SEA_LEVEL +
                8
    ) {

        if (
            temperature >
                0.65 &&
            weirdness >
                0.50
        ) {

            return BIOMES
                .mangrove_swamp;

        }

        return BIOMES.swamp;

    }

    if (
        temperature <
        0.24
    ) {

        if (
            humidity >
            0.49
        ) {

            return BIOMES
                .snowy_taiga;

        }

        return BIOMES
            .snowy_plains;

    }

    if (
        temperature >
            0.44 &&
        temperature <
            0.62 &&
        humidity >
            0.52 &&
        humidity <
            0.76 &&
        weirdness >
            0.38 &&
        terrainHeight <=
            SEA_LEVEL +
                28
    ) {

        return BIOMES
            .lavender_fields;

    }

    if (
        temperature <
            0.54 &&
        humidity >
            0.29 &&
        humidity <
            0.82 &&
        terrainHeight >
            SEA_LEVEL +
                4 &&
        terrainHeight <=
            SEA_LEVEL +
                44 &&
        weirdness >
            0.06 &&
        weirdness <
            0.88
    ) {

        return BIOMES
            .conifer_forest;

    }

    if (
        temperature <
        0.40
    ) {

        if (
            humidity >
                0.66 &&
            weirdness >
                0.55
        ) {

            return BIOMES
                .old_growth_taiga;

        }

        if (
            humidity >
            0.42
        ) {

            return BIOMES.taiga;

        }

        return BIOMES.taiga;

    }

    if (
        temperature >
            0.68 &&
        humidity <
            0.30
    ) {

        if (
            weirdness >
            0.70
        ) {

            return BIOMES
                .badlands;

        }

        if (weirdness < 0.50) {
            return BIOMES.desert;
        }

        return BIOMES.savanna;

    }

    if (
        temperature >
            0.56 &&
        humidity <
            0.56
    ) {

        return BIOMES.savanna;

    }

    if (
        temperature >
            0.62 &&
        humidity >
            0.69
    ) {

        if (
            weirdness <
            0.42
        ) {

            return BIOMES
                .sparse_jungle;

        }

        return BIOMES.jungle;

    }

    if (
        terrainHeight >
            SEA_LEVEL +
                17 &&
        terrainHeight <
            SEA_LEVEL +
                42 &&
        temperature >
            0.39 &&
        temperature <
            0.69
    ) {

        if (
            humidity >
                0.48 &&
            weirdness >
                0.61
        ) {

            return BIOMES
                .cherry_grove;

        }

        if (
            humidity >
            0.38
        ) {

            return BIOMES.meadow;

        }

    }

    if (
        humidity >
        0.72
    ) {

        if (
            weirdness <
            0.30
        ) {

            return BIOMES
                .dark_forest;

        }

        if (
            weirdness >
            0.72
        ) {

            return BIOMES
                .flower_forest;

        }

        if (
            temperature >
            0.55
        ) {

            return BIOMES
                .birch_forest;

        }

        return BIOMES.forest;

    }

    if (
        humidity >
        0.54
    ) {

        if (
            weirdness >
            0.69
        ) {

            return BIOMES
                .flower_forest;

        }

        if (
            weirdness <
            0.26
        ) {

            return BIOMES
                .birch_forest;

        }

        return BIOMES.forest;

    }

    if (
        weirdness >
        0.70
    ) {

        return BIOMES
            .sunflower_plains;

    }

    return BIOMES.plains;

}

export function getTerrainProfile(
    x,
    z
) {

    const climate =
        getClimateAt(
            x,
            z
        );

    const broad =
        fbm2D(
            x * 0.00265,
            z * 0.00265,
            {
                octaves:
                    5,

                gain:
                    0.5,

                salt:
                    1103
            }
        );

    const detail =
        fbm2D(
            x * 0.0105,
            z * 0.0105,
            {
                octaves:
                    3,

                gain:
                    0.5,

                salt:
                    1301
            }
        );

    const rolling =
        fbm2D(
            x * 0.0050 +
                71,

            z * 0.0050 -
                93,

            {
                octaves:
                    4,

                gain:
                    0.52,

                salt:
                    1451
            }
        );

    const hills =
        ridgeNoise2D(
            x * 0.0038,
            z * 0.0038,
            {
                octaves:
                    4,

                gain:
                    0.52,

                salt:
                    1601
            }
        );

    const continentalBase =
        SEA_LEVEL +
        12 +
        climate.continentalness *
            15;

    const roughness =
        1 -
        climate.erosion;

    const inlandStrength =
        clamp01(
            (
                climate
                    .continentalness +
                0.12
            ) /
            0.78
        );

    const mountainStrength =
        inlandStrength *
        clamp01(
            (
                0.66 -
                climate.erosion
            ) /
            0.66
        );

    let height =
        continentalBase +

        (
            broad -
            0.5
        ) *
        24 +

        (
            detail -
            0.5
        ) *
        3 +

        (
            rolling -
            0.5
        ) *
        8;

    height +=
        Math.pow(
            climate.peaks,
            2.10
        ) *
        66 *
        mountainStrength;

    height +=
        Math.pow(
            hills,
            2.10
        ) *
        15 *
        inlandStrength *
        roughness;

    if (
        climate.continentalness <
        -0.18
    ) {

        height =
            Math.max(
                height,
                SEA_LEVEL +
                    3 +
                    (broad - 0.5) * 6
            );

    }

    height =
        Math.round(
            THREE.MathUtils.clamp(
                height,
                WORLD_MIN_Y +
                    8,
                WORLD_MAX_Y -
                    12
            )
        );

    let biome =
        getBiomeFromClimate(
            climate,
            height
        );

    if (
        biome.id === 'swamp' ||
        biome.id === 'mangrove_swamp'
    ) {

        height = Math.max(
            SEA_LEVEL + 2,
            Math.round(
                THREE.MathUtils.lerp(
                    height,
                    SEA_LEVEL + 4,
                    0.38
                )
            )
        );

    }

    if (biome.id === 'desert') {

        const dunes =
            ridgeNoise2D(
                x * 0.0105 + 341,
                z * 0.0105 - 229,
                {
                    octaves:
                        3,

                    gain:
                        0.52,

                    salt:
                        1777
                }
            );

        const megaDunes =
            ridgeNoise2D(
                x * 0.0048 - 913,
                z * 0.0048 + 517,
                {
                    octaves:
                        4,

                    gain:
                        0.54,

                    salt:
                        1789
                }
            );

        const duneLift =
            Math.pow(
                dunes,
                2.15
            ) *
            14 +
            Math.pow(
                megaDunes,
                3.15
            ) *
            16;

        const duneUndulation =
            (rolling - 0.5) *
            8 +
            (detail - 0.5) *
            4;

        height +=
            Math.round(
                duneLift +
                duneUndulation
            );

    }

    if (
        biome.id === 'plains' ||
        biome.id === 'sunflower_plains' ||
        biome.id === 'meadow'
    ) {

        height +=
            Math.round(
                (rolling - 0.5) * 4 +
                Math.pow(hills, 2.1) * 5 * roughness
            );

    }

    if (
        biome.id === 'forest' ||
        biome.id === 'flower_forest' ||
        biome.id === 'birch_forest' ||
        biome.id === 'cherry_grove' ||
        biome.id === 'lavender_fields' ||
        biome.id === 'conifer_forest'
    ) {

        // Temperate biomes keep broad readable valleys but gain enough local
        // relief to avoid feeling like a flat decoration layer.
        height +=
            Math.round(
                (rolling - 0.5) * 4 +
                Math.pow(hills, 2.2) * 7 * roughness
            );

    }

    if (
        biome.id === 'taiga' ||
        biome.id === 'old_growth_taiga' ||
        biome.id === 'snowy_taiga' ||
        biome.id === 'snowy_plains' ||
        biome.id === 'savanna' ||
        biome.id === 'jungle' ||
        biome.id === 'sparse_jungle'
    ) {

        height +=
            Math.round(
                (rolling - 0.5) * 4 +
                Math.pow(hills, 2.05) * 6 * roughness
            );

    }

    if (biome.id === 'badlands') {

        const aboveSea =
            Math.max(
                0,
                height - SEA_LEVEL
            );

        height =
            SEA_LEVEL +
            Math.round(
                aboveSea / 2
            ) * 2;

    }

    height =
        Math.round(
            THREE.MathUtils.clamp(
                height,
                WORLD_MIN_Y + 8,
                WORLD_MAX_Y - 12
            )
        );

    biome =
        getBiomeFromClimate(
            climate,
            height
        );

    return {

        height,

        biome,

        climate,

        isOcean: false,

        isRiver: false,

        isBeach: false,

        isMountain:
            biome.id ===
                'windswept_hills' ||
            biome.id ===
                'stony_peaks' ||
            biome.id ===
                'frozen_peaks' ||
            biome.id ===
                'mountains',

        hasSurfaceWater: false,

        waterLevel: null

    };

}

export function getBiomeTint(
    biome,
    tintType
) {

    if (
        !biome ||
        !tintType
    ) {

        return 0xffffff;

    }

    if (
        tintType ===
        'grass'
    ) {

        return (
            biome.grassColor ??
            0xffffff
        );

    }

    if (
        tintType ===
        'foliage'
    ) {

        return (
            biome.foliageColor ??
            0xffffff
        );

    }

    if (
        tintType ===
        'water'
    ) {

        return (
            biome.waterColor ??
            0x3f76e4
        );

    }

    return 0xffffff;

}
