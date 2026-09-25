import * as THREE from 'three';

import {
    isBlockOccluding,
    isBlockSolid
} from '../blocks/block_properties.js';

import {
    getTerrainProfile
} from './biomes.js';

const DAY_DURATION_SECONDS =
    8 * 60;

const NIGHT_DURATION_SECONDS =
    5 * 60;

const DAY_LENGTH_SECONDS =
    DAY_DURATION_SECONDS +
    NIGHT_DURATION_SECONDS;

const CLOUD_TILE_SIZE =
    320;

const CLOUD_TILE_RADIUS =
    1;

const WEATHER_BIOME_REFRESH =
    1.0;

const SKY_RADIUS =
    285;

const CELESTIAL_RADIUS =
    235;

const CLOUD_HEIGHT =
    132;

const SKY_SCAN_HEIGHT =
    96;

const SKY_EXPOSURE_REFRESH =
    0.18;

const LOCAL_LIGHT_REFRESH =
    0.28;

const LOCAL_LIGHT_RADIUS =
    17;

const LOCAL_LIGHT_VERTICAL_RADIUS =
    11;

const MAX_LOCAL_LIGHTS =
    8;

const COLORS = {

    dayZenith:
        new THREE.Color(
            0x4d8fd4
        ),

    dayHorizon:
        new THREE.Color(
            0xbddcf3
        ),

    twilightZenith:
        new THREE.Color(
            0x637da5
        ),

    sunrise:
        new THREE.Color(
            0xffad73
        ),

    sunset:
        new THREE.Color(
            0xff704a
        ),

    nightZenith:
        new THREE.Color(
            0x071426
        ),

    nightHorizon:
        new THREE.Color(
            0x102b45
        ),

    fogDay:
        new THREE.Color(
            0xaecde3
        ),

    fogTwilight:
        new THREE.Color(
            0xd78370
        ),

    fogNight:
        new THREE.Color(
            0x101c2c
        ),

    skyLightDay:
        new THREE.Color(
            0xbfdfff
        ),

    skyLightNight:
        new THREE.Color(
            0x526f9d
        ),

    groundLightDay:
        new THREE.Color(
            0x4c4734
        ),

    groundLightNight:
        new THREE.Color(
            0x111827
        ),

    groundSkyDay:
        new THREE.Color(
            0x718591
        ),

    groundSkyNight:
        new THREE.Color(
            0x101b27
        ),

    sunDay:
        new THREE.Color(
            0xfff0d4
        ),

    sunWarm:
        new THREE.Color(
            0xffa45e
        ),

    moon:
        new THREE.Color(
            0x819bd1
        )

};

const tempColorA =
    new THREE.Color();

const tempColorB =
    new THREE.Color();

const tempMatrix =
    new THREE.Matrix4();

const tempPosition =
    new THREE.Vector3();

const tempScale =
    new THREE.Vector3();

const tempQuaternion =
    new THREE.Quaternion();

const sunDirection =
    new THREE.Vector3();

const moonDirection =
    new THREE.Vector3();

function clamp01(
    value
) {

    return THREE.MathUtils.clamp(
        value,
        0,
        1
    );

}

function smoothstep(
    edge0,
    edge1,
    value
) {

    if (
        Math.abs(
            edge1 -
            edge0
        ) <
        0.000001
    ) {

        return (
            value <
            edge0
                ? 0
                : 1
        );

    }

    const t =
        clamp01(
            (
                value -
                edge0
            ) /
            (
                edge1 -
                edge0
            )
        );

    return (
        t *
        t *
        (
            3 -
            2 *
            t
        )
    );

}

function wrap01(
    value
) {

    return (
        (
            value %
            1
        ) +
        1
    ) %
    1;

}

function pseudoRandom(
    seed
) {

    const value =
        Math.sin(
            seed *
            12.9898
        ) *
        43758.5453;

    return (
        value -
        Math.floor(
            value
        )
    );

}

function getBlock(
    blockMap,
    x,
    y,
    z
) {

    if (!blockMap) {
        return null;
    }

    return (
        blockMap.get(
            `${x},${y},${z}`
        ) ||
        null
    );

}

function createSkyDome() {

    const geometry =
        new THREE.SphereGeometry(
            SKY_RADIUS,
            32,
            18
        );

    const material =
        new THREE.ShaderMaterial({

            side:
                THREE.BackSide,

            depthWrite:
                false,

            depthTest:
                false,

            fog:
                false,

            uniforms: {

                uZenith: {

                    value:
                        COLORS.dayZenith
                            .clone()

                },

                uHorizon: {

                    value:
                        COLORS.dayHorizon
                            .clone()

                },

                uGround: {

                    value:
                        new THREE.Color(
                            0x718591
                        )

                },

                uSunDirection: {

                    value:
                        new THREE.Vector3(
                            1,
                            0,
                            0
                        )

                },

                uSunColor: {

                    value:
                        new THREE.Color(
                            0xffc98e
                        )

                },

                uSunGlow: {

                    value:
                        0.2

                }

            },

            vertexShader:
                `
                varying vec3 vWorldDirection;

                void main() {

                    vec4 worldPosition =
                        modelMatrix *
                        vec4(
                            position,
                            1.0
                        );

                    vWorldDirection =
                        normalize(
                            worldPosition.xyz -
                            cameraPosition
                        );

                    gl_Position =
                        projectionMatrix *
                        modelViewMatrix *
                        vec4(
                            position,
                            1.0
                        );

                }
                `,

            fragmentShader:
                `
                varying vec3 vWorldDirection;

                uniform vec3 uZenith;
                uniform vec3 uHorizon;
                uniform vec3 uGround;

                uniform vec3 uSunDirection;
                uniform vec3 uSunColor;

                uniform float uSunGlow;

                void main() {

                    vec3 direction =
                        normalize(
                            vWorldDirection
                        );

                    float h =
                        direction.y;

                    float gradient =
                        smoothstep(
                            -0.06,
                            0.72,
                            h
                        );

                    vec3 color =
                        mix(
                            uHorizon,
                            uZenith,
                            gradient
                        );

                    float groundMask =
                        smoothstep(
                            0.02,
                            -0.24,
                            h
                        );

                    color =
                        mix(
                            color,
                            uGround,
                            groundMask
                        );

                    float sunDot =
                        max(
                            dot(
                                direction,
                                normalize(
                                    uSunDirection
                                )
                            ),
                            0.0
                        );

                    float glow =
                        pow(
                            sunDot,
                            17.0
                        ) *
                        uSunGlow;

                    float disk =
                        pow(
                            sunDot,
                            190.0
                        ) *
                        uSunGlow *
                        1.8;

                    color +=
                        uSunColor *
                        (
                            glow +
                            disk
                        );

                    float horizon =
                        1.0 -
                        smoothstep(
                            0.0,
                            0.40,
                            abs(
                                h
                            )
                        );

                    color =
                        mix(
                            color,
                            uHorizon *
                                1.07,
                            horizon *
                                0.12
                        );

                    gl_FragColor =
                        vec4(
                            color,
                            1.0
                        );

                }
                `
        });

    const sky =
        new THREE.Mesh(
            geometry,
            material
        );

    sky.name =
        'atmosphere-sky';

    sky.frustumCulled =
        false;

    sky.renderOrder =
        -1000;

    return sky;

}

function createCelestialBody(
    radius,
    color
) {

    const geometry =
        new THREE.PlaneGeometry(
            radius * 2,
            radius * 2
        );

    const material =
        new THREE.MeshBasicMaterial({

            color,

            transparent:
                true,

            opacity:
                1,

            depthWrite:
                false,

            depthTest:
                true,

            fog:
                false,

            toneMapped:
                false

        });

    const mesh =
        new THREE.Mesh(
            geometry,
            material
        );

    mesh.frustumCulled =
        false;

    mesh.renderOrder =
        -900;

    return mesh;

}

function createStars() {

    const count =
        620;

    const positions =
        new Float32Array(
            count *
            3
        );

    for (
        let index = 0;
        index <
            count;
        index++
    ) {

        const u =
            pseudoRandom(
                index *
                    3 +
                13
            );

        const v =
            pseudoRandom(
                index *
                    7 +
                91
            );

        const theta =
            u *
            Math.PI *
            2;

        const y =
            0.05 +
            v *
            0.95;

        const horizontal =
            Math.sqrt(
                Math.max(
                    0,
                    1 -
                    y *
                    y
                )
            );

        const radius =
            250 +
            pseudoRandom(
                index *
                    11 +
                7
            ) *
            12;

        positions[
            index * 3
        ] =
            Math.cos(
                theta
            ) *
            horizontal *
            radius;

        positions[
            index * 3 + 1
        ] =
            y *
            radius;

        positions[
            index * 3 + 2
        ] =
            Math.sin(
                theta
            ) *
            horizontal *
            radius;

    }

    const geometry =
        new THREE.BufferGeometry();

    geometry.setAttribute(

        'position',

        new THREE.BufferAttribute(
            positions,
            3
        )

    );

    const material =
        new THREE.PointsMaterial({

            color:
                0xdce8ff,

            size:
                0.34,

            sizeAttenuation:
                true,

            transparent:
                true,

            opacity:
                0,

            depthWrite:
                false,

            depthTest:
                true,

            fog:
                false,

            toneMapped:
                false

        });

    const stars =
        new THREE.Points(
            geometry,
            material
        );

    stars.name =
        'night-stars';

    stars.frustumCulled =
        false;

    stars.renderOrder =
        -950;

    return stars;

}

