import {
    SEA_LEVEL,
    getTerrainProfile
} from './biomes.js';

import {
    random2D,
    getWorldSeedHash
} from './world_seed.js';

import {
    isStructureReservedAt
} from './structures.js';

const DETAIL_REGION_SIZE =
    112;

const DETAIL_CHANCE =
    0.66;

const DETAIL_CACHE_LIMIT =
    1000;

const detailRegionCache =
    new Map();

const DETAIL_TYPES =
    Object.freeze({

        wheat_field: {

            radius:
                26,

            reserveRadius:
                20

        },

        mixed_garden: {

            radius:
                21,

            reserveRadius:
                16

        },

        orchard: {

            radius:
                23,

            reserveRadius:
                19

        },

        country_trail: {

            radius:
                31,

            reserveRadius:
                5

        },

        wayside_rest: {

            radius:
                18,

            reserveRadius:
                13

        }

    });

const RURAL_BIOMES =
    new Set([

        'plains',
        'sunflower_plains',
        'meadow',
        'lavender_fields',

        'forest',
        'conifer_forest',
        'flower_forest',
        'birch_forest',

        'cherry_grove',

        'taiga',
        'old_growth_taiga',

        'savanna',
        'windswept_hills'

    ]);

function rotatePoint(
    x,
    z,
    rotation
) {

    switch (
        rotation &
        3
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

function inverseRotatePoint(
    x,
    z,
    rotation
) {

    return rotatePoint(
        x,
        z,
        (
            4 -
            rotation
        ) &
        3
    );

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

function getLocalPoint(
    detail,
    x,
    z
) {

    const dx =
        x -
        detail.x;

    const dz =
        z -
        detail.z;

    const [
        lx,
        lz
    ] =
        inverseRotatePoint(
            dx,
            dz,
            detail.rotation
        );

    return {

        x:
            lx,

        z:
            lz

    };

}

function keepCacheSmall() {

    if (
        detailRegionCache.size <=
        DETAIL_CACHE_LIMIT
    ) {

        return;

    }

    const firstKey =
        detailRegionCache
            .keys()
            .next()
            .value;

    detailRegionCache.delete(
        firstKey
    );

}

function chooseDetailType(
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

        if (
            roll <
            0.58
        ) {

            return 'wheat_field';

        }

        if (
            roll <
            0.80
        ) {

            return 'mixed_garden';

        }

        if (
            roll <
            0.89
        ) {

            return 'orchard';

        }

        if (
            roll <
            0.96
        ) {

            return 'country_trail';

        }

        return 'wayside_rest';

    }

    if (
        biomeId ===
        'cherry_grove'
    ) {

        if (
            roll <
            0.42
        ) {

            return 'orchard';

        }

        if (
            roll <
            0.67
        ) {

            return 'mixed_garden';

        }

        if (
            roll <
            0.86
        ) {

            return 'country_trail';

        }

        return 'wayside_rest';

    }

    if (
        biomeId ===
        'flower_forest'
    ) {

        if (
            roll <
            0.38
        ) {

            return 'mixed_garden';

        }

        if (
            roll <
            0.66
        ) {

            return 'wheat_field';

        }

        if (
            roll <
            0.84
        ) {

            return 'orchard';

        }

        if (
            roll <
            0.95
        ) {

            return 'country_trail';

        }

        return 'wayside_rest';

    }

    if (
        biomeId ===
            'forest' ||

        biomeId ===
            'birch_forest'
    ) {

        if (
            roll <
            0.14
        ) {

            return 'wheat_field';

        }

        if (
            roll <
            0.31
        ) {

            return 'mixed_garden';

        }

        if (
            roll <
            0.54
        ) {

            return 'orchard';

        }

        if (
            roll <
            0.83
        ) {

            return 'country_trail';

        }

        return 'wayside_rest';

    }

    if (
        biomeId ===
            'taiga' ||

        biomeId ===
            'old_growth_taiga'
    ) {

        if (
            roll <
            0.16
        ) {

            return 'mixed_garden';

        }

        if (
            roll <
            0.58
        ) {

            return 'country_trail';

        }

        if (
            roll <
            0.82
        ) {

            return 'orchard';

        }

        return 'wayside_rest';

    }

    if (
        biomeId ===
        'windswept_hills'
    ) {

        if (
            roll <
            0.42
        ) {

            return 'wheat_field';

        }

        if (
            roll <
            0.68
        ) {

            return 'mixed_garden';

        }

        if (
            roll <
            0.82
        ) {

            return 'orchard';

        }

        if (
            roll <
            0.95
        ) {

            return 'country_trail';

        }

        return 'wayside_rest';

    }

    if (
        biomeId ===
        'savanna'
    ) {

        if (
            roll <
            0.64
        ) {

            return 'wheat_field';

        }

        if (
            roll <
            0.84
        ) {

            return 'country_trail';

        }

        return 'wayside_rest';

    }

    return null;

}

function touchesMajorStructure(
    x,
    z,
    radius
) {

    const samples = [

        [0, 0],

        [radius, 0],
        [-radius, 0],

        [0, radius],
        [0, -radius],

        [
            radius *
                0.7,

            radius *
                0.7
        ],

        [
            -radius *
                0.7,

            radius *
                0.7
        ],

        [
            radius *
                0.7,

            -radius *
                0.7
        ],

        [
            -radius *
                0.7,

            -radius *
                0.7
        ]

    ];

    for (
        const [
            dx,
            dz
        ]
        of samples
    ) {

        if (
            isStructureReservedAt(
                Math.round(
                    x +
                    dx
                ),

                Math.round(
                    z +
                    dz
                )
            )
        ) {

            return true;

        }

    }

    return false;

}

function createDetailCandidate(
    regionX,
    regionZ
) {

    if (
        random2D(
            regionX,
            regionZ,
            81001
        ) >
        DETAIL_CHANCE
    ) {

        return null;

    }

    const margin =
        22;

    const usable =
        DETAIL_REGION_SIZE -
        margin *
            2;

    const x =
        regionX *
            DETAIL_REGION_SIZE +

        margin +

        Math.floor(
            random2D(
                regionX,
                regionZ,
                81017
            ) *
            usable
        );

    const z =
        regionZ *
            DETAIL_REGION_SIZE +

        margin +

        Math.floor(
            random2D(
                regionX,
                regionZ,
                81031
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
        !profile.biome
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
            108
    ) {

        return null;

    }

    const biomeId =
        profile.biome.id;

    if (
        !RURAL_BIOMES.has(
            biomeId
        )
    ) {

        return null;

    }

    const type =
        chooseDetailType(

            biomeId,

            random2D(
                regionX,
                regionZ,
                81047
            )

        );

    if (!type) {

        return null;

    }

    const definition =
        DETAIL_TYPES[
            type
        ];

    if (
        touchesMajorStructure(
            x,
            z,
            definition.radius +
                7
        )
    ) {

        return null;

    }

    const sampleDistance =
        Math.max(
            7,

            Math.floor(
                definition.radius *
                0.52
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
            !sample ||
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

    let maximumSpread =
        6;

    if (
        type ===
        'country_trail'
    ) {

        maximumSpread =
            9;

    }

    if (
        type ===
        'orchard'
    ) {

        maximumSpread =
            7;

    }

    if (
        spread >
        maximumSpread
    ) {

        return null;

    }

    return Object.freeze({

        id:
            `${regionX}:${regionZ}:${type}`,

        regionX,

        regionZ,

        x,

        z,

        y:
            profile.height,

        type,

        biomeId,

        radius:
            definition.radius,

        reserveRadius:
            definition.reserveRadius,

        rotation:
            Math.floor(
                random2D(
                    regionX,
                    regionZ,
                    81061
                ) *
                4
            ),

        variant:
            Math.floor(
                random2D(
                    regionX,
                    regionZ,
                    81073
                ) *
                4
            ),

        phase:
            random2D(
                regionX,
                regionZ,
                81091
            ) *
            Math.PI *
            2

    });

}

function getDetailCandidate(
    regionX,
    regionZ
) {

    const key =
        `${getWorldSeedHash()}:detail:${regionX},${regionZ}`;

    if (
        detailRegionCache.has(
            key
        )
    ) {

        return detailRegionCache.get(
            key
        );

    }

    const detail =
        createDetailCandidate(
            regionX,
            regionZ
        );

    detailRegionCache.set(
        key,
        detail
    );

    keepCacheSmall();

    return detail;

}

function getDetailsInBounds(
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
            DETAIL_REGION_SIZE
        );

    const maxRegionX =
        Math.floor(
            (
                maxX +
                padding
            ) /
            DETAIL_REGION_SIZE
        );

    const minRegionZ =
        Math.floor(
            (
                minZ -
                padding
            ) /
            DETAIL_REGION_SIZE
        );

    const maxRegionZ =
        Math.floor(
            (
                maxZ +
                padding
            ) /
            DETAIL_REGION_SIZE
        );

    const result =
        [];

    for (
        let regionX =
            minRegionX;

        regionX <=
            maxRegionX;

        regionX++
    ) {

        for (
            let regionZ =
                minRegionZ;

            regionZ <=
                maxRegionZ;

            regionZ++
        ) {

            const detail =
                getDetailCandidate(
                    regionX,
                    regionZ
                );

            if (!detail) {

                continue;

            }

            const nearestX =
                Math.max(
                    minX,

                    Math.min(
                        detail.x,
                        maxX
                    )
                );

            const nearestZ =
                Math.max(
                    minZ,

                    Math.min(
                        detail.z,
                        maxZ
                    )
                );

            const dx =
                detail.x -
                nearestX;

            const dz =
                detail.z -
                nearestZ;

            if (
                dx * dx +
                    dz * dz <=

                detail.radius *
                    detail.radius
            ) {

                result.push(
                    detail
                );

            }

        }

    }

    return result;

}

function isTrailReservedAt(
    detail,
    x,
    z
) {

    const local =
        getLocalPoint(
            detail,
            x,
            z
        );

    if (
        Math.abs(
            local.x
        ) >
        31
    ) {

        return false;

    }

    const curve =
        Math.sin(
            local.x *
                0.16 +
            detail.phase
        ) *
        3;

    return (
        Math.abs(
            local.z -
            curve
        ) <=
        4
    );

}

function isDetailReservedAtPoint(
    detail,
    x,
    z
) {

    if (
        detail.type ===
        'country_trail'
    ) {

        return isTrailReservedAt(
            detail,
            x,
            z
        );

    }

    const dx =
        x -
        detail.x;

    const dz =
        z -
        detail.z;

    return (
        dx * dx +
            dz * dz <=

        detail.reserveRadius *
            detail.reserveRadius
    );

}

export function isWorldDetailReservedAt(
    x,
    z
) {

    const regionX =
        Math.floor(
            x /
            DETAIL_REGION_SIZE
        );

    const regionZ =
        Math.floor(
            z /
            DETAIL_REGION_SIZE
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

            const detail =
                getDetailCandidate(
                    regionX +
                        dx,

                    regionZ +
                        dz
                );

            if (!detail) {

                continue;

            }

            if (
                isDetailReservedAtPoint(
                    detail,
                    x,
                    z
                )
            ) {

                return true;

            }

        }

    }

    return false;

}

function createWriter({
    minX,
    maxX,
    minZ,
    maxZ,
    setBlock,
    clearBlock
}) {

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

            return getTerrainProfile(
                x,
                z
            );

        }

    };

}

function clearSurfacePlants(
    writer,
    x,
    y,
    z
) {

    writer.clear(
        x,
        y + 1,
        z
    );

    writer.clear(
        x,
        y + 2,
        z
    );

}

function setSurfaceBlock(
    writer,
    x,
    z,
    blockType
) {

    const profile =
        writer.profile(
            x,
            z
        );

    if (
        profile.isOcean ||
        profile.hasSurfaceWater
    ) {

        return null;

    }

    clearSurfacePlants(
        writer,
        x,
        profile.height,
        z
    );

    writer.set(
        x,
        profile.height,
        z,
        blockType
    );

    return profile;

}

function getPathMaterial(
    x,
    z,
    salt
) {

    const roll =
        random2D(
            x,
            z,
            salt
        );

    if (
        roll <
        0.08
    ) {

        return 'mossy_cobblestone';

    }

    if (
        roll <
        0.18
    ) {

        return 'cobblestone';

    }

    if (
        roll <
        0.31
    ) {

        return 'coarse_dirt';

    }

    return 'dirt_path';

}

function buildNaturalPath(
    writer,
    detail,
    {
        from = -24,
        to = 24,

        amplitude = 3,

        frequency = 0.16,

        width = 1,

        salt = 82001
    } = {}
) {

    const transform =
        createTransform(
            detail.x,
            detail.z,
            detail.rotation
        );

    for (
        let localX =
            from;

        localX <=
            to;

        localX++
    ) {

        const taper =
            Math.min(
                1,

                Math.min(
                    localX -
                        from,

                    to -
                        localX
                ) /
                6
            );

        const curve =
            Math.round(
                Math.sin(
                    localX *
                        frequency +
                    detail.phase
                ) *
                amplitude
            );

        const currentWidth =
            taper <
                0.45
                ? 0
                : width;

        for (
            let offset =
                -currentWidth;

            offset <=
                currentWidth;

            offset++
        ) {

            const point =
                transform(
                    localX,
                    curve +
                        offset
                );

            setSurfaceBlock(

                writer,

                point.x,

                point.z,

                getPathMaterial(
                    point.x,
                    point.z,
                    salt
                )

            );

        }

    }

}

function getCropType(
    kind,
    x,
    z,
    salt
) {

    const roll =
        random2D(
            x,
            z,
            salt
        );

    if (
        kind ===
        'wheat'
    ) {

        return 'wheat_stage7';

    }

    if (
        kind ===
        'mixed'
    ) {

        if (
            roll <
            0.52
        ) {

            return 'wheat_stage7';

        }

        if (
            roll <
            0.70
        ) {

            return 'carrots_stage3';

        }

        if (
            roll <
            0.87
        ) {

            return 'potatoes_stage3';

        }

        return 'beetroots_stage3';

    }

    return 'wheat_stage7';

}

function buildCropPatch(
    writer,
    detail,
    {
        centerX = 0,
        centerZ = 0,

        radiusX = 8,
        radiusZ = 11,

        crop = 'wheat',

        salt = 83001
    }
) {

    const transform =
        createTransform(
            detail.x,
            detail.z,
            detail.rotation
        );

    for (
        let localX =
            centerX -
            radiusX -
            1;

        localX <=
            centerX +
            radiusX +
                1;

        localX++
    ) {

        for (
            let localZ =
                centerZ -
                radiusZ -
                1;

            localZ <=
                centerZ +
                radiusZ +
                    1;

            localZ++
        ) {

            const normalizedX =
                (
                    localX -
                    centerX
                ) /
                radiusX;

            const normalizedZ =
                (
                    localZ -
                    centerZ
                ) /
                radiusZ;

            const distance =
                normalizedX *
                    normalizedX +

                normalizedZ *
                    normalizedZ;

            const point =
                transform(
                    localX,
                    localZ
                );

            const edgeNoise =
                (
                    random2D(
                        point.x,
                        point.z,
                        salt
                    ) -
                    0.5
                ) *
                0.22;

            if (
                distance >
                1 +
                edgeNoise
            ) {

                continue;

            }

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

            if (
                Math.abs(
                    profile.height -
                    detail.y
                ) >
                4
            ) {

                continue;

            }

            clearSurfacePlants(
                writer,
                point.x,
                profile.height,
                point.z
            );

            if (
                distance >
                0.82
            ) {

                const borderRoll =
                    random2D(
                        point.x,
                        point.z,
                        salt +
                            17
                    );

                writer.set(
                    point.x,
                    profile.height,
                    point.z,

                    borderRoll <
                        0.34
                        ? 'coarse_dirt'
                        : 'dirt_path'
                );

                continue;

            }

            if (
                (
                    localX -
                    centerX
                ) %
                    7 ===
                    0 &&

                Math.abs(
                    localZ -
                    centerZ
                ) <
                radiusZ -
                    2
            ) {

                writer.set(
                    point.x,
                    profile.height,
                    point.z,
                    'farmland_moist'
                );

                continue;

            }

            writer.set(
                point.x,
                profile.height,
                point.z,
                'farmland_moist'
            );

            if (
                random2D(
                    point.x,
                    point.z,
                    salt +
                        29
                ) <
                0.055
            ) {

                continue;

            }

            writer.set(
                point.x,
                profile.height + 1,
                point.z,

                getCropType(
                    crop,
                    point.x,
                    point.z,
                    salt +
                        43
                )
            );

        }

    }

}

function buildHayPile(
    writer,
    detail,
    localX,
    localZ
) {

    const transform =
        createTransform(
            detail.x,
            detail.z,
            detail.rotation
        );

    const origin =
        transform(
            localX,
            localZ
        );

    const baseY =
        writer.profile(
            origin.x,
            origin.z
        ).height;

    const blocks = [

        [0, 0, 0],
        [1, 0, 0],
        [-1, 0, 0],

        [0, 0, 1],

        [0, 1, 0],
        [1, 1, 0]

    ];

    for (
        const [
            dx,
            dy,
            dz
        ]
        of blocks
    ) {

        const point =
            transform(
                localX +
                    dx,

                localZ +
                    dz
            );

        writer.set(
            point.x,
            baseY +
                1 +
                dy,
            point.z,
            'hay_block'
        );

    }

}

function buildRusticLantern(
    writer,
    detail,
    localX,
    localZ
) {

    const transform =
        createTransform(
            detail.x,
            detail.z,
            detail.rotation
        );

    const point =
        transform(
            localX,
            localZ
        );

    const profile =
        writer.profile(
            point.x,
            point.z
        );

    clearSurfacePlants(
        writer,
        point.x,
        profile.height,
        point.z
    );

    writer.set(
        point.x,
        profile.height,
        point.z,
        'mossy_cobblestone'
    );

    writer.set(
        point.x,
        profile.height + 1,
        point.z,
        'oak_log'
    );

    writer.set(
        point.x,
        profile.height + 2,
        point.z,
        'oak_log'
    );

    writer.set(
        point.x,
        profile.height + 3,
        point.z,
        'lantern'
    );

}

function buildLowWall(
    writer,
    detail,
    fromX,
    toX,
    localZ,
    salt
) {

    // V3.3: rural details keep their fields, paths, lanterns and hay piles,
    // but no longer place the freestanding cobblestone/mossy-cobblestone
    // strips that looked like random stone walls across the landscape.
    void writer;
    void detail;
    void fromX;
    void toX;
    void localZ;
    void salt;

}

function buildFlowerCluster(
    writer,
    detail,
    centerX,
    centerZ,
    radius,
    salt
) {

    const transform =
        createTransform(
            detail.x,
            detail.z,
            detail.rotation
        );

    const flowers = [

        'dandelion',
        'poppy',
        'cornflower',
        'oxeye_daisy'

    ];

    for (
        let x =
            centerX -
                radius;

        x <=
            centerX +
                radius;

        x++
    ) {

        for (
            let z =
                centerZ -
                    radius;

            z <=
                centerZ +
                    radius;

            z++
        ) {

            const dx =
                x -
                centerX;

            const dz =
                z -
                centerZ;

            if (
                dx * dx +
                    dz * dz >

                radius *
                    radius
            ) {

                continue;

            }

            const point =
                transform(
                    x,
                    z
                );

            const roll =
                random2D(
                    point.x,
                    point.z,
                    salt
                );

            if (
                roll >
                0.28
            ) {

                continue;

            }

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
                profile.height + 1,
                point.z,

                flowers[
                    Math.floor(
                        random2D(
                            point.x,
                            point.z,
                            salt +
                                17
                        ) *
                        flowers.length
                    )
                ]
            );

        }

    }

}

