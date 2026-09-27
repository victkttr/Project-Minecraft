import * as THREE from 'three';

import {
    BLOCK_REGISTRY
} from './block_registry.js';

import {
    BLOCK_MODEL_KIND,
    getBlockModelKind,
    getRepresentativeBlockTexture
} from './block_models.js';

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

let blockGraphicsMode =
    'Fancy';

let blockTextureAnisotropy =
    1;

let blockSmoothLightingEnabled =
    true;

function normalizeGraphicsMode(
    mode
) {
    const value =
        String(
            mode || 'Fancy'
        ).toLowerCase();

    if (value === 'fast') {
        return 'Fast';
    }

    if (value === 'cinematic') {
        return 'Cinematic';
    }

    return 'Fancy';
}

function getSurfaceProfile(
    normalizedPath
) {
    const path =
        String(
            normalizedPath || ''
        ).toLowerCase();

    const isMetalLike =
        /\/(?:iron|gold|copper|netherite)_block\.png$/.test(path) ||
        /\/(?:raw_iron|raw_gold|raw_copper)_block\.png$/.test(path) ||
        (
            path.includes('copper') &&
            !path.includes('_ore')
        );

    const isCrystalLike =
        path.includes('amethyst') ||
        path.includes('diamond_block') ||
        path.includes('emerald_block') ||
        path.includes('lapis_block') ||
        path.includes('redstone_block');

    const isPolished =
        path.includes('polished_') ||
        path.includes('smooth_') ||
        path.includes('quartz') ||
        path.includes('terracotta') ||
        path.includes('concrete');

    const isWood =
        /\/(?:.*_(?:log|wood|planks|stem|hyphae)|bamboo_block|stripped_.*)\.png$/.test(path);

    const isSoil =
        /\/(?:dirt|coarse_dirt|rooted_dirt|mud|clay|gravel|sand|red_sand|soul_sand|soul_soil|farmland.*|grass_block_top|mycelium_top|podzol_top)\.png$/.test(path);

    const isRoughStone =
        path.includes('cobblestone') ||
        path.includes('stone_bricks') ||
        path.includes('deepslate') ||
        path.includes('tuff') ||
        path.includes('basalt') ||
        path.includes('blackstone') ||
        path.includes('netherrack') ||
        /\/(?:stone|andesite|diorite|granite|calcite|dripstone_block)\.png$/.test(path);

    const isFabric =
        path.includes('wool') ||
        path.includes('carpet');

    if (isMetalLike) {
        return {
            roughness: 0.56,
            metalness: 0.18,
            bumpScale: 0.020
        };
    }

    if (isCrystalLike) {
        return {
            roughness: 0.48,
            metalness: 0.04,
            bumpScale: 0.014
        };
    }

    if (isPolished) {
        return {
            roughness: 0.68,
            metalness: 0.01,
            bumpScale: 0.018
        };
    }

    if (isWood) {
        return {
            roughness: 0.80,
            metalness: 0,
            bumpScale: 0.030
        };
    }

    if (isSoil) {
        return {
            roughness: 0.95,
            metalness: 0,
            bumpScale: 0.034
        };
    }

    if (isRoughStone) {
        return {
            roughness: 0.86,
            metalness: 0,
            bumpScale: 0.040
        };
    }

    if (isFabric) {
        return {
            roughness: 0.96,
            metalness: 0,
            bumpScale: 0.012
        };
    }

    return {
        roughness: 0.90,
        metalness: 0,
        bumpScale: 0.022
    };
}

function applyTextureGraphicsQuality(
    texture
) {
    if (!texture) {
        return;
    }

    const animatedSheet =
        Number(
            texture.userData?.frameCount
        ) > 1;

    texture.magFilter =
        THREE.NearestFilter;

    if (
        blockGraphicsMode === 'Fast' ||
        animatedSheet
    ) {
        texture.minFilter =
            THREE.NearestFilter;

        texture.anisotropy =
            1;
    }
    else {
        // Keep nearest-neighbour texels up close while mipmaps/anisotropy
        // stabilise oblique terrain in the distance. This removes a large
        // amount of shimmering without blurring the Minecraft pixel art.
        texture.minFilter =
            THREE.NearestMipmapLinearFilter;

        texture.anisotropy =
            blockGraphicsMode === 'Cinematic'
                ? Math.max(
                    1,
                    blockTextureAnisotropy
                )
                : Math.max(
                    1,
                    Math.min(
                        4,
                        blockTextureAnisotropy
                    )
                );
    }

    texture.needsUpdate =
        true;
}

function applyMaterialGraphicsQuality(
    material
) {
    if (!material) {
        return;
    }

    const sourceTexture =
        material.userData
            ?.surfaceTexture ||
        null;

    const baseBumpScale =
        Number(
            material.userData
                ?.microBumpScale
        ) || 0;

    const allowBump =
        Boolean(
            sourceTexture &&
            baseBumpScale > 0 &&
            blockGraphicsMode !== 'Fast' &&
            !material.transparent &&
            !material.userData?.isWater &&
            !material.userData?.isGlass
        );

    const nextBumpMap =
        allowBump
            ? sourceTexture
            : null;

    if (
        material.bumpMap !==
        nextBumpMap
    ) {
        material.bumpMap =
            nextBumpMap;

        material.needsUpdate =
            true;
    }

    material.bumpScale =
        allowBump
            ? baseBumpScale *
                (
                    blockGraphicsMode === 'Cinematic'
                        ? 1.18
                        : 0.78
                )
            : 0;
}