function createClouds() {

    const geometry =
        new THREE.BoxGeometry(
            1,
            1,
            1
        );

    const material =
        new THREE.MeshStandardMaterial({

            color:
                0xffffff,

            roughness:
                1,

            metalness:
                0,

            transparent:
                true,

            opacity:
                0.82,

            depthWrite:
                false,

            depthTest:
                true,

            fog:
                true

        });

    const basePieces =
        [];

    const cloudsPerTile =
        18;

    for (
        let cloudIndex = 0;
        cloudIndex < cloudsPerTile;
        cloudIndex++
    ) {

        const cloudSeed =
            cloudIndex +
            100;

        const centerX =
            (
                pseudoRandom(
                    cloudSeed *
                        13
                ) -
                0.5
            ) *
            CLOUD_TILE_SIZE;

        const centerZ =
            (
                pseudoRandom(
                    cloudSeed *
                        29
                ) -
                0.5
            ) *
            CLOUD_TILE_SIZE;

        const y =
            CLOUD_HEIGHT +
            (
                pseudoRandom(
                    cloudSeed *
                        31
                ) -
                0.5
            ) *
            12;

        const pieceCount =
            4 +
            Math.floor(
                pseudoRandom(
                    cloudSeed *
                        43
                ) *
                5
            );

        const cloudWidth =
            14 +
            pseudoRandom(
                cloudSeed *
                    47
            ) *
            22;

        const cloudDepth =
            8 +
            pseudoRandom(
                cloudSeed *
                    53
            ) *
            14;

        for (
            let pieceIndex = 0;
            pieceIndex < pieceCount;
            pieceIndex++
        ) {

            const seed =
                cloudSeed *
                    100 +
                pieceIndex;

            basePieces.push({

                x:
                    centerX +
                    (
                        pseudoRandom(
                            seed *
                                3
                        ) -
                        0.5
                    ) *
                    cloudWidth,

                y:
                    y +
                    (
                        pseudoRandom(
                            seed *
                                11
                        ) -
                        0.5
                    ) *
                    4,

                z:
                    centerZ +
                    (
                        pseudoRandom(
                            seed *
                                7
                        ) -
                        0.5
                    ) *
                    cloudDepth,

                sx:
                    7 +
                    pseudoRandom(
                        seed *
                            17
                    ) *
                    12,

                sy:
                    1.5 +
                    pseudoRandom(
                        seed *
                            19
                    ) *
                    2.5,

                sz:
                    5 +
                    pseudoRandom(
                        seed *
                            23
                    ) *
                    9

            });

        }

    }

    const pieces =
        [];

    for (
        let tileX = -CLOUD_TILE_RADIUS;
        tileX <= CLOUD_TILE_RADIUS;
        tileX++
    ) {

        for (
            let tileZ = -CLOUD_TILE_RADIUS;
            tileZ <= CLOUD_TILE_RADIUS;
            tileZ++
        ) {

            for (
                const piece
                of basePieces
            ) {

                pieces.push({

                    ...piece,

                    x:
                        piece.x +
                        tileX *
                            CLOUD_TILE_SIZE,

                    z:
                        piece.z +
                        tileZ *
                            CLOUD_TILE_SIZE

                });

            }

        }

    }

    const mesh =
        new THREE.InstancedMesh(
            geometry,
            material,
            pieces.length
        );

    mesh.name =
        'voxel-clouds';

    mesh.castShadow =
        false;

    mesh.receiveShadow =
        false;

    mesh.frustumCulled =
        false;

    for (
        let index = 0;
        index < pieces.length;
        index++
    ) {

        const piece =
            pieces[index];

        tempPosition.set(
            piece.x,
            piece.y,
            piece.z
        );

        tempScale.set(
            piece.sx,
            piece.sy,
            piece.sz
        );

        tempMatrix.compose(
            tempPosition,
            tempQuaternion,
            tempScale
        );

        mesh.setMatrixAt(
            index,
            tempMatrix
        );

    }

    mesh.instanceMatrix
        .needsUpdate =
        true;

    return {
        mesh,
        material
    };

}

function createPrecipitationSystem({
    name,
    count,
    color,
    size,
    opacity
}) {

    const positions =
        new Float32Array(
            count *
            3
        );

    for (
        let index = 0;
        index < count;
        index++
    ) {

        positions[
            index * 3
        ] =
            (
                Math.random() -
                0.5
            ) *
            38;

        positions[
            index * 3 + 1
        ] =
            Math.random() *
            31;

        positions[
            index * 3 + 2
        ] =
            (
                Math.random() -
                0.5
            ) *
            38;

    }

    const geometry =
        new THREE.BufferGeometry();

    geometry.setAttribute(
        'position',
        new THREE.BufferAttribute(
            positions,
            3
        )
    );

    const material =
        new THREE.PointsMaterial({

            color,

            size,

            sizeAttenuation:
                true,

            transparent:
                true,

            opacity,

            depthWrite:
                false,

            depthTest:
                true,

            fog:
                true

        });

    const points =
        new THREE.Points(
            geometry,
            material
        );

    points.name =
        name;

    points.visible =
        false;

    points.frustumCulled =
        false;

    return {
        points,
        positions
    };

}

function createRain() {

    return createPrecipitationSystem({
        name:
            'weather-rain',
        count:
            230,
        color:
            0xa8cae8,
        size:
            0.045,
        opacity:
            0.48
    });

}

function createSnow() {

    return createPrecipitationSystem({
        name:
            'weather-snow',
        count:
            150,
        color:
            0xf2f7ff,
        size:
            0.055,
        opacity:
            0.52
    });

}


const BUTTERFLY_BIOMES = new Set([
    'plains',
    'sunflower_plains',
    'meadow',
    'forest',
    'flower_forest',
    'birch_forest',
    'cherry_grove',
    'jungle',
    'sparse_jungle'
]);


const DAY_LEAF_BIOMES = new Set([
    'plains',
    'sunflower_plains',
    'meadow',
    'forest',
    'flower_forest',
    'birch_forest',
    'cherry_grove',
    'dark_forest',
    'taiga',
    'old_growth_taiga',
    'jungle',
    'sparse_jungle',
    'savanna',
    'windswept_hills'
]);

const ambientLifeTextureLoader = new THREE.TextureLoader();

function getAmbientBlock(scene, x, y, z) {
    const blockMap = scene?.userData?.blockMap;

    if (!blockMap) {
        return null;
    }

    return blockMap.get(
        `${Math.round(x)},${Math.round(y)},${Math.round(z)}`
    ) || null;
}

function isAmbientSolid(scene, x, y, z) {
    const block = getAmbientBlock(scene, x, y, z);

    return Boolean(
        block &&
        isBlockSolid(
            block.userData?.blockType
        )
    );
}

function isAmbientHardSolid(scene, x, y, z) {
    const block = getAmbientBlock(scene, x, y, z);
    const blockType =
        block?.userData?.blockType || '';

    return Boolean(
        block &&
        !String(blockType)
            .toLowerCase()
            .includes('leaves') &&
        isBlockSolid(blockType)
    );
}

function isAmbientOccluding(scene, x, y, z) {
    const block = getAmbientBlock(scene, x, y, z);

    return Boolean(
        block &&
        isBlockOccluding(
            block.userData?.blockType
        )
    );
}

function hasLowRoof(scene, x, y, z, height = 5) {
    for (
        let offset = 0;
        offset <= height;
        offset++
    ) {
        if (
            isAmbientOccluding(
                scene,
                x,
                Math.ceil(y) + offset,
                z
            )
        ) {
            return true;
        }
    }

    return false;
}

function findNatureGroundPoint(
    scene,
    player,
    allowedBiomes,
    minDistance,
    maxDistance,
    attempts = 12
) {
    if (!player) {
        return null;
    }

    for (
        let attempt = 0;
        attempt < attempts;
        attempt++
    ) {
        const angle =
            Math.random() *
            Math.PI *
            2;

        const distance =
            minDistance +
            Math.random() *
            Math.max(
                0,
                maxDistance - minDistance
            );

        const x =
            player.position.x +
            Math.cos(angle) * distance;

        const z =
            player.position.z +
            Math.sin(angle) * distance;

        const profile =
            getTerrainProfile(
                Math.round(x),
                Math.round(z)
            );

        const biomeId =
            profile?.biome?.id || '';

        if (
            !profile ||
            profile.hasSurfaceWater ||
            (
                allowedBiomes &&
                !allowedBiomes.has(biomeId)
            )
        ) {
            continue;
        }

        const y =
            profile.height +
            1.08;

        if (
            isAmbientSolid(
                scene,
                x,
                y,
                z
            ) ||
            hasLowRoof(
                scene,
                x,
                y + 0.25,
                z,
                4
            )
        ) {
            continue;
        }

        return {
            x,
            y,
            z,
            profile
        };
    }

    return null;
}

function getFireflyTimeFactor(time) {
    if (time >= 0.47) {
        return smoothstep(
            0.47,
            0.54,
            time
        );
    }

    return 1 -
        smoothstep(
            0.005,
            0.045,
            time
        );
}

function getButterflyTimeFactor(time) {
    if (time >= 0.5) {
        return 0;
    }

    return (
        smoothstep(
            0.035,
            0.10,
            time
        ) *
        (
            1 -
            smoothstep(
                0.42,
                0.49,
                time
            )
        )
    );
}

function createFireflySystem() {
    const count = 24;
    const positions =
        new Float32Array(
            count * 3
        );
    const colors =
        new Float32Array(
            count * 3
        );

    const yellow =
        new THREE.Color(
            0xffe76a
        );
    const green =
        new THREE.Color(
            0x9dff63
        );

    const states = [];

    for (
        let index = 0;
        index < count;
        index++
    ) {
        positions[
            index * 3 + 1
        ] = -9999;

        const color =
            index % 3 === 0
                ? green
                : yellow;

        colors[
            index * 3
        ] = color.r;
        colors[
            index * 3 + 1
        ] = color.g;
        colors[
            index * 3 + 2
        ] = color.b;

        states.push({
            active: false,
            baseX: 0,
            baseY: 0,
            baseZ: 0,
            age: 0,
            lifetime: 0,
            phase:
                Math.random() *
                Math.PI *
                2,
            speed:
                0.45 +
                Math.random() *
                0.55
        });
    }

    const geometry =
        new THREE.BufferGeometry();

    geometry.setAttribute(
        'position',
        new THREE.BufferAttribute(
            positions,
            3
        )
    );

    geometry.setAttribute(
        'color',
        new THREE.BufferAttribute(
            colors,
            3
        )
    );

    const material =
        new THREE.PointsMaterial({
            size: 0.07,
            sizeAttenuation: true,
            vertexColors: true,
            transparent: true,
            opacity: 0,
            depthWrite: false,
            depthTest: true,
            fog: true,
            toneMapped: false,
            blending:
                THREE.AdditiveBlending
        });

    const points =
        new THREE.Points(
            geometry,
            material
        );

    points.name =
        'ambient-fireflies';
    points.visible = false;
    points.frustumCulled = false;

    return {
        points,
        positions,
        states
    };
}

function spawnFirefly(
    lighting,
    player,
    state
) {
    const point =
        findNatureGroundPoint(
            lighting.scene,
            player,
            null,
            3.5,
            16,
            14
        );

    if (!point) {
        state.active = false;
        return false;
    }

    state.active = true;
    state.baseX =
        point.x +
        (
            Math.random() -
            0.5
        ) * 0.9;
    state.baseY =
        point.y +
        0.35 +
        Math.random() * 1.6;
    state.baseZ =
        point.z +
        (
            Math.random() -
            0.5
        ) * 0.9;
    state.age = 0;
    state.lifetime =
        16 +
        Math.random() * 24;
    state.phase =
        Math.random() *
        Math.PI *
        2;
    state.speed =
        0.45 +
        Math.random() * 0.55;

    return true;
}

function updateFireflies(
    lighting,
    player,
    delta
) {
    const system =
        lighting.ambientLife?.fireflies;

    if (!system || !player) {
        return;
    }

    const timeFactor =
        getFireflyTimeFactor(
            lighting.time
        );

    const weatherFactor =
        lighting.weather === 'thunder'
            ? 0
            : lighting.weather === 'rain'
                ? 0.16
                : 1;

    const visibility =
        timeFactor *
        weatherFactor;

    system.points.visible =
        visibility > 0.015;

    system.points.material.opacity =
        visibility *
        (
            0.52 +
            Math.sin(
                lighting.ambienceTime * 2.1
            ) * 0.08
        );

    if (!system.points.visible) {
        return;
    }

    const playerX =
        player.position.x;
    const playerZ =
        player.position.z;

    for (
        let index = 0;
        index < system.states.length;
        index++
    ) {
        const state =
            system.states[index];

        const dx =
            state.baseX - playerX;
        const dz =
            state.baseZ - playerZ;

        if (
            !state.active ||
            state.age >=
                state.lifetime ||
            dx * dx + dz * dz >
                22 * 22
        ) {
            spawnFirefly(
                lighting,
                player,
                state
            );
        }

        const arrayIndex =
            index * 3;

        if (!state.active) {
            system.positions[
                arrayIndex + 1
            ] = -9999;
            continue;
        }

        state.age += delta;

        const phase =
            state.phase +
            state.age *
                state.speed;

        system.positions[
            arrayIndex
        ] =
            state.baseX +
            Math.sin(
                phase * 1.17
            ) * 0.34 +
            Math.sin(
                phase * 0.43
            ) * 0.12;

        system.positions[
            arrayIndex + 1
        ] =
            state.baseY +
            Math.sin(
                phase * 1.83
            ) * 0.24 +
            Math.cos(
                phase * 0.61
            ) * 0.09;

        system.positions[
            arrayIndex + 2
        ] =
            state.baseZ +
            Math.cos(
                phase * 1.05
            ) * 0.32;
    }

    system.points.geometry
        .attributes
        .position
        .needsUpdate = true;
}

