import * as THREE from 'three';

import {
    BLOCK_REGISTRY
} from './block_registry.js';

const textureLoader =
    new THREE.TextureLoader();

const textureCache =
    new Map();

const textureReadyPromises =
    new Map();

const materialCache =
    new Map();

const animatedTextures =
    new Set();

const blockMaterialCache =
    new Map();

const instancedResourceCache =
    new WeakMap();

function enableVoxelAmbientMaterial(
    material
) {
    if (
        !material ||
        material.userData
            ?.voxelAmbientEnabled
    ) {
        return;
    }

    material.userData =
        material.userData || {};

    material.userData
        .voxelAmbientEnabled =
        true;

    const previousCompile =
        material.onBeforeCompile;

    const previousCacheKey =
        material.customProgramCacheKey;

    material.onBeforeCompile =
        shader => {
            previousCompile?.(
                shader
            );

            shader.vertexShader =
                `
                varying float vVoxelAmbient;

                #ifdef USE_INSTANCING
                    attribute vec4 instanceVoxelLightA;
                    attribute vec4 instanceVoxelLightB;
                #endif
                ` +
                shader.vertexShader;

            shader.vertexShader =
                shader.vertexShader.replace(
                    '#include <beginnormal_vertex>',
                    `
                    #include <beginnormal_vertex>

                    vVoxelAmbient = 1.0;

                    #ifdef USE_INSTANCING
                        vec3 voxelNormal =
                            normalize(
                                objectNormal
                            );

                        vec3 voxelAbsNormal =
                            abs(
                                voxelNormal
                            );

                        float voxelFaceLight = 1.0;

                        if (
                            voxelAbsNormal.x >=
                                voxelAbsNormal.y &&
                            voxelAbsNormal.x >=
                                voxelAbsNormal.z
                        ) {
                            voxelFaceLight =
                                voxelNormal.x >= 0.0
                                    ? instanceVoxelLightA.x
                                    : instanceVoxelLightA.y;
                        }
                        else if (
                            voxelAbsNormal.y >=
                                voxelAbsNormal.z
                        ) {
                            voxelFaceLight =
                                voxelNormal.y >= 0.0
                                    ? instanceVoxelLightA.z
                                    : instanceVoxelLightA.w;
                        }
                        else {
                            voxelFaceLight =
                                voxelNormal.z >= 0.0
                                    ? instanceVoxelLightB.x
                                    : instanceVoxelLightB.y;
                        }

                        // Smooth-light approximation inspired by Minecraft:
                        // each cube vertex also sees the three faces meeting
                        // at that corner. Because BoxGeometry keeps separate
                        // vertices per face, this value interpolates across
                        // the face and creates soft contact/corner shading
                        // without any extra per-instance attributes.
                        float voxelXLight =
                            position.x >= 0.0
                                ? instanceVoxelLightA.x
                                : instanceVoxelLightA.y;

                        float voxelYLight =
                            position.y >= 0.0
                                ? instanceVoxelLightA.z
                                : instanceVoxelLightA.w;

                        float voxelZLight =
                            position.z >= 0.0
                                ? instanceVoxelLightB.x
                                : instanceVoxelLightB.y;

                        float voxelCornerLight =
                            (
                                voxelXLight +
                                voxelYLight +
                                voxelZLight
                            ) / 3.0;

                        float voxelSoftCorner =
                            min(
                                voxelFaceLight,
                                voxelCornerLight * 1.055
                            );

                        vVoxelAmbient =
                            clamp(
                                mix(
                                    voxelFaceLight,
                                    voxelSoftCorner,
                                    0.44
                                ),
                                0.025,
                                1.0
                            );
                    #endif
                    `
                );

            shader.fragmentShader =
                `
                varying float vVoxelAmbient;
                ` +
                shader.fragmentShader;

            shader.fragmentShader =
                shader.fragmentShader.replace(
                    '#include <lights_fragment_begin>',
                    `
                    #include <lights_fragment_begin>

                    #if defined( RE_IndirectDiffuse )
                        irradiance *=
                            clamp(
                                vVoxelAmbient,
                                0.025,
                                1.0
                            );
                    #endif
                    `
                );
        };

    material.customProgramCacheKey =
        () => {
            const base =
                previousCacheKey
                    ? previousCacheKey.call(
                        material
                    )
                    : '';

            return (
                `${base}|voxel-ambient-v2`
            );
        };
}