function buildWheatField(
    writer,
    detail
) {

    buildCropPatch(
        writer,
        detail,
        {

            centerX:
                -8,

            centerZ:
                -1,

            radiusX:
                8,

            radiusZ:
                12,

            crop:
                'wheat',

            salt:
                84001
        }
    );

    buildCropPatch(
        writer,
        detail,
        {

            centerX:
                9,

            centerZ:
                4,

            radiusX:
                7,

            radiusZ:
                10,

            crop:
                detail.variant ===
                    0
                    ? 'mixed'
                    : 'wheat',

            salt:
                84031
        }
    );

    buildNaturalPath(
        writer,
        detail,
        {

            from:
                -24,

            to:
                24,

            amplitude:
                2,

            frequency:
                0.14,

            width:
                1,

            salt:
                84061
        }
    );

    buildLowWall(
        writer,
        detail,
        -18,
        -5,
        -14,
        84081
    );

    buildLowWall(
        writer,
        detail,
        5,
        18,
        15,
        84097
    );

    buildHayPile(
        writer,
        detail,
        -2,
        12
    );

    buildRusticLantern(
        writer,
        detail,
        -13,
        4
    );

    buildRusticLantern(
        writer,
        detail,
        13,
        -2
    );

    buildFlowerCluster(
        writer,
        detail,
        0,
        -13,
        5,
        84121
    );

    buildFlowerCluster(
        writer,
        detail,
        16,
        10,
        4,
        84139
    );

    buildFlowerCluster(
        writer,
        detail,
        -17,
        -8,
        4,
        84157
    );

}