function getDayLeafTimeFactor(time) {
    if (time >= 0.52) return 0;

    return (
        smoothstep(0.018, 0.075, time) *
        (1 - smoothstep(0.43, 0.515, time))
    );
}

function findLeafCanopyPoint(scene, player, minDistance = 2.8, maxDistance = 20, attempts = 14) {
    if (!player) return null;

    for (let attempt = 0; attempt < attempts; attempt++) {
        const angle = Math.random() * Math.PI * 2;
        const distance = minDistance + Math.random() * Math.max(0, maxDistance - minDistance);
        const centerX = Math.round(player.position.x + Math.cos(angle) * distance);
        const centerZ = Math.round(player.position.z + Math.sin(angle) * distance);
        const profile = getTerrainProfile(centerX, centerZ);
        const biomeId = profile?.biome?.id || '';

        if (!profile || profile.hasSurfaceWater || !DAY_LEAF_BIOMES.has(biomeId)) {
            continue;
        }

        const baseY = Math.round(profile.height + 1);
        const radius = attempt < 7 ? 2 : 3;

        for (let y = baseY + 1; y <= baseY + 10; y++) {
            for (let dx = -radius; dx <= radius; dx++) {
                for (let dz = -radius; dz <= radius; dz++) {
                    const block = getAmbientBlock(scene, centerX + dx, y, centerZ + dz);
                    const type = String(block?.userData?.blockType || '').toLowerCase();
                    if (!type.includes('leaves')) continue;

                    return {
                        x: centerX + dx,
                        y,
                        z: centerZ + dz,
                        groundY: profile.height + 1.02,
                        profile,
                        canopy: true
                    };
                }
            }
        }
    }

    // A small fallback keeps the world from becoming completely static in
    // sparse groves, but actual tree canopies remain strongly preferred.
    const fallback = findNatureGroundPoint(
        scene,
        player,
        DAY_LEAF_BIOMES,
        minDistance,
        maxDistance,
        10
    );

    if (!fallback || Math.random() > 0.42) return null;

    return {
        ...fallback,
        y: fallback.y + 2.1 + Math.random() * 1.6,
        groundY: fallback.y,
        canopy: false
    };
}

function createDayLeafMoteSystem() {
    const count = 28;
    const group = new THREE.Group();
    group.name = 'ambient-day-leaf-motes';
    group.visible = false;
    group.frustumCulled = false;

    const leafTexture = ambientLifeTextureLoader.load('/textures/block/bamboo_large_leaves.png');
    leafTexture.colorSpace = THREE.SRGBColorSpace;
    leafTexture.magFilter = THREE.NearestFilter;
    leafTexture.minFilter = THREE.NearestFilter;
    leafTexture.generateMipmaps = false;

    const palette = [
        0xffffff,
        0xe5ffd5,
        0xd7f6c7,
        0xf1ffdf,
        0xcfe9c0,
        0xe9f8d2
    ];

    const states = [];

    for (let index = 0; index < count; index++) {
        const material = new THREE.SpriteMaterial({
            map: leafTexture,
            color: palette[index % palette.length],
            transparent: true,
            opacity: 0,
            alphaTest: 0.18,
            depthWrite: false,
            depthTest: true,
            sizeAttenuation: true
        });

        const sprite = new THREE.Sprite(material);
        sprite.visible = false;
        sprite.renderOrder = 2;
        group.add(sprite);

        states.push({
            sprite,
            active: false,
            baseX: 0,
            baseY: 0,
            baseZ: 0,
            groundY: 0,
            age: 0,
            lifetime: 0,
            phase: Math.random() * Math.PI * 2,
            flutterSpeed: 1.1 + Math.random() * 1.5,
            orbit: 0.18 + Math.random() * 0.5,
            driftX: 0,
            driftZ: 0,
            fallSpeed: 0,
            spin: (Math.random() - 0.5) * 2.8,
            size: 0.2,
            canopy: false,
            nextSpawnAt: Math.random() * 2.2
        });
    }

    return {
        group,
        states,
        texture: leafTexture
    };
}

function spawnDayLeafMote(lighting, player, state) {
    const point = findLeafCanopyPoint(
        lighting.scene,
        player,
        2.6,
        21,
        14
    );

    if (!point) {
        state.active = false;
        state.sprite.visible = false;
        state.nextSpawnAt =
            lighting.ambienceTime +
            0.8 +
            Math.random() * 1.8;
        return false;
    }

    state.active = true;
    state.nextSpawnAt = 0;
    state.canopy = Boolean(point.canopy);
    state.baseX = point.x + (Math.random() - 0.5) * (state.canopy ? 2.6 : 1.2);
    state.baseY = point.y + (Math.random() - 0.42) * (state.canopy ? 2.4 : 1.2);
    state.baseZ = point.z + (Math.random() - 0.5) * (state.canopy ? 2.6 : 1.2);
    state.groundY = Number(point.groundY) || (point.profile?.height + 1.02) || (state.baseY - 2);
    state.age = 0;
    state.lifetime = 8.5 + Math.random() * 12;
    state.phase = Math.random() * Math.PI * 2;
    state.flutterSpeed = 1.15 + Math.random() * 1.75;
    state.orbit = 0.2 + Math.random() * 0.55;
    state.fallSpeed = 0.025 + Math.random() * 0.07;
    state.spin = (Math.random() < 0.5 ? -1 : 1) * (0.55 + Math.random() * 2.2);
    state.size = 0.19 + Math.random() * 0.19;

    const windHeading = lighting.ambienceTime * 0.055 + state.phase * 0.31;
    const drift = 0.055 + Math.random() * 0.11;
    state.driftX = Math.cos(windHeading) * drift;
    state.driftZ = Math.sin(windHeading) * drift;

    state.sprite.visible = true;
    state.sprite.material.opacity = 0;
    state.sprite.material.rotation = state.phase;
    state.sprite.scale.set(state.size * 1.35, state.size * 0.78, 1);
    state.sprite.position.set(state.baseX, state.baseY, state.baseZ);
    return true;
}

function updateDayLeafMotes(lighting, player, delta) {
    const system = lighting.ambientLife?.dayLeafMotes;
    if (!system || !player) return;

    const timeFactor = getDayLeafTimeFactor(lighting.time);
    const weatherFactor = lighting.weather === 'thunder'
        ? 0.03
        : lighting.weather === 'rain'
            ? 0.22
            : 1;
    const visibility = timeFactor * weatherFactor;

    system.group.visible = visibility > 0.015;

    if (!system.group.visible) {
        for (const state of system.states) {
            state.sprite.material.opacity = 0;
        }
        return;
    }

    for (const state of system.states) {
        const dx = state.baseX - player.position.x;
        const dz = state.baseZ - player.position.z;

        const needsRespawn =
            !state.active ||
            state.age >= state.lifetime ||
            state.baseY <= state.groundY + 0.12 ||
            dx * dx + dz * dz > 27 * 27;

        if (
            needsRespawn &&
            lighting.ambienceTime >= (state.nextSpawnAt || 0)
        ) {
            spawnDayLeafMote(lighting, player, state);
        }

        if (!state.active) continue;

        state.age += delta;

        const gustWave = Math.sin(lighting.ambienceTime * 0.72 + state.phase * 1.7);
        const gust = Math.max(0, gustWave) * 0.065;
        const gustAngle = lighting.ambienceTime * 0.045 + state.phase * 0.21;

        state.baseX += (state.driftX + Math.cos(gustAngle) * gust) * delta;
        state.baseZ += (state.driftZ + Math.sin(gustAngle) * gust) * delta;
        state.baseY -= state.fallSpeed * delta;

        const phase = state.phase + state.age * state.flutterSpeed;
        const swoop = Math.sin(phase * 0.58) * state.orbit;
        const flutter = Math.sin(phase * 2.35) * 0.12;

        state.sprite.position.set(
            state.baseX + Math.sin(phase * 0.93) * state.orbit + Math.sin(phase * 0.31) * 0.16,
            state.baseY + flutter + Math.cos(phase * 0.47) * 0.08,
            state.baseZ + Math.cos(phase * 0.86) * state.orbit + swoop * 0.28
        );

        state.sprite.material.rotation += (
            state.spin + Math.sin(phase * 1.7) * 0.7
        ) * delta;

        const stretch = 1 + Math.sin(phase * 2.1) * 0.16;
        state.sprite.scale.set(
            state.size * 1.35 * stretch,
            state.size * 0.78 / Math.max(0.72, stretch),
            1
        );

        const fadeIn = smoothstep(0, 0.55, state.age);
        const fadeOut = 1 - smoothstep(
            Math.max(0, state.lifetime - 1.6),
            state.lifetime,
            state.age
        );
        state.sprite.material.opacity = visibility * fadeIn * fadeOut * (state.canopy ? 0.9 : 0.56);
    }
}

function createFallingLeafSystem() {
    const count = 16;
    const positions =
        new Float32Array(
            count * 3
        );
    const colors =
        new Float32Array(
            count * 3
        );
    const states = [];

    const palette = [
        new THREE.Color(0x6c8f3d),
        new THREE.Color(0x8b9b45),
        new THREE.Color(0x9a7740),
        new THREE.Color(0x6f7d36)
    ];

    for (
        let index = 0;
        index < count;
        index++
    ) {
        positions[
            index * 3 + 1
        ] = -9999;

        const color =
            palette[
                index % palette.length
            ];

        colors[
            index * 3
        ] = color.r;
        colors[
            index * 3 + 1
        ] = color.g;
        colors[
            index * 3 + 2
        ] = color.b;

        states.push({
            active: false,
            x: 0,
            y: 0,
            z: 0,
            vx: 0,
            vz: 0,
            fallSpeed: 0,
            phase: 0,
            floorY: 0
        });
    }

    const geometry =
        new THREE.BufferGeometry();

    geometry.setAttribute(
        'position',
        new THREE.BufferAttribute(
            positions,
            3
        )
    );

    geometry.setAttribute(
        'color',
        new THREE.BufferAttribute(
            colors,
            3
        )
    );

    const material =
        new THREE.PointsMaterial({
            size: 0.055,
            sizeAttenuation: true,
            vertexColors: true,
            transparent: true,
            opacity: 0.58,
            depthWrite: false,
            depthTest: true,
            fog: true
        });

    const points =
        new THREE.Points(
            geometry,
            material
        );

    points.name =
        'ambient-falling-leaves';
    points.frustumCulled = false;

    return {
        points,
        positions,
        colors,
        states,
        spawnTimer:
            0.8 +
            Math.random() * 1.4
    };
}