function configureVerticalTextureSheet(
    texture,
    path
) {
    const image =
        texture?.image;

    const width =
        Number(
            image?.naturalWidth ||
            image?.videoWidth ||
            image?.width
        ) || 0;

    const height =
        Number(
            image?.naturalHeight ||
            image?.videoHeight ||
            image?.height
        ) || 0;

    if (
        width <= 0 ||
        height <= width ||
        height % width !== 0
    ) {
        return;
    }

    const frameCount =
        Math.max(
            1,
            Math.floor(height / width)
        );

    texture.wrapS =
        THREE.ClampToEdgeWrapping;

    texture.wrapT =
        THREE.ClampToEdgeWrapping;

    texture.repeat.set(
        1,
        1 / frameCount
    );

    // Minecraft vertical animation sheets store frame 0 at the top. Three's
    // UV origin is at the bottom after texture upload, so offset to that row.
    texture.offset.set(
        0,
        1 - 1 / frameCount
    );

    texture.userData =
        texture.userData || {};

    texture.userData.frameCount =
        frameCount;

    const normalizedPath =
        String(path || '')
            .toLowerCase();

    if (
        normalizedPath.includes('water_still') ||
        normalizedPath.includes('water_flow')
    ) {
        texture.wrapS =
            THREE.RepeatWrapping;

        texture.wrapT =
            THREE.RepeatWrapping;

        animatedTextures.add(
            texture
        );
    }

    texture.needsUpdate = true;
}

function loadTexture(
    path
) {

    if (
        textureCache.has(
            path
        )
    ) {

        return textureCache.get(
            path
        );

    }

    let resolveReady = null;

    const readyPromise =
        new Promise(resolve => {
            resolveReady = resolve;
        });

    textureReadyPromises.set(
        path,
        readyPromise
    );

    const finishReady = () => {
        resolveReady?.();
        resolveReady = null;
    };

    const texture =
        textureLoader.load(
            path,
            loadedTexture => {
                configureVerticalTextureSheet(
                    loadedTexture,
                    path
                );

                finishReady();
            },
            undefined,
            finishReady
        );

    texture.magFilter =
        THREE.NearestFilter;

    texture.minFilter =
        THREE.NearestFilter;

    texture.colorSpace =
        THREE.SRGBColorSpace;

    textureCache.set(
        path,
        texture
    );

    return texture;

}

export async function waitForBlockTexturesReady(
    timeoutMs = 6500
) {
    const snapshot =
        [...textureReadyPromises.values()];

    if (!snapshot.length) {
        return;
    }

    const allReady =
        Promise.allSettled(snapshot);

    const timeout =
        new Promise(resolve => {
            window.setTimeout(
                resolve,
                Math.max(0, Number(timeoutMs) || 0)
            );
        });

    await Promise.race([
        allReady,
        timeout
    ]);
}