function buildMixedGarden(
    writer,
    detail
) {

    buildCropPatch(
        writer,
        detail,
        {

            centerX:
                -5,

            centerZ:
                1,

            radiusX:
                6,

            radiusZ:
                9,

            crop:
                'mixed',

            salt:
                85001
        }
    );

    buildCropPatch(
        writer,
        detail,
        {

            centerX:
                7,

            centerZ:
                -3,

            radiusX:
                5,

            radiusZ:
                7,

            crop:
                'wheat',

            salt:
                85031
        }
    );

    buildNaturalPath(
        writer,
        detail,
        {

            from:
                -19,

            to:
                20,

            amplitude:
                2,

            frequency:
                0.18,

            width:
                0,

            salt:
                85047
        }
    );

    buildFlowerCluster(
        writer,
        detail,
        -12,
        -7,
        5,
        85061
    );

    buildFlowerCluster(
        writer,
        detail,
        11,
        8,
        4,
        85079
    );

    const transform =
        createTransform(
            detail.x,
            detail.z,
            detail.rotation
        );

    for (
        const [
            lx,
            lz
        ]
        of [
            [10, -7],
            [12, -5],
            [9, -9]
        ]
    ) {

        const point =
            transform(
                lx,
                lz
            );

        const profile =
            writer.profile(
                point.x,
                point.z
            );

        writer.set(
            point.x,
            profile.height + 1,
            point.z,
            'pumpkin'
        );

    }

    buildRusticLantern(
        writer,
        detail,
        0,
        10
    );

    buildFlowerCluster(
        writer,
        detail,
        1,
        14,
        4,
        85103
    );

}