function findLeafSource(
    lighting,
    player
) {
    const scene =
        lighting.scene;
    const blockMap =
        scene?.userData?.blockMap;

    if (!blockMap || !player) {
        return null;
    }

    for (
        let attempt = 0;
        attempt < 14;
        attempt++
    ) {
        const angle =
            Math.random() *
            Math.PI *
            2;
        const distance =
            4 +
            Math.random() * 16;
        const x =
            Math.round(
                player.position.x +
                Math.cos(angle) *
                    distance
            );
        const z =
            Math.round(
                player.position.z +
                Math.sin(angle) *
                    distance
            );
        const profile =
            getTerrainProfile(
                x,
                z
            );

        for (
            let y =
                profile.height + 13;
            y >=
                profile.height + 2;
            y--
        ) {
            const block =
                blockMap.get(
                    `${x},${y},${z}`
                );
            const blockType =
                block?.userData
                    ?.blockType || '';

            if (
                blockType.includes(
                    'leaves'
                )
            ) {
                return {
                    x:
                        x +
                        (
                            Math.random() -
                            0.5
                        ) * 0.75,
                    y:
                        y -
                        0.1,
                    z:
                        z +
                        (
                            Math.random() -
                            0.5
                        ) * 0.75,
                    floorY:
                        profile.height +
                        0.55
                };
            }
        }
    }

    return null;
}

function spawnFallingLeaf(
    lighting,
    player
) {
    const system =
        lighting.ambientLife
            ?.fallingLeaves;

    if (!system) {
        return;
    }

    const state =
        system.states.find(
            entry =>
                !entry.active
        );

    if (!state) {
        return;
    }

    const source =
        findLeafSource(
            lighting,
            player
        );

    if (!source) {
        return;
    }

    state.active = true;
    state.x = source.x;
    state.y = source.y;
    state.z = source.z;
    state.floorY = source.floorY;
    state.vx =
        0.04 +
        Math.random() * 0.09;
    state.vz =
        (
            Math.random() -
            0.5
        ) * 0.09;
    state.fallSpeed =
        0.38 +
        Math.random() * 0.32;
    state.phase =
        Math.random() *
        Math.PI *
        2;
}

function updateFallingLeaves(
    lighting,
    player,
    delta
) {
    const system =
        lighting.ambientLife
            ?.fallingLeaves;

    if (!system || !player) {
        return;
    }

    const canSpawn =
        lighting.windEnabled !== false &&
        lighting.weather !== 'thunder';

    system.spawnTimer -= delta;

    if (
        canSpawn &&
        system.spawnTimer <= 0
    ) {
        spawnFallingLeaf(
            lighting,
            player
        );

        system.spawnTimer =
            0.9 +
            Math.random() * 1.8;
    }

    system.points.material.opacity =
        lighting.weather === 'rain'
            ? 0.38
            : 0.56;

    let anyVisible = false;

    for (
        let index = 0;
        index < system.states.length;
        index++
    ) {
        const state =
            system.states[index];
        const arrayIndex =
            index * 3;

        if (!state.active) {
            system.positions[
                arrayIndex + 1
            ] = -9999;
            continue;
        }

        anyVisible = true;
        state.phase +=
            delta * 2.0;
        state.x +=
            state.vx * delta +
            Math.sin(
                state.phase
            ) *
            0.035 *
            delta;
        state.z +=
            state.vz * delta +
            Math.cos(
                state.phase * 0.73
            ) *
            0.025 *
            delta;
        state.y -=
            state.fallSpeed *
            delta;

        if (
            state.y <=
                state.floorY ||
            isAmbientHardSolid(
                lighting.scene,
                state.x,
                state.y - 0.1,
                state.z
            ) ||
            (
                state.x -
                player.position.x
            ) ** 2 +
            (
                state.z -
                player.position.z
            ) ** 2 >
                25 * 25
        ) {
            state.active = false;
            system.positions[
                arrayIndex + 1
            ] = -9999;
            continue;
        }

        system.positions[
            arrayIndex
        ] = state.x;
        system.positions[
            arrayIndex + 1
        ] = state.y;
        system.positions[
            arrayIndex + 2
        ] = state.z;
    }

    system.points.visible =
        anyVisible;

    system.points.geometry
        .attributes
        .position
        .needsUpdate = true;
}

function createBirdGeometry() {
    const geometry =
        new THREE.BufferGeometry();

    geometry.setAttribute(
        'position',
        new THREE.BufferAttribute(
            new Float32Array([
                0, 0, 0,
                -0.52, 0, -0.07,
                -0.08, 0, 0.18,

                0, 0, 0,
                0.52, 0, -0.07,
                0.08, 0, 0.18
            ]),
            3
        )
    );

    return geometry;
}

function createBirdSystem() {
    const group =
        new THREE.Group();
    const material =
        new THREE.MeshBasicMaterial({
            color: 0x25303a,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.5,
            depthWrite: false,
            depthTest: true,
            fog: true
        });

    const birds = [];
    const formation = [
        { side: 0, forward: 0, y: 0 },
        { side: -1.2, forward: -1.0, y: -0.25 },
        { side: 1.25, forward: -1.55, y: 0.18 }
    ];

    for (
        let index = 0;
        index < formation.length;
        index++
    ) {
        const mesh =
            new THREE.Mesh(
                createBirdGeometry(),
                material
            );

        mesh.frustumCulled = false;
        mesh.visible = false;
        mesh.scale.setScalar(
            0.72 +
            index * 0.04
        );
        group.add(mesh);

        birds.push({
            mesh,
            formation:
                formation[index],
            phase:
                Math.random() *
                Math.PI *
                2
        });
    }

    group.name =
        'ambient-birds';
    group.visible = false;

    return {
        group,
        material,
        birds,
        active: false,
        timer:
            24 +
            Math.random() * 38,
        age: 0,
        duration: 0,
        startX: 0,
        startZ: 0,
        dirX: 1,
        dirZ: 0,
        sideX: 0,
        sideZ: 1,
        baseY: 0,
        speed: 0
    };
}

function spawnBirdFlock(
    lighting,
    player
) {
    const system =
        lighting.ambientLife?.birds;

    if (!system || !player) {
        return;
    }

    const heading =
        Math.random() *
        Math.PI *
        2;
    const dirX =
        Math.cos(heading);
    const dirZ =
        Math.sin(heading);
    const sideX =
        -dirZ;
    const sideZ =
        dirX;
    const lateral =
        (
            Math.random() -
            0.5
        ) * 24;

    const startX =
        player.position.x -
        dirX * 54 +
        sideX * lateral;
    const startZ =
        player.position.z -
        dirZ * 54 +
        sideZ * lateral;
    const endX =
        startX +
        dirX * 108;
    const endZ =
        startZ +
        dirZ * 108;

    const heightA =
        getTerrainProfile(
            Math.round(startX),
            Math.round(startZ)
        ).height;
    const heightB =
        getTerrainProfile(
            Math.round(player.position.x),
            Math.round(player.position.z)
        ).height;
    const heightC =
        getTerrainProfile(
            Math.round(endX),
            Math.round(endZ)
        ).height;

    system.active = true;
    system.age = 0;
    system.startX = startX;
    system.startZ = startZ;
    system.dirX = dirX;
    system.dirZ = dirZ;
    system.sideX = sideX;
    system.sideZ = sideZ;
    system.speed =
        6.2 +
        Math.random() * 1.8;
    system.duration =
        108 /
        system.speed;
    system.baseY =
        Math.max(
            player.position.y + 24,
            heightA + 21,
            heightB + 21,
            heightC + 21
        ) +
        Math.random() * 6;
    system.group.visible = true;

    const rotationY =
        Math.atan2(
            dirX,
            dirZ
        );

    for (const bird of system.birds) {
        bird.mesh.visible = true;
        bird.mesh.rotation.y =
            rotationY;
    }
}

function stopBirdFlock(system) {
    system.active = false;
    system.group.visible = false;
    system.timer =
        32 +
        Math.random() * 54;

    for (const bird of system.birds) {
        bird.mesh.visible = false;
    }
}

function updateBirds(
    lighting,
    player,
    delta
) {
    const system =
        lighting.ambientLife?.birds;

    if (!system || !player) {
        return;
    }

    const suitableTime =
        lighting.daylight > 0.32 &&
        lighting.time < 0.53;
    const suitableWeather =
        lighting.weather === 'clear';

    if (!system.active) {
        if (
            suitableTime &&
            suitableWeather
        ) {
            system.timer -= delta;

            if (system.timer <= 0) {
                spawnBirdFlock(
                    lighting,
                    player
                );
            }
        }

        return;
    }

    if (
        !suitableWeather ||
        lighting.daylight < 0.16
    ) {
        stopBirdFlock(
            system
        );
        return;
    }

    system.age += delta;

    if (
        system.age >=
        system.duration
    ) {
        stopBirdFlock(
            system
        );
        return;
    }

    system.material.opacity =
        THREE.MathUtils.lerp(
            0.38,
            0.55,
            lighting.daylight
        );

    for (
        let index = 0;
        index < system.birds.length;
        index++
    ) {
        const bird =
            system.birds[index];
        const formation =
            bird.formation;
        const distance =
            system.age *
                system.speed +
            formation.forward;

        bird.mesh.position.set(
            system.startX +
                system.dirX * distance +
                system.sideX *
                    formation.side,
            system.baseY +
                formation.y +
                Math.sin(
                    system.age * 0.72 +
                    bird.phase
                ) * 0.32,
            system.startZ +
                system.dirZ * distance +
                system.sideZ *
                    formation.side
        );

        const attribute =
            bird.mesh.geometry
                .attributes
                .position;
        const flap =
            Math.sin(
                lighting.ambienceTime *
                    6.7 +
                bird.phase
            ) * 0.13;

        attribute.setY(
            1,
            flap
        );
        attribute.setY(
            2,
            flap * 0.25
        );
        attribute.setY(
            4,
            flap
        );
        attribute.setY(
            5,
            flap * 0.25
        );
        attribute.needsUpdate = true;
    }
}

function createButterflySystem() {
    const group =
        new THREE.Group();
    const items = [];
    const colors = [
        0xf5d86e,
        0xe7a66d,
        0x8db7d9,
        0xd9a5d8,
        0xa8cf76
    ];
    const bodyMaterial =
        new THREE.MeshBasicMaterial({
            color: 0x3e342b,
            transparent: true,
            opacity: 0.7,
            depthWrite: false,
            depthTest: true,
            fog: true
        });
    const bodyGeometry =
        new THREE.BoxGeometry(
            0.025,
            0.025,
            0.12
        );

    for (
        let index = 0;
        index < 5;
        index++
    ) {
        const itemGroup =
            new THREE.Group();
        const wingMaterial =
            new THREE.MeshBasicMaterial({
                color:
                    colors[index],
                side:
                    THREE.DoubleSide,
                transparent: true,
                opacity: 0.68,
                depthWrite: false,
                depthTest: true,
                fog: true
            });
        const wingGeometry =
            new THREE.PlaneGeometry(
                0.14,
                0.09
            );
        const left =
            new THREE.Mesh(
                wingGeometry,
                wingMaterial
            );
        const right =
            new THREE.Mesh(
                wingGeometry,
                wingMaterial
            );
        const body =
            new THREE.Mesh(
                bodyGeometry,
                bodyMaterial
            );

        left.position.x = -0.055;
        right.position.x = 0.055;
        left.rotation.x =
            -Math.PI / 2;
        right.rotation.x =
            -Math.PI / 2;

        itemGroup.add(
            left,
            right,
            body
        );
        itemGroup.visible = false;
        itemGroup.frustumCulled = false;
        group.add(itemGroup);

        items.push({
            group: itemGroup,
            left,
            right,
            wingMaterial,
            active: false,
            x: 0,
            y: 0,
            z: 0,
            targetY: 0,
            heading: 0,
            speed: 0,
            age: 0,
            lifetime: 0,
            phase:
                Math.random() *
                Math.PI *
                2,
            groundTimer: 0
        });
    }

    group.name =
        'ambient-butterflies';

    return {
        group,
        items
    };
}