function createMaterial(
    path
) {

    if (!path) {

        return new THREE.MeshStandardMaterial({

            roughness:
                0.94,

            metalness:
                0

        });

    }

    if (
        materialCache.has(
            path
        )
    ) {

        return materialCache.get(
            path
        );

    }

    const texture =
        loadTexture(
            path
        );

    const normalizedPath =
        path.toLowerCase();

    const isWater =
        normalizedPath.includes(
            'water_still'
        ) ||
        normalizedPath.includes(
            'water_flow'
        );

    const isLeaves =
        normalizedPath.includes(
            'leaves'
        );

    const isGentlePlant =
        /\/(?:short_grass|short_dry_grass|tall_grass|tall_dry_grass|fern|large_fern|dandelion|poppy|cornflower|azure_bluet|blue_orchid|oxeye_daisy|allium|lily_of_the_valley|wildflowers(?:_stem)?|sunflower_(?:top|bottom|front|back)|torchflower|(?:red|orange|pink|white)_tulip)\.png$/
            .test(
                normalizedPath
            );

    const isGlass =
        normalizedPath.includes(
            'glass'
        );

    const isLanternCutout =
        /\/(?:lantern|soul_lantern|copper_lantern|exposed_copper_lantern|weathered_copper_lantern|oxidized_copper_lantern)\.png$/
            .test(
                normalizedPath
            );

    const isTorchCutout =
        /\/(?:torch|soul_torch|copper_torch|redstone_torch|redstone_torch_off)\.png$/
            .test(
                normalizedPath
            );

    const isSoulEmitter =
        normalizedPath.includes(
            'soul_lantern'
        ) ||
        normalizedPath.includes(
            'soul_torch'
        );

    const isWarmEmitter =
        !isSoulEmitter &&
        (
            normalizedPath.includes(
                'lantern'
            ) ||

            normalizedPath.includes(
                'torch'
            ) ||

            normalizedPath.includes(
                'campfire_fire'
            ) ||

            normalizedPath.includes(
                'campfire_log_lit'
            ) ||

            normalizedPath.includes(
                'glowstone'
            ) ||

            normalizedPath.includes(
                'shroomlight'
            ) ||

            normalizedPath.includes(
                'candle_lit'
            )
        );

    const isColdEmitter =
        isSoulEmitter ||
        normalizedPath.includes(
            'sea_lantern'
        );

    const isLavaEmitter =
        normalizedPath.includes(
            'lava_still'
        ) ||
        normalizedPath.includes(
            'lava_flow'
        );

    const isEmitter =
        isWarmEmitter ||
        isColdEmitter ||
        isLavaEmitter;

    const translucent =
        isWater ||
        isGlass;

    const material =
        new THREE.MeshStandardMaterial({

            map:
                texture,

            roughness:
                isWater
                    ? 0.38

                    : isGlass
                        ? 0.18

                        : isEmitter
                            ? 0.72

                            : 0.94,

            metalness:
                0,

            transparent:
                translucent,

            opacity:
                isWater
                    ? 0.72

                    : isGlass
                        ? 0.58

                        : 1,

            depthWrite:
                !translucent,

            alphaTest:
                isLeaves
                    ? 0.5
                    : (isLanternCutout || isTorchCutout)
                        ? 0.08
                        : 0,

            side:
                translucent
                    ? THREE.DoubleSide
                    : THREE.FrontSide,

            dithering:
                true

        });

    if (isWater) {

        material.userData.isWater =
            true;

        material.userData.waterTime = {

            value:
                0

        };

        material.onBeforeCompile =
            shader => {

                shader.uniforms.uWaterTime =
                    material.userData.waterTime;

                shader.vertexShader =
                    `
                    uniform float uWaterTime;
                    ` +
                    shader.vertexShader;

                shader.vertexShader =
                    shader.vertexShader.replace(

                        '#include <begin_vertex>',

                        `
                        #include <begin_vertex>

                        vec2 waterWorld =
                            vec2(
                                modelMatrix[3].x,
                                modelMatrix[3].z
                            );

                        #ifdef USE_INSTANCING
                            waterWorld +=
                                vec2(
                                    instanceMatrix[3].x,
                                    instanceMatrix[3].z
                                );
                        #endif

                        float waterPhaseA =
                            uWaterTime * 1.55
                            + waterWorld.x * 0.72
                            + waterWorld.y * 0.48
                            + position.x * 1.35
                            + position.z * 1.10;

                        float waterPhaseB =
                            uWaterTime * 1.05
                            - waterWorld.x * 0.41
                            + waterWorld.y * 0.63
                            + position.x * 0.75
                            - position.z * 1.42;

                        float waterWave =
                            sin(waterPhaseA) * 0.006
                            + cos(waterPhaseB) * 0.004;

                        float waterTopMask =
                            step(
                                0.75,
                                normal.y
                            );

                        transformed.y +=
                            waterWave * waterTopMask;
                        `

                    );

            };

        material.customProgramCacheKey =
            () =>
                'water-wave-v2';

    }

    if (isGlass) {

        material.userData.isGlass =
            true;

    }

    if (isEmitter) {

        if (isColdEmitter) {

            material.emissive =
                new THREE.Color(
                    0x72dfff
                );

            material.emissiveIntensity =
                0.85;

        }
        else if (isLavaEmitter) {

            material.emissive =
                new THREE.Color(
                    0xff541c
                );

            material.emissiveIntensity =
                0.95;

        }
        else {

            material.emissive =
                new THREE.Color(
                    0xff963e
                );

            material.emissiveIntensity =
                1.1;

        }

        material.emissiveMap =
            texture;

        material.userData.isEmitter =
            true;

    }

    const isGrassSide =
        normalizedPath.endsWith(
            '/grass_block_side.png'
        );

    const ignoresInstanceTint =
        normalizedPath.endsWith(
            '/dirt.png'
        );

    if (isGrassSide) {

        const overlayTexture =
            loadTexture(
                '/textures/block/grass_block_side_overlay.png'
            );

        material.onBeforeCompile =
            shader => {

                shader.uniforms.uGrassOverlay = {

                    value:
                        overlayTexture

                };

                shader.fragmentShader =
                    `
                    uniform sampler2D uGrassOverlay;
                    ` +
                    shader.fragmentShader;

                shader.fragmentShader =
                    shader.fragmentShader.replace(

                        '#include <color_fragment>',

                        `
                        #ifdef USE_COLOR

                            vec4 grassOverlay =
                                texture2D(
                                    uGrassOverlay,
                                    vMapUv
                                );

                            diffuseColor.rgb =
                                mix(
                                    diffuseColor.rgb,
                                    grassOverlay.rgb *
                                        vColor.rgb,
                                    grassOverlay.a
                                );

                        #endif
                        `

                    );

            };

        material.customProgramCacheKey =
            () =>
                'grass-side-biome-tint-v1';

    }

    if (ignoresInstanceTint) {

        material.onBeforeCompile =
            shader => {

                shader.fragmentShader =
                    shader.fragmentShader.replace(

                        '#include <color_fragment>',

                        ''

                    );

            };

        material.customProgramCacheKey =
            () =>
                'ignore-instance-tint-v1';

    }

    if (
        isLeaves ||
        isGentlePlant
    ) {

        material.userData.isLeaves =
            isLeaves;

        material.userData.isGentlePlant =
            isGentlePlant;

        material.userData.isWindAnimated =
            true;

        material.userData.windTime = {

            value:
                0

        };

        material.onBeforeCompile =
            shader => {

                shader.uniforms.uWindTime =
                    material.userData
                        .windTime;

                shader.vertexShader =
                    `
                    uniform float uWindTime;
                    ` +
                    shader.vertexShader;

                const windCode =
                    isLeaves
                        ? `
                        #include <begin_vertex>

                        vec2 windWorld =
                            vec2(
                                modelMatrix[3].x,
                                modelMatrix[3].z
                            );

                        #ifdef USE_INSTANCING
                            windWorld +=
                                vec2(
                                    instanceMatrix[3].x,
                                    instanceMatrix[3].z
                                );
                        #endif

                        float windPhase =
                            uWindTime * 1.4
                            + windWorld.x * 0.65
                            + windWorld.y * 0.48;

                        float wind =
                            sin(
                                windPhase
                            ) * 0.018;

                        transformed.x +=
                            wind *
                            (
                                1.0 +
                                position.y * 0.35
                            );

                        transformed.z +=
                            cos(
                                windPhase * 0.82
                            )
                            * 0.012
                            * (
                                1.0 +
                                position.y * 0.35
                            );
                        `
                        : `
                        #include <begin_vertex>

                        vec2 windWorld =
                            vec2(
                                modelMatrix[3].x,
                                modelMatrix[3].z
                            );

                        #ifdef USE_INSTANCING
                            windWorld +=
                                vec2(
                                    instanceMatrix[3].x,
                                    instanceMatrix[3].z
                                );
                        #endif

                        float plantHeight =
                            clamp(
                                position.y + 0.5,
                                0.0,
                                1.0
                            );

                        plantHeight *=
                            plantHeight;

                        float windPhase =
                            uWindTime * 1.05
                            + windWorld.x * 0.74
                            + windWorld.y * 0.57;

                        transformed.x +=
                            sin(
                                windPhase
                            )
                            * 0.030
                            * plantHeight;

                        transformed.z +=
                            cos(
                                windPhase * 0.73
                            )
                            * 0.018
                            * plantHeight;
                        `;

                shader.vertexShader =
                    shader.vertexShader.replace(

                        '#include <begin_vertex>',

                        windCode

                    );

            };

        material.customProgramCacheKey =
            () =>
                isLeaves
                    ? 'leaf-wind-v2'
                    : 'gentle-plant-wind-v1';

    }

    enableVoxelAmbientMaterial(
        material
    );

    materialCache.set(
        path,
        material
    );

    return material;

}