function buildOrchardTree(
    writer,
    detail,
    localX,
    localZ,
    flowering = false
) {

    const transform =
        createTransform(
            detail.x,
            detail.z,
            detail.rotation
        );

    const center =
        transform(
            localX,
            localZ
        );

    const baseY =
        writer.profile(
            center.x,
            center.z
        ).height;

    for (
        let level = 1;
        level <= 3;
        level++
    ) {

        writer.set(
            center.x,
            baseY + level,
            center.z,
            'oak_log'
        );

    }

    const leaves =
        flowering
            ? 'flowering_azalea_leaves'
            : 'oak_leaves';

    for (
        let dx = -2;
        dx <= 2;
        dx++
    ) {

        for (
            let dz = -2;
            dz <= 2;
            dz++
        ) {

            if (
                Math.abs(
                    dx
                ) +
                    Math.abs(
                        dz
                    ) >
                3
            ) {

                continue;

            }

            writer.set(
                center.x + dx,
                baseY + 4,
                center.z + dz,
                leaves
            );

        }

    }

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

            writer.set(
                center.x + dx,
                baseY + 5,
                center.z + dz,
                leaves
            );

        }

    }

}

function buildOrchard(
    writer,
    detail
) {

    buildNaturalPath(
        writer,
        detail,
        {

            from:
                -22,

            to:
                22,

            amplitude:
                2,

            frequency:
                0.15,

            width:
                0,

            salt:
                86001
        }
    );

    const trees = [

        [-10, -8],
        [-3, -9],
        [5, -8],
        [12, -6],

        [-11, 6],
        [-4, 7],
        [4, 7],
        [11, 6]

    ];

    for (
        let index = 0;
        index <
            trees.length;
        index++
    ) {

        const [
            x,
            z
        ] =
            trees[
                index
            ];

        buildOrchardTree(
            writer,
            detail,
            x,
            z,

            (
                index +
                detail.variant
            ) %
                3 ===
                0
        );

    }

    buildLowWall(
        writer,
        detail,
        -15,
        15,
        -13,
        86031
    );

    buildHayPile(
        writer,
        detail,
        14,
        10
    );

    buildRusticLantern(
        writer,
        detail,
        -16,
        1
    );

    buildFlowerCluster(
        writer,
        detail,
        0,
        13,
        5,
        86061
    );

}