function spawnButterfly(
    lighting,
    player,
    item
) {
    const point =
        findNatureGroundPoint(
            lighting.scene,
            player,
            BUTTERFLY_BIOMES,
            2.8,
            13,
            12
        );

    if (!point) {
        item.active = false;
        item.group.visible = false;
        return false;
    }

    item.active = true;
    item.x = point.x;
    item.z = point.z;
    item.targetY =
        point.y +
        0.45 +
        Math.random() * 0.65;
    item.y = item.targetY;
    item.heading =
        Math.random() *
        Math.PI *
        2;
    item.speed =
        0.18 +
        Math.random() * 0.22;
    item.age = 0;
    item.lifetime =
        18 +
        Math.random() * 24;
    item.phase =
        Math.random() *
        Math.PI *
        2;
    item.groundTimer = 0;
    item.group.visible = true;

    return true;
}

function updateButterflies(
    lighting,
    player,
    delta
) {
    const system =
        lighting.ambientLife
            ?.butterflies;

    if (!system || !player) {
        return;
    }

    const timeFactor =
        getButterflyTimeFactor(
            lighting.time
        );
    const weatherFactor =
        lighting.weather === 'clear'
            ? 1
            : 0;
    const visibility =
        timeFactor *
        weatherFactor;

    system.group.visible =
        visibility > 0.02;

    if (!system.group.visible) {
        for (const item of system.items) {
            item.group.visible = false;
        }
        return;
    }

    for (const item of system.items) {
        const dx =
            item.x -
            player.position.x;
        const dz =
            item.z -
            player.position.z;

        if (
            !item.active ||
            item.age >=
                item.lifetime ||
            dx * dx + dz * dz >
                18 * 18
        ) {
            spawnButterfly(
                lighting,
                player,
                item
            );
        }

        if (!item.active) {
            continue;
        }

        item.group.visible = true;
        item.wingMaterial.opacity =
            visibility * 0.68;
        item.age += delta;

        item.heading +=
            Math.sin(
                lighting.ambienceTime *
                    0.75 +
                item.phase
            ) *
            delta * 0.48;

        const nextX =
            item.x +
            Math.cos(
                item.heading
            ) *
            item.speed *
            delta;
        const nextZ =
            item.z +
            Math.sin(
                item.heading
            ) *
            item.speed *
            delta;

        if (
            isAmbientHardSolid(
                lighting.scene,
                nextX,
                item.y,
                nextZ
            )
        ) {
            item.heading +=
                Math.PI *
                (
                    0.72 +
                    Math.random() * 0.3
                );
        }
        else {
            item.x = nextX;
            item.z = nextZ;
        }

        item.groundTimer -= delta;

        if (
            item.groundTimer <= 0
        ) {
            item.groundTimer =
                1.0 +
                Math.random() * 0.7;

            const profile =
                getTerrainProfile(
                    Math.round(
                        item.x
                    ),
                    Math.round(
                        item.z
                    )
                );

            if (
                !BUTTERFLY_BIOMES.has(
                    profile?.biome?.id
                ) ||
                profile?.hasSurfaceWater
            ) {
                item.heading +=
                    Math.PI * 0.8;
            }
            else {
                item.targetY =
                    profile.height +
                    1.42 +
                    Math.sin(
                        item.phase +
                        item.age * 1.2
                    ) * 0.18;
            }
        }

        item.y =
            THREE.MathUtils.lerp(
                item.y,
                item.targetY,
                1 -
                Math.exp(
                    -delta * 2.8
                )
            );

        item.group.position.set(
            item.x,
            item.y +
                Math.sin(
                    item.age * 2.4 +
                    item.phase
                ) * 0.08,
            item.z
        );
        item.group.rotation.y =
            Math.atan2(
                Math.cos(
                    item.heading
                ),
                Math.sin(
                    item.heading
                )
            );

        const flap =
            Math.sin(
                lighting.ambienceTime *
                    13.5 +
                item.phase
            );

        item.left.rotation.z =
            0.12 +
            flap * 0.58;
        item.right.rotation.z =
            -0.12 -
            flap * 0.58;
    }
}

function createAmbientLife(scene) {
    const fireflies =
        createFireflySystem();
    const dayLeafMotes =
        createDayLeafMoteSystem();
    const fallingLeaves =
        createFallingLeafSystem();
    const birds =
        createBirdSystem();
    const butterflies =
        createButterflySystem();

    scene.add(
        fireflies.points,
        dayLeafMotes.group,
        fallingLeaves.points,
        birds.group,
        butterflies.group
    );

    return {
        fireflies,
        dayLeafMotes,
        fallingLeaves,
        birds,
        butterflies
    };
}

function updateAmbientLife(
    lighting,
    player,
    delta
) {
    if (!lighting?.ambientLife) {
        return;
    }

    lighting.ambienceTime +=
        delta;

    updateFireflies(
        lighting,
        player,
        delta
    );

    updateDayLeafMotes(
        lighting,
        player,
        delta
    );

    updateFallingLeaves(
        lighting,
        player,
        delta
    );

    updateBirds(
        lighting,
        player,
        delta
    );

    updateButterflies(
        lighting,
        player,
        delta
    );
}

function createLocalLightPool(
    scene
) {

    const lights =
        [];

    for (
        let index = 0;
        index <
            MAX_LOCAL_LIGHTS;
        index++
    ) {

        const light =
            new THREE.PointLight(

                0xffa456,

                0,

                17,

                1.15

            );

        light.visible =
            true;

        light.castShadow =
            false;

        scene.add(
            light
        );

        lights.push(
            light
        );

    }

    return lights;

}

function getLocalLightDefinition(
    blockType
) {

    const type =
        String(
            blockType ||
            ''
        ).toLowerCase();

    // O renderer usa PointLight (queda euclidiana), enquanto o Minecraft
    // propaga block-light em passos pela grade. Mantemos os níveis vanilla
    // como fonte de verdade e os convertemos para alcance/intensidade visual.
    function fromLevel(
        level,
        color,
        intensityScale = 1
    ) {

        const safeLevel =
            THREE.MathUtils.clamp(
                Number(level) || 0,
                1,
                15
            );

        return {

            color,

            intensity:
                (
                    1.15 +
                    safeLevel * 0.34
                ) *
                intensityScale,

            // Um bloco com nível N ilumina positivamente até N - 1 blocos
            // no vanilla. Um pequeno excedente compensa a queda suave do
            // PointLight sem transformar cavernas inteiras em luz ambiente.
            distance:
                safeLevel +
                0.75,

            decay:
                1.03

        };

    }

    if (
        type === 'redstone_torch_off'
    ) {

        return null;

    }

    if (
        type === 'soul_torch' ||
        type === 'soul_lantern' ||
        type === 'soul_campfire_fire' ||
        type === 'soul_campfire_log_lit'
    ) {

        return fromLevel(
            10,
            0x67dce7,
            1.02
        );

    }

    if (
        type === 'redstone_torch'
    ) {

        return fromLevel(
            7,
            0xe36b55,
            0.96
        );

    }

    if (
        type === 'copper_torch'
    ) {

        return fromLevel(
            14,
            0xa8c796,
            1.04
        );

    }

    if (
        type === 'torch'
    ) {

        return fromLevel(
            14,
            0xffa347,
            1.06
        );

    }

    if (
        type === 'copper_lantern' ||
        type === 'exposed_copper_lantern' ||
        type === 'weathered_copper_lantern' ||
        type === 'oxidized_copper_lantern'
    ) {

        return fromLevel(
            15,
            0xa3c28c,
            1.05
        );

    }

    if (
        type === 'lantern' ||
        type === 'jack_o_lantern'
    ) {

        return fromLevel(
            15,
            0xffa64c,
            1.08
        );

    }

    if (
        type === 'sea_lantern'
    ) {

        return fromLevel(
            15,
            0xdcefe7,
            1.03
        );

    }

    if (
        type === 'campfire_fire' ||
        type === 'campfire_log_lit'
    ) {

        return fromLevel(
            15,
            0xff8c38,
            1.10
        );

    }

    if (
        type === 'glowstone' ||
        type === 'shroomlight' ||
        type === 'beacon' ||
        type.endsWith('_froglight') ||
        type === 'redstone_lamp_on'
    ) {

        return fromLevel(
            15,
            type.endsWith('_froglight')
                ? 0xffe7c2
                : 0xffc978,
            1.04
        );

    }

    if (
        type === 'lava_flow' ||
        type === 'lava_still'
    ) {

        return fromLevel(
            15,
            0xff6428,
            1.06
        );

    }

    if (
        type === 'end_rod' ||
        type === 'cave_vines_lit' ||
        type === 'cave_vines_plant_lit'
    ) {

        return fromLevel(
            14,
            0xffefd2,
            1.0
        );

    }

    if (
        type === 'furnace_front_on' ||
        type === 'blast_furnace_front_on' ||
        type === 'smoker_front_on'
    ) {

        return fromLevel(
            13,
            0xff9b45,
            1.02
        );

    }

    if (
        type === 'copper_bulb_lit' ||
        type === 'copper_bulb_lit_powered'
    ) {

        return fromLevel(
            15,
            0xffb55f,
            1.04
        );

    }

    if (
        type === 'exposed_copper_bulb_lit' ||
        type === 'exposed_copper_bulb_lit_powered'
    ) {

        return fromLevel(
            12,
            0xffb56d,
            1.02
        );

    }

    if (
        type === 'weathered_copper_bulb_lit' ||
        type === 'weathered_copper_bulb_lit_powered'
    ) {

        return fromLevel(
            8,
            0xe0bb79,
            1.0
        );

    }

    if (
        type === 'oxidized_copper_bulb_lit' ||
        type === 'oxidized_copper_bulb_lit_powered'
    ) {

        return fromLevel(
            4,
            0xa7c897,
            0.96
        );

    }

    if (
        type === 'crying_obsidian'
    ) {

        return fromLevel(
            10,
            0x9e5cff,
            0.86
        );

    }

    if (
        type === 'magma'
    ) {

        return fromLevel(
            3,
            0xff6b2c,
            0.88
        );

    }

    if (
        type === 'candle_lit' ||
        type.endsWith('_candle_lit')
    ) {

        // O registry representa uma vela por bloco; no Minecraft uma vela
        // acesa emite nível 3 (grupos de velas aumentam o nível).
        return fromLevel(
            3,
            0xffc67a,
            0.94
        );

    }

    return null;

}