export function setBlockMaterialQuality(
    mode,
    renderer = null,
    options = {}
) {
    blockGraphicsMode =
        normalizeGraphicsMode(
            mode
        );

    blockSmoothLightingEnabled =
        options?.smoothLighting !==
        false;

    const maxAnisotropy =
        Number(
            renderer?.capabilities
                ?.getMaxAnisotropy?.()
        ) || 1;

    blockTextureAnisotropy =
        Math.max(
            1,
            Math.min(
                8,
                maxAnisotropy
            )
        );

    textureCache.forEach(
        texture => {
            applyTextureGraphicsQuality(
                texture
            );
        }
    );

    materialCache.forEach(
        material => {
            applyMaterialGraphicsQuality(
                material
            );

            if (
                material?.userData
                    ?.voxelSmoothLightingUniform
            ) {
                material.userData
                    .voxelSmoothLightingUniform
                    .value =
                    blockSmoothLightingEnabled
                        ? 1
                        : 0;
            }
        }
    );
}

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

            shader.uniforms.uVoxelSmoothLighting =
                {
                    value:
                        blockSmoothLightingEnabled
                            ? 1
                            : 0
                };

            material.userData
                .voxelSmoothLightingUniform =
                shader.uniforms
                    .uVoxelSmoothLighting;

            shader.vertexShader =
                `
                varying float vVoxelAmbient;
                uniform float uVoxelSmoothLighting;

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
                                    0.44 *
                                        uVoxelSmoothLighting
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

    applyTextureGraphicsQuality(
        texture
    );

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

    texture.colorSpace =
        THREE.SRGBColorSpace;

    applyTextureGraphicsQuality(
        texture
    );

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
        /\/(?:short_grass|short_dry_grass|tall_grass|tall_dry_grass|fern|large_fern|cactus_flower|dandelion|poppy|cornflower|azure_bluet|blue_orchid|oxeye_daisy|allium|lily_of_the_valley|wildflowers(?:_stem)?|sunflower_(?:top|bottom|front|back)|torchflower|lilac_(?:top|bottom)|peony_(?:top|bottom)|rose_bush_(?:top|bottom)|(?:red|orange|pink|white)_tulip)\.png$/
            .test(
                normalizedPath
            );

    const isGlass =
        normalizedPath.includes(
            'glass'
        );

    const isPlantLike =
        isGentlePlant ||
        /\/(?:wheat|carrots|potatoes|beetroots|nether_wart|sweet_berry_bush|sugar_cane|.*_sapling|.*_mushroom|vine|cave_vines|twisting_vines|weeping_vines|kelp|seagrass|lily_pad).*\.png$/
            .test(
                normalizedPath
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

    const surfaceProfile =
        getSurfaceProfile(
            normalizedPath
        );

    const material =
        new THREE.MeshStandardMaterial({

            map:
                texture,

            roughness:
                isWater
                    ? 0.34

                    : isGlass
                        ? 0.16

                        : isEmitter
                            ? Math.min(
                                0.70,
                                surfaceProfile.roughness
                            )

                            : surfaceProfile.roughness,

            metalness:
                isWater ||
                isGlass
                    ? 0
                    : surfaceProfile.metalness,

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

    material.userData =
        material.userData || {};

    material.userData.surfaceTexture =
        texture;

    material.userData.microBumpScale =
        isWater ||
        isGlass ||
        isLeaves ||
        isPlantLike ||
        isLanternCutout ||
        isTorchCutout
            ? 0
            : surfaceProfile.bumpScale;

    // Weather response is deliberately material-level instead of spawning
    // wet decals on every voxel. This gives the landscape a convincing wet
    // sheen at virtually no per-block cost. Emitters, water and glass keep
    // their own physically distinct appearance.
    material.userData.weatherReactive =
        !isWater &&
        !isGlass &&
        !isEmitter;

    material.userData.weatherBaseRoughness =
        material.roughness;

    material.userData.weatherBaseColor =
        material.color.clone();

    applyMaterialGraphicsQuality(
        material
    );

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

    const modelKind =
        getBlockModelKind(
            blockName
        );

    if (
        modelKind ===
            BLOCK_MODEL_KIND.CROSS ||
        modelKind ===
            BLOCK_MODEL_KIND.GROUND_COVER
    ) {

        const representativeTexture =
            getRepresentativeBlockTexture(
                definition
            );

        const material =
            createMaterial(
                representativeTexture ||
                    '/textures/block/short_grass.png'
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

export function setWeatherSurfaceState({
    wetness = 0,
    cold = 0
} = {}) {

    const wet =
        THREE.MathUtils.clamp(
            Number(wetness) || 0,
            0,
            1
        );

    const coldFactor =
        THREE.MathUtils.clamp(
            Number(cold) || 0,
            0,
            1
        );

    for (
        const material of
        materialCache.values()
    ) {

        if (
            !material?.userData
                ?.weatherReactive
        ) {
            continue;
        }

        const baseRoughness =
            Number(
                material.userData
                    .weatherBaseRoughness
            );

        if (
            Number.isFinite(
                baseRoughness
            )
        ) {

            material.roughness =
                THREE.MathUtils.lerp(
                    baseRoughness,
                    Math.max(
                        0.20,
                        baseRoughness * 0.48
                    ),
                    wet
                );

        }

        const baseColor =
            material.userData
                .weatherBaseColor;

        if (baseColor?.isColor) {

            const wetShade =
                1 -
                wet * 0.075;

            material.color.setRGB(
                baseColor.r *
                    wetShade *
                    (1 - coldFactor * 0.035),
                baseColor.g *
                    wetShade *
                    (1 - coldFactor * 0.018),
                Math.min(
                    1,
                    baseColor.b *
                        wetShade *
                        (1 + coldFactor * 0.045)
                )
            );

        }

    }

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