function buildCountryTrail(
    writer,
    detail
) {

    buildNaturalPath(
        writer,
        detail,
        {

            from:
                -31,

            to:
                31,

            amplitude:
                3,

            frequency:
                0.16,

            width:
                1,

            salt:
                87001
        }
    );

    if (
        detail.variant %
            2 ===
        0
    ) {

        buildRusticLantern(
            writer,
            detail,
            -10,
            -1
        );

        buildRusticLantern(
            writer,
            detail,
            13,
            2
        );

    }
    else {

        buildLowWall(
            writer,
            detail,
            -14,
            -4,
            -6,
            87031
        );

        buildLowWall(
            writer,
            detail,
            5,
            15,
            6,
            87047
        );

    }

    buildFlowerCluster(
        writer,
        detail,
        5,
        -8,
        4,
        87061
    );

}

function buildWaysideRest(
    writer,
    detail
) {

    buildNaturalPath(
        writer,
        detail,
        {

            from:
                -18,

            to:
                18,

            amplitude:
                2,

            frequency:
                0.18,

            width:
                0,

            salt:
                88001
        }
    );

    const transform =
        createTransform(
            detail.x,
            detail.z,
            detail.rotation
        );

    const center =
        transform(
            0,
            6
        );

    const baseY =
        writer.profile(
            center.x,
            center.z
        ).height;

    for (
        let x = -3;
        x <= 3;
        x++
    ) {

        for (
            let z = -2;
            z <= 2;
            z++
        ) {

            const point =
                transform(
                    x,
                    6 + z
                );

            writer.set(
                point.x,
                writer.profile(
                    point.x,
                    point.z
                ).height,
                point.z,

                random2D(
                    point.x,
                    point.z,
                    88031
                ) <
                0.35
                    ? 'mossy_cobblestone'
                    : 'coarse_dirt'
            );

        }

    }

    writer.set(
        center.x - 1,
        baseY + 1,
        center.z,
        'barrel'
    );

    writer.set(
        center.x,
        baseY + 1,
        center.z,
        'crafting_table'
    );

    writer.set(
        center.x + 1,
        baseY + 1,
        center.z,
        'barrel'
    );

    buildHayPile(
        writer,
        detail,
        6,
        8
    );

    buildRusticLantern(
        writer,
        detail,
        -5,
        6
    );

    buildFlowerCluster(
        writer,
        detail,
        7,
        -5,
        4,
        88061
    );

}