function refreshLocalLights(
    lighting,
    scene,
    player
) {

    const blockMap =
        scene.userData
            .blockMap;

    if (
        !blockMap ||
        !player
    ) {

        return;

    }

    const px =
        Math.round(
            player.position.x
        );

    const py =
        Math.round(
            player.position.y +
            1
        );

    const pz =
        Math.round(
            player.position.z
        );

    const scanKey =
        `${px},${py},${pz}`;

    if (
        lighting.localLightScanKey ===
        scanKey
    ) {

        lighting.localLightSameCellSkips =
            (
                Number(
                    lighting.localLightSameCellSkips
                ) || 0
            ) + 1;

        if (
            lighting.localLightSameCellSkips <
            4
        ) {

            return;

        }

    }

    lighting.localLightScanKey =
        scanKey;

    lighting.localLightSameCellSkips =
        0;

    const found =
        [];

    for (
        let x =
            px -
            LOCAL_LIGHT_RADIUS;

        x <=
            px +
            LOCAL_LIGHT_RADIUS;

        x++
    ) {

        for (
            let z =
                pz -
                LOCAL_LIGHT_RADIUS;

            z <=
                pz +
                LOCAL_LIGHT_RADIUS;

            z++
        ) {

            const dx =
                x -
                px;

            const dz =
                z -
                pz;

            if (
                dx * dx +
                    dz * dz >

                LOCAL_LIGHT_RADIUS *
                    LOCAL_LIGHT_RADIUS
            ) {

                continue;

            }

            for (
                let y =
                    py -
                    LOCAL_LIGHT_VERTICAL_RADIUS;

                y <=
                    py +
                    LOCAL_LIGHT_VERTICAL_RADIUS;

                y++
            ) {

                const block =
                    getBlock(
                        blockMap,
                        x,
                        y,
                        z
                    );

                if (!block) {

                    continue;

                }

                const definition =
                    getLocalLightDefinition(

                        block.userData
                            ?.blockType

                    );

                if (!definition) {

                    continue;

                }

                const dy =
                    y -
                    py;

                found.push({

                    x,

                    y,

                    z,

                    distanceSq:
                        dx * dx +
                        dy * dy +
                        dz * dz,

                    definition

                });

            }

        }

    }

    found.sort(
        (a, b) =>
            a.distanceSq -
            b.distanceSq
    );

    for (
        let index = 0;

        index <
            lighting.localLights
                .length;

        index++
    ) {

        const light =
            lighting.localLights[
                index
            ];

        const source =
            found[
                index
            ];

        if (!source) {

            light.intensity =
                0;

            continue;

        }

        light.color.setHex(
            source.definition
                .color
        );

        light.intensity =
            source.definition
                .intensity;

        light.distance =
            source.definition
                .distance;

        light.decay =
            Number(
                source.definition
                    .decay
            ) || 1.1;

        light.position.set(

            source.x,

            source.y +
                0.12,

            source.z

        );

    }

}

function traceSkyRay(
    blockMap,
    x,
    startY,
    z
) {

    for (
        let offset = 1;

        offset <=
            SKY_SCAN_HEIGHT;

        offset++
    ) {

        const block =
            getBlock(

                blockMap,

                x,

                startY +
                    offset,

                z

            );

        if (!block) {

            continue;

        }

        if (
            isBlockOccluding(

                block.userData
                    ?.blockType

            )
        ) {

            return 0;

        }

    }

    return 1;

}

function calculateSkyExposure(
    scene,
    player
) {

    const blockMap =
        scene.userData
            .blockMap;

    if (
        !blockMap ||
        !player
    ) {

        return 1;

    }

    const x =
        Math.round(
            player.position.x
        );

    const y =
        Math.round(
            player.position.y +
            1.2
        );

    const z =
        Math.round(
            player.position.z
        );

    const samples = [

        [0, 0],

        [1, 0],
        [-1, 0],

        [0, 1],
        [0, -1]

    ];

    let exposure =
        0;

    for (
        const [
            dx,
            dz
        ]
        of samples
    ) {

        exposure +=
            traceSkyRay(

                blockMap,

                x + dx,

                y,

                z + dz

            );

    }

    return (
        exposure /
        samples.length
    );

}

function updateSkyPalette(
    lighting,
    scene,
    sunHeight
) {

    const daylight =
        smoothstep(
            -0.16,
            0.28,
            sunHeight
        );

    const night =
        1 -
        smoothstep(
            -0.30,
            0.08,
            sunHeight
        );

    const twilight =
        1 -
        smoothstep(
            0.06,
            0.55,
            Math.abs(
                sunHeight
            )
        );

    lighting.daylight =
        daylight;

    lighting.nightFactor =
        night;

    const uniforms =
        lighting.sky
            .material
            .uniforms;

    tempColorA
        .copy(
            COLORS.nightZenith
        )
        .lerp(
            COLORS.dayZenith,
            daylight
        );

    tempColorA.lerp(

        COLORS.twilightZenith,

        twilight *
            daylight *
            0.28

    );

    uniforms
        .uZenith
        .value
        .copy(
            tempColorA
        );

    tempColorA
        .copy(
            COLORS.nightHorizon
        )
        .lerp(
            COLORS.dayHorizon,
            daylight
        );

    const isMorning =
        lighting.time <
        0.5;

    tempColorB.copy(

        isMorning
            ? COLORS.sunrise
            : COLORS.sunset

    );

    tempColorA.lerp(

        tempColorB,

        twilight *
            daylight *
            0.78

    );

    uniforms
        .uHorizon
        .value
        .copy(
            tempColorA
        );

    uniforms
        .uGround
        .value
        .copy(
            COLORS.groundSkyNight
        )
        .lerp(
            COLORS.groundSkyDay,
            smoothstep(
                0.02,
                0.92,
                daylight
            )
        );

    uniforms
        .uSunColor
        .value
        .copy(
            COLORS.sunWarm
        );

    uniforms
        .uSunGlow
        .value =
        daylight *
        (
            0.16 +
            twilight *
                0.95
        );

    tempColorA
        .copy(
            COLORS.fogNight
        )
        .lerp(
            COLORS.fogDay,
            daylight
        );

    tempColorA.lerp(

        COLORS.fogTwilight,

        twilight *
            daylight *
            0.55

    );

    if (
        scene.fog?.isFogExp2
    ) {

        scene.fog
            .color
            .copy(
                tempColorA
            );

        scene.fog.density =
            THREE.MathUtils.lerp(

                0.0084,

                0.0063,

                daylight

            );

    }

    if (
        scene.background
            ?.isColor
    ) {

        scene.background
            .copy(
                tempColorA
            );

    }

    return {

        daylight,

        night,

        twilight

    };

}

export function createLighting(
    scene,
    blocks,
    renderer = null
) {

    const sky =
        createSkyDome();

    scene.add(
        sky
    );

    scene.background =
        new THREE.Color(
            0x7ca8cf
        );

    scene.fog =
        new THREE.FogExp2(
            0xaecde3,
            0.0068
        );

    const hemisphere =
        new THREE.HemisphereLight(

            0xc9e6ff,

            0x34402d,

            1.25

        );

    scene.add(
        hemisphere
    );

    const ambient =
        new THREE.AmbientLight(

            0xffffff,

            0.18

        );

    scene.add(
        ambient
    );

    const sun =
        new THREE.DirectionalLight(

            0xffefd2,

            2.8

        );

    sun.castShadow =
        true;

    sun.shadow
        .mapSize
        .set(
            1024,
            1024
        );

    sun.shadow.camera.left =
        -44;

    sun.shadow.camera.right =
        44;

    sun.shadow.camera.top =
        44;

    sun.shadow.camera.bottom =
        -44;

    sun.shadow.camera.near =
        1;

    sun.shadow.camera.far =
        190;

    sun.shadow.bias =
        -0.00035;

    sun.shadow.normalBias =
        0.025;

    scene.add(
        sun
    );

    scene.add(
        sun.target
    );

    const moonLight =
        new THREE.DirectionalLight(

            COLORS.moon,

            0.10

        );

    moonLight.castShadow =
        false;

    scene.add(
        moonLight
    );

    scene.add(
        moonLight.target
    );

    const sunDisk =
        createCelestialBody(
            9,
            0xffd48a
        );

    sunDisk.name =
        'sun-disk';

    scene.add(
        sunDisk
    );

    const moonDisk =
        createCelestialBody(
            7,
            0xdce7ff
        );

    moonDisk.name =
        'moon-disk';

    scene.add(
        moonDisk
    );

    const stars =
        createStars();

    scene.add(
        stars
    );

    const cloudSystem =
        createClouds();

    scene.add(
        cloudSystem.mesh
    );

    const rainSystem =
        createRain();

    scene.add(
        rainSystem.points
    );

    const snowSystem =
        createSnow();

    scene.add(
        snowSystem.points
    );

    const ambientLife =
        createAmbientLife(
            scene
        );

    const localLights =
        createLocalLightPool(
            scene
        );

    const lighting = {

        scene,

        blocks,

        renderer,

        sky,

        hemisphere,

        ambient,

        sun,

        moonLight,

        sunDisk,

        moonDisk,

        stars,

        clouds:
            cloudSystem.mesh,

        cloudMaterial:
            cloudSystem.material,

        rain:
            rainSystem.points,

        rainPositions:
            rainSystem.positions,

        snow:
            snowSystem.points,

        snowPositions:
            snowSystem.positions,

        localLights,

        ambientLife,

        ambienceTime:
            0,

        time:
            0.01,

        timeOfDay:
            0.01,

        dayLength:
            DAY_LENGTH_SECONDS,

        dayDuration:
            DAY_DURATION_SECONDS,

        nightDuration:
            NIGHT_DURATION_SECONDS,

        dayCycleEnabled:
            true,

        timeScale:
            1,

        shadows:
            true,

        cloudsEnabled:
            true,

        starsEnabled:
            true,

        rainEnabled:
            false,

        snowEnabled:
            false,

        weatherEnabled:
            true,

        automaticWeather:
            true,

        weather:
            'clear',

        weatherTimer:
            90 +
            Math.random() *
                150,

        weatherBiomeTimer:
            0,

        weatherBiomeType:
            'normal',

        windEnabled:
            true,

        skyExposure:
            1,

        targetSkyExposure:
            1,

        skyExposureTimer:
            0,

        localLightTimer:
            0,

        cloudDriftX:
            0,

        cloudDriftZ:
            0,

        daylight:
            1,

        nightFactor:
            0

    };

    scene.userData.lighting =
        lighting;

    scene.userData.requestLocalLightRefresh =
        () => {
            lighting.localLightTimer =
                LOCAL_LIGHT_REFRESH;
            lighting.localLightScanKey =
                null;
            lighting.localLightSameCellSkips =
                0;
        };

    return lighting;

}

function precipitationHitsBlock(
    lighting,
    points,
    localX,
    previousY,
    currentY,
    localZ
) {

    const blockMap =
        lighting.scene
            ?.userData
            ?.blockMap;

    if (!blockMap) {
        return false;
    }

    const worldX =
        Math.round(
            points.position.x +
            localX
        );

    const worldZ =
        Math.round(
            points.position.z +
            localZ
        );

    const worldTop =
        Math.ceil(
            points.position.y +
            previousY
        );

    const worldBottom =
        Math.floor(
            points.position.y +
            currentY
        );

    for (
        let y = worldTop;
        y >= worldBottom;
        y--
    ) {

        const block =
            getBlock(
                blockMap,
                worldX,
                y,
                worldZ
            );

        if (
            block &&
            isBlockSolid(
                block.userData
                    ?.blockType
            )
        ) {

            return true;

        }

    }

    return false;

}