export function getBlockMaterials(
    blockName
) {

    const definition =
        BLOCK_REGISTRY[
            blockName
        ];

    if (!definition) {

        console.warn(
            `Textura não encontrada para o bloco: ${blockName}`
        );

        const fallback =
            createMaterial(
                '/textures/block/stone.png'
            );

        return [

            fallback,
            fallback,
            fallback,
            fallback,
            fallback,
            fallback

        ];

    }

    const hasOnlyAllTexture =
        definition.all &&
        Object.keys(
            definition
        ).length ===
            1;

    if (
        hasOnlyAllTexture
    ) {

        const material =
            createMaterial(
                definition.all
            );

        return [

            material,
            material,
            material,
            material,
            material,
            material

        ];

    }

    const side =
        definition.side ||
        definition.all ||
        definition.front ||
        definition.back ||
        definition.north ||
        definition.south ||
        definition.east ||
        definition.west ||
        definition.bottom ||
        definition.top ||
        Object.values(definition)[0];

    const top =
        definition.top ||
        side;

    const bottom =
        blockName ===
            'grass_block'

            ? '/textures/block/dirt.png'

            : definition.bottom ||
                side;

    const front =
        definition.front ||
        definition.south ||
        side;

    const back =
        definition.back ||
        definition.north ||
        side;

    const left =
        definition.west ||
        side;

    const right =
        definition.east ||
        side;

    return [

        createMaterial(
            right
        ),

        createMaterial(
            left
        ),

        createMaterial(
            top
        ),

        createMaterial(
            bottom
        ),

        createMaterial(
            front
        ),

        createMaterial(
            back
        )

    ];

}