function buildDetail(
    writer,
    detail
) {

    switch (
        detail.type
    ) {

        case 'wheat_field':

            buildWheatField(
                writer,
                detail
            );

            break;

        case 'mixed_garden':

            buildMixedGarden(
                writer,
                detail
            );

            break;

        case 'orchard':

            buildOrchard(
                writer,
                detail
            );

            break;

        case 'country_trail':

            buildCountryTrail(
                writer,
                detail
            );

            break;

        case 'wayside_rest':

            buildWaysideRest(
                writer,
                detail
            );

            break;

    }

}

export function generateWorldDetailsForChunk({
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

    const details =
        getDetailsInBounds(
            minX,
            maxX,
            minZ,
            maxZ
        );

    if (
        details.length ===
        0
    ) {

        return 0;

    }

    const writer =
        createWriter({

            minX,
            maxX,

            minZ,
            maxZ,

            setBlock,
            clearBlock

        });

    for (
        const detail
        of details
    ) {

        buildDetail(
            writer,
            detail
        );

        if (
            detail.x >= minX &&
            detail.x <= maxX &&
            detail.z >= minZ &&
            detail.z <= maxZ
        ) {

            console.info(
                `[World Detail] ${detail.type} center=${detail.x},${detail.y},${detail.z}`
            );

        }

    }

    return details.length;

}