function respawnPrecipitationParticle(
    positions,
    index,
    isSnow = false
) {

    positions[index] =
        (
            Math.random() -
            0.5
        ) *
        38;

    positions[index + 1] =
        27 +
        Math.random() *
        7;

    positions[index + 2] =
        (
            Math.random() -
            0.5
        ) *
        38;

    if (isSnow) {

        positions[index] +=
            (
                Math.random() -
                0.5
            ) *
            2;

    }

}

function updatePrecipitation(
    lighting,
    player,
    delta,
    type
) {

    if (!player) {
        return;
    }

    const isSnow =
        type ===
        'snow';

    const points =
        isSnow
            ? lighting.snow
            : lighting.rain;

    const positions =
        isSnow
            ? lighting.snowPositions
            : lighting.rainPositions;

    if (
        !points ||
        !points.visible ||
        !positions
    ) {

        return;

    }

    points.position.set(
        player.position.x,
        player.position.y +
            2,
        player.position.z
    );

    for (
        let index = 0;
        index < positions.length;
        index += 3
    ) {

        const previousY =
            positions[
                index + 1
            ];

        const speedNoise =
            0.82 +
            pseudoRandom(
                index *
                    0.37 +
                19
            ) *
            0.36;

        if (isSnow) {

            positions[
                index + 1
            ] -=
                delta *
                3.2 *
                speedNoise;

            positions[index] +=
                delta *
                (
                    0.32 +
                    Math.sin(
                        index *
                            0.19 +
                        lighting.cloudDriftX *
                            0.02
                    ) *
                    0.28
                );

            positions[
                index + 2
            ] +=
                delta *
                0.12;

        }
        else {

            positions[
                index + 1
            ] -=
                delta *
                24 *
                speedNoise;

            positions[index] +=
                delta *
                0.72;

        }

        const hitBlock =
            precipitationHitsBlock(
                lighting,
                points,
                positions[index],
                previousY,
                positions[
                    index + 1
                ],
                positions[
                    index + 2
                ]
            );

        if (
            hitBlock ||
            positions[
                index + 1
            ] <
                -6 ||
            Math.abs(
                positions[index]
            ) >
                23 ||
            Math.abs(
                positions[
                    index + 2
                ]
            ) >
                23
        ) {

            respawnPrecipitationParticle(
                positions,
                index,
                isSnow
            );

        }

    }

    points.geometry
        .attributes
        .position
        .needsUpdate =
        true;

}

function getWeatherBiomeType(
    player
) {

    if (!player) {
        return 'normal';
    }

    const profile =
        getTerrainProfile(
            Math.round(
                player.position.x
            ),
            Math.round(
                player.position.z
            )
        );

    const biomeId =
        profile
            ?.biome
            ?.id ||
        '';

    const dryBiomes =
        new Set([
            'desert',
            'badlands',
            'savanna'
        ]);

    if (
        dryBiomes.has(
            biomeId
        )
    ) {

        return 'dry';

    }

    const snowBiomes =
        new Set([
            'snowy_plains',
            'snowy_taiga',
            'frozen_peaks',
            'frozen_river'
        ]);

    if (
        snowBiomes.has(
            biomeId
        ) ||
        profile
            ?.climate
            ?.temperature <
            0.18
    ) {

        return 'snow';

    }

    return 'normal';

}

function setWeatherVisualState(
    lighting
) {

    const precipitating =
        lighting.weather ===
            'rain' ||
        lighting.weather ===
            'thunder';

    const allowed =
        lighting.weatherEnabled !==
        false;

    const shouldSnow =
        allowed &&
        precipitating &&
        lighting.weatherBiomeType ===
            'snow';

    const shouldRain =
        allowed &&
        precipitating &&
        lighting.weatherBiomeType !==
            'snow' &&
        lighting.weatherBiomeType !==
            'dry';

    lighting.rainEnabled =
        shouldRain;

    lighting.snowEnabled =
        shouldSnow;

    if (lighting.rain) {

        lighting.rain.visible =
            shouldRain;

    }

    if (lighting.snow) {

        lighting.snow.visible =
            shouldSnow;

    }

}

function chooseAutomaticWeather(
    lighting
) {

    if (
        lighting.weather ===
            'rain' ||
        lighting.weather ===
            'thunder'
    ) {

        lighting.weather =
            'clear';

        lighting.weatherTimer =
            150 +
            Math.random() *
                240;

        return;

    }

    const roll =
        Math.random();

    if (roll < 0.035) {

        lighting.weather =
            'thunder';

        lighting.weatherTimer =
            40 +
            Math.random() *
                50;

    }
    else if (roll < 0.25) {

        lighting.weather =
            'rain';

        lighting.weatherTimer =
            65 +
            Math.random() *
                95;

    }
    else {

        lighting.weather =
            'clear';

        lighting.weatherTimer =
            100 +
            Math.random() *
                170;

    }

}

function updateWeather(
    lighting,
    player,
    delta
) {

    if (
        lighting.weatherEnabled ===
        false
    ) {

        lighting.rainEnabled =
            false;

        lighting.snowEnabled =
            false;

        if (lighting.rain) {
            lighting.rain.visible =
                false;
        }

        if (lighting.snow) {
            lighting.snow.visible =
                false;
        }

        return;

    }

    if (
        lighting.automaticWeather !==
        false
    ) {

        lighting.weatherTimer -=
            delta;

        if (
            lighting.weatherTimer <=
            0
        ) {

            chooseAutomaticWeather(
                lighting
            );

        }

    }

    lighting.weatherBiomeTimer -=
        delta;

    if (
        lighting.weatherBiomeTimer <=
        0
    ) {

        lighting.weatherBiomeTimer =
            WEATHER_BIOME_REFRESH;

        lighting.weatherBiomeType =
            getWeatherBiomeType(
                player
            );

    }

    setWeatherVisualState(
        lighting
    );

    updatePrecipitation(
        lighting,
        player,
        delta,
        'rain'
    );

    updatePrecipitation(
        lighting,
        player,
        delta,
        'snow'
    );

}

export function updateLighting(
    lighting,
    scene,
    delta
) {

    if (
        !lighting ||
        !scene
    ) {

        return;

    }

    const safeDelta =
        Math.min(
            Math.max(
                Number(
                    delta
                ) ||
                0,
                0
            ),
            0.1
        );

    const player =
        scene.userData
            .player;

    if (
        lighting.dayCycleEnabled !==
        false
    ) {

        const phaseDuration =
            lighting.time <
                0.5
                ? lighting.dayDuration
                : lighting.nightDuration;

        lighting.time =
            wrap01(

                lighting.time +

                (
                    safeDelta *
                    lighting.timeScale
                ) /
                Math.max(
                    2,
                    phaseDuration *
                        2
                )

            );

    }

    lighting.timeOfDay =
        lighting.time;

    const angle =
        lighting.time *
        Math.PI *
        2;

    sunDirection.set(

        Math.cos(
            angle
        ),

        Math.sin(
            angle
        ),

        Math.sin(
            angle *
            0.43
        ) *
        0.28

    ).normalize();

    moonDirection
        .copy(
            sunDirection
        )
        .multiplyScalar(
            -1
        );

    const sunHeight =
        sunDirection.y;

    const centerX =
        player?.position
            ?.x ??
        0;

    const centerY =
        player?.position
            ?.y ??
        64;

    const centerZ =
        player?.position
            ?.z ??
        0;

    lighting.sky
        .position
        .set(
            centerX,
            centerY,
            centerZ
        );

    lighting.sky
        .material
        .uniforms
        .uSunDirection
        .value
        .copy(
            sunDirection
        );

    lighting.sun
        .position
        .set(

            centerX +
                sunDirection.x *
                    78,

            centerY +
                sunDirection.y *
                    78,

            centerZ +
                sunDirection.z *
                    78

        );

    lighting.sun.target
        .position
        .set(
            centerX,
            centerY,
            centerZ
        );

    lighting.sunDisk
        .position
        .set(

            centerX +
                sunDirection.x *
                    CELESTIAL_RADIUS,

            centerY +
                sunDirection.y *
                    CELESTIAL_RADIUS,

            centerZ +
                sunDirection.z *
                    CELESTIAL_RADIUS

        );

    lighting.sunDisk.lookAt(
        centerX,
        centerY,
        centerZ
    );

    lighting.moonLight
        .position
        .set(

            centerX +
                moonDirection.x *
                    70,

            centerY +
                moonDirection.y *
                    70,

            centerZ +
                moonDirection.z *
                    70

        );

    lighting.moonLight
        .target
        .position
        .set(
            centerX,
            centerY,
            centerZ
        );

    lighting.moonDisk
        .position
        .set(

            centerX +
                moonDirection.x *
                    CELESTIAL_RADIUS,

            centerY +
                moonDirection.y *
                    CELESTIAL_RADIUS,

            centerZ +
                moonDirection.z *
                    CELESTIAL_RADIUS

        );

    lighting.moonDisk.lookAt(
        centerX,
        centerY,
        centerZ
    );

    const {

        daylight,

        night,

        twilight

    } =
        updateSkyPalette(
            lighting,
            scene,
            sunHeight
        );

    lighting.skyExposureTimer +=
        safeDelta;

    if (
        lighting.skyExposureTimer >=
        SKY_EXPOSURE_REFRESH
    ) {

        lighting.skyExposureTimer =
            0;

        lighting.targetSkyExposure =
            calculateSkyExposure(
                scene,
                player
            );

    }

    const exposureBlend =
        1 -
        Math.exp(
            -safeDelta *
            7.0
        );

    lighting.skyExposure =
        THREE.MathUtils.lerp(

            lighting.skyExposure,

            lighting.targetSkyExposure,

            exposureBlend

        );

    const skylight =
        THREE.MathUtils.lerp(

            0.42,

            1,

            Math.sqrt(
                lighting.skyExposure
            )

        );

    const skyExposureEase =
        Math.sqrt(
            clamp01(
                lighting.skyExposure
            )
        );

    const daylightEase =
        smoothstep(
            0.02,
            0.98,
            daylight
        );

    lighting.sun
        .color
        .copy(
            COLORS.sunWarm
        )
        .lerp(

            COLORS.sunDay,

            smoothstep(
                0.10,
                0.55,
                sunHeight
            )

        );

    lighting.sun.intensity =
        (
            0.015 +
            daylight *
                3.0
        ) *
        skylight;

    lighting.sun.visible =
        sunHeight >
        -0.18;

    lighting.sun.castShadow =
        Boolean(

            lighting.shadows &&

            sunHeight >
                -0.12

        );

    lighting.moonLight
        .color
        .copy(
            COLORS.moon
        );

    lighting.moonLight.intensity =
        (
            0.08 +
            night *
                0.54
        ) *
        THREE.MathUtils.lerp(
            0.55,
            1,
            skyExposureEase
        );

    lighting.hemisphere
        .color
        .copy(
            COLORS.skyLightNight
        )
        .lerp(
            COLORS.skyLightDay,
            daylightEase
        );

    lighting.hemisphere
        .groundColor
        .copy(
            COLORS.groundLightNight
        )
        .lerp(
            COLORS.groundLightDay,
            daylightEase
        );

    // A luz ambiente agora separa céu aberto de cavernas. À noite o luar
    // mantém o terreno externo legível, mas locais sem acesso ao céu
    // continuam escuros e dependentes de tochas/lanternas.
    const skyAmbientFactor =
        THREE.MathUtils.lerp(
            0.12,
            1,
            skyExposureEase
        );

    lighting.hemisphere.intensity =
        (
            THREE.MathUtils.lerp(
                0.34,
                1.38,
                daylightEase
            ) +
            night *
                skyExposureEase *
                0.10
        ) *
        skyAmbientFactor;

    lighting.ambient.intensity =
        (
            THREE.MathUtils.lerp(
                0.075,
                0.30,
                daylightEase
            ) +
            night *
                skyExposureEase *
                0.105
        ) *
        THREE.MathUtils.lerp(
            0.28,
            1,
            skyExposureEase
        );

    lighting.sunDisk.visible =
        sunHeight >
        -0.11;

    lighting.sunDisk
        .material
        .opacity =
        smoothstep(
            -0.10,
            0.12,
            sunHeight
        );

    lighting.moonDisk.visible =
        moonDirection.y >
        -0.10;

    lighting.moonDisk
        .material
        .opacity =
        smoothstep(
            -0.10,
            0.12,
            moonDirection.y
        );

    lighting.stars
        .position
        .set(
            centerX,
            centerY,
            centerZ
        );

    lighting.stars.visible =
        lighting.starsEnabled;

    lighting.stars
        .material
        .opacity =
        lighting.starsEnabled
            ? smoothstep(
                0.20,
                0.82,
                night
            )
            : 0;

    lighting.cloudDriftX =
        wrap01(
            (
                lighting.cloudDriftX +
                safeDelta *
                    1.3
            ) /
            CLOUD_TILE_SIZE
        ) *
        CLOUD_TILE_SIZE;

    lighting.cloudDriftZ =
        wrap01(
            (
                lighting.cloudDriftZ +
                safeDelta *
                    0.24
            ) /
            CLOUD_TILE_SIZE
        ) *
        CLOUD_TILE_SIZE;

    const cloudAnchorX =
        Math.round(
            (
                centerX -
                lighting.cloudDriftX
            ) /
            CLOUD_TILE_SIZE
        ) *
        CLOUD_TILE_SIZE +
        lighting.cloudDriftX;

    const cloudAnchorZ =
        Math.round(
            (
                centerZ -
                lighting.cloudDriftZ
            ) /
            CLOUD_TILE_SIZE
        ) *
        CLOUD_TILE_SIZE +
        lighting.cloudDriftZ;

    lighting.clouds
        .position
        .set(
            cloudAnchorX,
            0,
            cloudAnchorZ
        );

    lighting.clouds.visible =
        lighting.cloudsEnabled;

    const stormFactor =
        lighting.weather ===
            'thunder'
            ? 1
            : lighting.weather ===
                'rain'
                ? 0.62
                : 0;

    tempColorA.setHex(
        daylight >
            0.22
            ? 0xffffff
            : 0x657487
    );

    if (
        twilight >
            0.25 &&
        daylight >
            0.20
    ) {

        tempColorA.lerp(
            new THREE.Color(
                0xffc6a1
            ),
            twilight *
                0.18
        );

    }

    if (
        stormFactor >
        0
    ) {

        tempColorA.lerp(
            new THREE.Color(
                0x7f8995
            ),
            stormFactor *
                0.42
        );

    }

    lighting.cloudMaterial
        .color
        .copy(
            tempColorA
        );

    lighting.cloudMaterial.opacity =
        THREE.MathUtils.lerp(
            0.62,
            0.86,
            daylight
        ) +
        stormFactor *
            0.06;

    lighting.localLightTimer +=
        safeDelta;

    if (
        lighting.localLightTimer >=
        LOCAL_LIGHT_REFRESH
    ) {

        lighting.localLightTimer =
            0;

        refreshLocalLights(
            lighting,
            scene,
            player
        );

    }

    updateWeather(
        lighting,
        player,
        safeDelta
    );

    updateAmbientLife(
        lighting,
        player,
        safeDelta
    );

    if (
        lighting.renderer
    ) {

        const targetExposure =
            1.0 +
            daylightEase *
                0.07 +
            night *
                THREE.MathUtils.lerp(
                    0.01,
                    0.15,
                    skyExposureEase
                );

        lighting.renderer
            .toneMappingExposure =
            THREE.MathUtils.lerp(

                lighting.renderer
                    .toneMappingExposure,

                targetExposure,

                1 -
                Math.exp(
                    -safeDelta *
                    1.8
                )

            );

    }

}