export function getBlockRenderMaterial(
    blockName
) {

    if (
        blockMaterialCache.has(
            blockName
        )
    ) {

        return blockMaterialCache.get(
            blockName
        );

    }

    const materials =
        getBlockMaterials(
            blockName
        );

    const firstMaterial =
        materials[
            0
        ];

    const canUseSingleMaterial =
        materials.every(

            material =>
                material ===
                firstMaterial

        );

    const renderMaterial =
        canUseSingleMaterial
            ? firstMaterial
            : materials;

    blockMaterialCache.set(
        blockName,
        renderMaterial
    );

    return renderMaterial;

}

export function getBlockInstancedResources(
    blockName,
    baseGeometry
) {

    let geometryCache =
        instancedResourceCache.get(
            baseGeometry
        );

    if (!geometryCache) {

        geometryCache =
            new Map();

        instancedResourceCache.set(
            baseGeometry,
            geometryCache
        );

    }

    if (
        geometryCache.has(
            blockName
        )
    ) {

        return geometryCache.get(
            blockName
        );

    }

    const faceMaterials =
        getBlockMaterials(
            blockName
        );

    const uniqueMaterials =
        [];

    const materialIndexes =
        new Array(
            faceMaterials.length
        );

    for (
        let index = 0;

        index <
            faceMaterials.length;

        index++
    ) {

        const material =
            faceMaterials[
                index
            ];

        let uniqueIndex =
            uniqueMaterials.indexOf(
                material
            );

        if (
            uniqueIndex ===
            -1
        ) {

            uniqueIndex =
                uniqueMaterials.length;

            uniqueMaterials.push(
                material
            );

        }

        materialIndexes[
            index
        ] =
            uniqueIndex;

    }

    if (
        uniqueMaterials.length ===
        1
    ) {

        const resources = {

            geometry:
                baseGeometry,

            material:
                uniqueMaterials[
                    0
                ]

        };

        geometryCache.set(
            blockName,
            resources
        );

        return resources;

    }

    const sourceIndex =
        baseGeometry.getIndex();

    if (!sourceIndex) {

        const resources = {

            geometry:
                baseGeometry,

            material:
                faceMaterials

        };

        geometryCache.set(
            blockName,
            resources
        );

        return resources;

    }

    const groupedIndexes =
        uniqueMaterials.map(
            () => []
        );

    for (
        const group of
        baseGeometry.groups
    ) {

        const uniqueIndex =
            materialIndexes[
                group.materialIndex
            ];

        const target =
            groupedIndexes[
                uniqueIndex
            ];

        const end =
            group.start +
            group.count;

        for (
            let index =
                group.start;

            index <
                end;

            index++
        ) {

            target.push(

                sourceIndex.array[
                    index
                ]

            );

        }

    }

    const optimizedGeometry =
        baseGeometry.clone();

    const IndexArray =
        sourceIndex.array
            .constructor;

    const optimizedIndexes =
        new IndexArray(
            sourceIndex.count
        );

    let offset =
        0;

    optimizedGeometry
        .clearGroups();

    for (
        let materialIndex = 0;

        materialIndex <
            groupedIndexes.length;

        materialIndex++
    ) {

        const indexes =
            groupedIndexes[
                materialIndex
            ];

        optimizedIndexes.set(
            indexes,
            offset
        );

        optimizedGeometry.addGroup(

            offset,

            indexes.length,

            materialIndex

        );

        offset +=
            indexes.length;

    }

    optimizedGeometry.setIndex(

        new THREE.BufferAttribute(
            optimizedIndexes,
            1
        )

    );

    const resources = {

        geometry:
            optimizedGeometry,

        material:
            uniqueMaterials

    };

    geometryCache.set(
        blockName,
        resources
    );

    return resources;

}

export function createBlockMesh(
    blockName,
    geometry
) {

    const material =
        getBlockRenderMaterial(
            blockName
        );

    const block =
        new THREE.Mesh(
            geometry,
            material
        );

    block.userData.blockType =
        blockName;

    return block;

}

export function hasBlockTexture(
    blockName
) {

    return Boolean(

        BLOCK_REGISTRY[
            blockName
        ]

    );

}

function updateWaterAnimation(
    time
) {

    const waterFrame =
        Math.floor(
            time *
            8
        ) %
        32;

    for (
        const texture of
        animatedTextures
    ) {

        const frameCount =
            Math.max(
                1,
                Number(
                    texture.userData
                        ?.frameCount
                ) || 32
            );

        texture.offset.y =
            1 -
            (
                waterFrame %
                frameCount +
                1
            ) /
            frameCount;

    }

    for (
        const material of
        materialCache.values()
    ) {

        const waterTime =
            material.userData
                ?.waterTime;

        if (waterTime) {

            waterTime.value =
                time;

        }

    }

}

export function updateLeafWind(
    time
) {

    for (
        const material of
        materialCache.values()
    ) {

        if (
            !material.userData ||
            !material.userData
                .isWindAnimated
        ) {

            continue;

        }

        const windTime =
            material.userData
                .windTime;

        if (windTime) {

            windTime.value =
                time;

        }

    }

}

export function updateEnvironmentMaterials(
    time,
    windEnabled = true
) {

    if (windEnabled) {

        updateLeafWind(
            time
        );

    }

    updateWaterAnimation(
        time
    );

}