export function setShadows(
    lighting,
    enabled
) {

    if (!lighting) {

        return false;

    }

    lighting.shadows =
        Boolean(
            enabled
        );

    lighting.sun.castShadow =
        Boolean(
            lighting.shadows &&
            lighting.sun.visible
        );

    if (
        lighting.renderer
            ?.shadowMap
    ) {

        lighting.renderer
            .shadowMap
            .needsUpdate =
            true;

    }

    return lighting.shadows;

}

export function setShadowQuality(
    lighting,
    size
) {

    if (
        !lighting
            ?.sun
            ?.shadow
    ) {

        return;

    }

    const requested =
        Number(
            size
        );

    const safeSize =
        THREE.MathUtils.clamp(

            Number.isFinite(
                requested
            )
                ? Math.round(
                    requested
                )
                : 1024,

            256,

            2048

        );

    lighting.sun
        .shadow
        .mapSize
        .set(
            safeSize,
            safeSize
        );

    if (
        lighting.sun
            .shadow
            .map
    ) {

        lighting.sun
            .shadow
            .map
            .dispose();

        lighting.sun
            .shadow
            .map =
            null;

    }

    if (
        lighting.renderer
            ?.shadowMap
    ) {

        lighting.renderer
            .shadowMap
            .needsUpdate =
            true;

    }

}

export function setClouds(
    lighting,
    enabled
) {

    if (!lighting) {

        return false;

    }

    lighting.cloudsEnabled =
        Boolean(
            enabled
        );

    if (
        lighting.clouds
    ) {

        lighting.clouds.visible =
            lighting.cloudsEnabled;

    }

    return lighting.cloudsEnabled;

}

export function setStars(
    lighting,
    enabled
) {

    if (!lighting) {

        return false;

    }

    lighting.starsEnabled =
        Boolean(
            enabled
        );

    if (
        lighting.stars
    ) {

        lighting.stars.visible =
            lighting.starsEnabled;

    }

    return lighting.starsEnabled;

}

export function setWeatherEnabled(
    lighting,
    enabled
) {

    if (!lighting) {
        return false;
    }

    lighting.weatherEnabled =
        Boolean(
            enabled
        );

    lighting.automaticWeather =
        lighting.weatherEnabled;

    if (
        !lighting.weatherEnabled
    ) {

        lighting.weather =
            'clear';

    }
    else if (
        !Number.isFinite(
            lighting.weatherTimer
        ) ||
        lighting.weatherTimer <=
            0
    ) {

        lighting.weatherTimer =
            60 +
            Math.random() *
                120;

    }

    setWeatherVisualState(
        lighting
    );

    return lighting.weatherEnabled;

}

export function setRain(
    lighting,
    enabled
) {

    if (!lighting) {
        return false;
    }

    lighting.weatherEnabled =
        true;

    lighting.automaticWeather =
        false;

    lighting.weather =
        Boolean(
            enabled
        )
            ? 'rain'
            : 'clear';

    setWeatherVisualState(
        lighting
    );

    return Boolean(
        enabled
    );

}

export function setWeather(
    lighting,
    weather
) {

    if (!lighting) {
        return 'clear';
    }

    const value =
        String(
            weather ??
            'clear'
        )
            .trim()
            .toLowerCase();

    lighting.weatherEnabled =
        true;

    lighting.automaticWeather =
        false;

    if (
        value ===
            'rain' ||
        value ===
            'storm' ||
        value ===
            'thunder' ||
        value ===
            'true' ||
        value ===
            '1'
    ) {

        lighting.weather =
            value ===
                'thunder'
                ? 'thunder'
                : 'rain';

    }
    else {

        lighting.weather =
            'clear';

    }

    setWeatherVisualState(
        lighting
    );

    return lighting.weather;

}

export function getWeather(
    lighting
) {

    return (
        lighting
            ?.weather ||
        'clear'
    );

}

export function getWorldTime(
    lighting
) {

    if (!lighting) {

        return 0;

    }

    const value =
        Number.isFinite(
            lighting.time
        )
            ? lighting.time
            : Number.isFinite(
                lighting.timeOfDay
            )
                ? lighting.timeOfDay
                : 0;

    return Math.round(

        wrap01(
            value
        ) *
        24000

    );

}

export function setWorldTime(
    lighting,
    value
) {

    if (!lighting) {

        return 0;

    }

    const requested =
        Number(
            value
        );

    if (
        !Number.isFinite(
            requested
        )
    ) {

        return getWorldTime(
            lighting
        );

    }

    const normalized =
        Math.abs(
            requested
        ) <=
        1
            ? requested
            : requested /
                24000;

    const wrapped =
        wrap01(
            normalized
        );

    lighting.time =
        wrapped;

    lighting.timeOfDay =
        wrapped;

    return getWorldTime(
        lighting
    );

}

export function setTimeOfDay(
    lighting,
    value
) {

    return setWorldTime(
        lighting,
        value
    );

}

export function setDayCycle(
    lighting,
    enabled = true
) {

    if (!lighting) {

        return false;

    }

    let value =
        enabled;

    if (
        typeof value ===
        'string'
    ) {

        const normalized =
            value
                .trim()
                .toLowerCase();

        if (
            normalized ===
                'false' ||
            normalized ===
                'off' ||
            normalized ===
                '0' ||
            normalized ===
                'stop'
        ) {

            value =
                false;

        }

        else if (
            normalized ===
                'true' ||
            normalized ===
                'on' ||
            normalized ===
                '1' ||
            normalized ===
                'start'
        ) {

            value =
                true;

        }

    }

    lighting.dayCycleEnabled =
        Boolean(
            value
        );

    return lighting.dayCycleEnabled;

}

export function getDayCycle(
    lighting
) {

    return Boolean(

        lighting &&
        lighting.dayCycleEnabled !==
            false

    );

}

export function setTimeScale(
    lighting,
    value
) {

    if (!lighting) {

        return 1;

    }

    const requested =
        Number(
            value
        );

    if (
        !Number.isFinite(
            requested
        )
    ) {

        return (
            lighting.timeScale ??
            1
        );

    }

    lighting.timeScale =
        THREE.MathUtils.clamp(

            requested,

            0,

            100

        );

    return lighting.timeScale;

}

export function getTimeScale(
    lighting
) {

    if (!lighting) {

        return 1;

    }

    return (
        Number.isFinite(
            lighting.timeScale
        )
            ? lighting.timeScale
            : 1
    );

}

export function setDayLength(
    lighting,
    seconds
) {

    if (!lighting) {

        return DAY_LENGTH_SECONDS;

    }

    const requested =
        Number(
            seconds
        );

    if (
        !Number.isFinite(
            requested
        ) ||
        requested <= 0
    ) {

        return lighting.dayLength;

    }

    lighting.dayLength =
        THREE.MathUtils.clamp(

            requested,

            5,

            86400

        );

    const scale =
        lighting.dayLength /
        DAY_LENGTH_SECONDS;

    lighting.dayDuration =
        DAY_DURATION_SECONDS *
        scale;

    lighting.nightDuration =
        NIGHT_DURATION_SECONDS *
        scale;

    return lighting.dayLength;

}

export function getDayLength(
    lighting
) {

    return (
        lighting
            ?.dayLength ||
        DAY_LENGTH_SECONDS
    );

}
