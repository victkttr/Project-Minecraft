import * as THREE from 'three';

import {
    generateWorldDetailsForChunk,
    isWorldDetailReservedAt
} from './world_details.js';

import {
    generateStructuresForChunk,
    isVillageReservedAt
} from './structures.js';

import {
    isUndergroundAir,
    getUndergroundRockType,
    getCaveSurfaceBlockType,
    getCaveFluidType,
    getCaveFloorDecoration,
    getCaveVineLength,
    isCaveVineLit,
    getCaveFloorSpikeLength,
    getCaveCeilingSpikeLength
} from './underground.js';

import {
    getBlockInstancedResources
} from '../blocks/block_textures.js';

import {
    getBlockTintType,
    isBlockLiquid,
    isBlockOccluding
} from '../blocks/block_properties.js';

import {
    BLOCK_MODEL_KIND,
    getBlockModelKind,
    getTorchTextureCrop
} from '../blocks/block_models.js';

import {
    createFluidChunkMesh
} from '../fluids/fluid_renderer.js';

import {
    getFluidDefinitionForBlockType,
    isFluidBlockType
} from '../fluids/fluid_definition.js';

import {
    ensureFluidStateOnBlock
} from '../fluids/fluid_state.js';

import {
    BIOMES,
    SEA_LEVEL,
    WORLD_MIN_Y,
    getBiomeTint,
    getTerrainProfile
} from './biomes.js';

import {
    getWorldSeed,
    random2D
} from './world_seed.js';

import {
    createVoxelLightingSampler,
    getNaturalBlockTone,
    getVoxelEmissionLevel
} from './voxel_lighting.js';

export const CHUNK_SIZE = 16;

export const SUPERFLAT_SURFACE_Y = 64;
export const SUPERFLAT_DIRT_LAYERS = 20;
export const SUPERFLAT_BEDROCK_Y =
    SUPERFLAT_SURFACE_Y -
    SUPERFLAT_DIRT_LAYERS -
    1;

const SURFACE_DEPTH = 11;
const SYSTEM_THREADS = Math.max(
    2,
    Number(globalThis.navigator?.hardwareConcurrency) || 4
);
const STREAMING_CAPABILITY_BONUS =
    SYSTEM_THREADS >= 12
        ? 1.22
        : SYSTEM_THREADS >= 8
            ? 1.12
            : 1;
const STREAMING_FRAME_BUDGET_MOVING_MS = 3.4 * STREAMING_CAPABILITY_BONUS;
const STREAMING_FRAME_BUDGET_IDLE_MS = 9.5 * STREAMING_CAPABILITY_BONUS;
const STREAMING_IDLE_AFTER_MS = 280;
const FULL_CAVE_STREAM_RADIUS_SQ = 9;
const CAVE_UPGRADE_RADIUS_SQ = 6.25;
const MAX_STREAM_STEPS_PER_FRAME = Math.round(36 * STREAMING_CAPABILITY_BONUS);
const SURFACE_COLUMNS_PER_STEP = 6;
const CAVE_DETAIL_COLUMNS_PER_STEP = 3;
const CAVE_SURFACE_COLUMNS_PER_STEP = 6;
const VISIBILITY_BLOCKS_PER_STEP = 384;
const UNLOAD_PADDING = 3;
const STRUCTURE_OPERATIONS_PER_STEP = 120;

let structureWorker = null;
let structureWorkerFailed = false;
let structureRequestSerial = 0;
const structureWorkerRequests = new Map();

const TREE_MIN_HEIGHT = 4;
const TREE_MAX_HEIGHT = 6;

const instanceMatrix = new THREE.Matrix4();
const instanceColor = new THREE.Color();

const UNDERGROUND_DIRECTIONS = [
    [1, 0, 0],
    [-1, 0, 0],
    [0, 1, 0],
    [0, -1, 0],
    [0, 0, 1],
    [0, 0, -1]
];

const waterTopGeometry =
    new THREE.PlaneGeometry(
        1,
        1
    );

waterTopGeometry.rotateX(
    -Math.PI / 2
);

const waterSideGeometry =
    new THREE.PlaneGeometry(
        1,
        1
    );

const WATER_SIDE_DIRECTIONS = [
    {
        dx: 1,
        dz: 0,
        rotationY: Math.PI / 2
    },
    {
        dx: -1,
        dz: 0,
        rotationY: -Math.PI / 2
    },
    {
        dx: 0,
        dz: 1,
        rotationY: 0
    },
    {
        dx: 0,
        dz: -1,
        rotationY: Math.PI
    }
];

const waterSideQuaternion =
    new THREE.Quaternion();

const waterSideScale =
    new THREE.Vector3();

const waterSidePosition =
    new THREE.Vector3();

const waterUpAxis =
    new THREE.Vector3(
        0,
        1,
        0
    );

function getWaterRenderHeight(block) {
    if (!block?.userData) {
        return 8 / 9;
    }

    if (
        block.userData.waterFalling
    ) {
        return 1;
    }

    if (
        block.userData.waterSource !== false
    ) {
        return 8 / 9;
    }

    const level = Math.max(
        1,
        Math.min(
            7,
            Math.floor(
                Number(
                    block.userData.waterLevel
                ) ||
                1
            )
        )
    );

    return Math.max(
        1 / 9,
        (8 - level) / 9
    );
}

function isWaterRenderType(
    blockType
) {
    const id =
        String(
            blockType || ''
        )
            .toLowerCase();

    return (
        id ===
            'water_still' ||
        id ===
            'water_flow'
    );
}

function getWaterBlockAt(
    blockMap,
    x,
    y,
    z
) {
    const block =
        getBlockAt(
            blockMap,
            x,
            y,
            z
        );

    return (
        block &&
        isWaterRenderType(
            block.userData
                ?.blockType
        )
    )
        ? block
        : null;
}

function prepareWaterMaterial(
    material
) {
    if (!material) {
        return;
    }

    material.side =
        THREE.DoubleSide;

    material.depthWrite =
        false;

    material.needsUpdate =
        true;
}

function createWaterInstanceMesh(
    geometry,
    material,
    instances,
    name,
    blockType,
    renderOrder = 10
) {
    if (
        !instances.length
    ) {
        return null;
    }

    const mesh =
        new THREE.InstancedMesh(
            geometry,
            material,
            instances.length
        );

    mesh.name =
        name;

    mesh.renderOrder =
        renderOrder;

    mesh.castShadow =
        false;

    mesh.receiveShadow =
        true;

    mesh.instanceMatrix
        .setUsage(
            THREE.StaticDrawUsage
        );

    const instanceKeys =
        new Array(
            instances.length
        );

    for (
        let index = 0;
        index <
            instances.length;
        index++
    ) {
        const entry =
            instances[index];

        mesh.setMatrixAt(
            index,
            entry.matrix
        );

        instanceKeys[index] =
            entry.key;
    }

    mesh.instanceMatrix
        .needsUpdate =
        true;

    mesh.userData.blockType =
        blockType;

    mesh.userData.instanceKeys =
        instanceKeys;

    mesh.userData
        .isBlockInstances =
        true;

    mesh.userData
        .isWaterRenderMesh =
        true;

    mesh.computeBoundingBox?.();
    mesh.computeBoundingSphere?.();

    return mesh;
}

function appendWaterChunkMeshes(
    group,
    blockMap,
    blockType,
    entries,
    originX,
    originZ,
    topMaterial,
    sideMaterial
) {
    prepareWaterMaterial(
        topMaterial
    );

    prepareWaterMaterial(
        sideMaterial
    );

    const topInstances = [];
    const sideInstances = [];

    for (
        const {
            key,
            block
        } of entries
    ) {
        const x =
            block.position.x;

        const y =
            block.position.y;

        const z =
            block.position.z;

        const waterHeight =
            getWaterRenderHeight(
                block
            );

        const bottomY =
            y -
            0.5;

        const topY =
            bottomY +
            waterHeight;

        const aboveWater =
            getWaterBlockAt(
                blockMap,
                x,
                y + 1,
                z
            );

        if (
            !aboveWater
        ) {
            const topMatrix =
                new THREE.Matrix4();

            topMatrix
                .makeTranslation(
                    x -
                        originX,
                    topY +
                        0.001,
                    z -
                        originZ
                );

            topInstances.push({
                key,
                matrix:
                    topMatrix
            });
        }

        for (
            const direction of
            WATER_SIDE_DIRECTIONS
        ) {
            const nx =
                x +
                direction.dx;

            const nz =
                z +
                direction.dz;

            const neighbor =
                getBlockAt(
                    blockMap,
                    nx,
                    y,
                    nz
                );

            let sideBottomY =
                bottomY;

            if (
                neighbor &&
                isWaterRenderType(
                    neighbor.userData
                        ?.blockType
                )
            ) {
                const neighborTopY =
                    y -
                    0.5 +
                    getWaterRenderHeight(
                        neighbor
                    );

                if (
                    neighborTopY >=
                    topY -
                        0.0005
                ) {
                    continue;
                }

                sideBottomY =
                    Math.max(
                        sideBottomY,
                        neighborTopY
                    );
            }
            else if (
                neighbor &&
                isBlockOccluding(
                    neighbor.userData
                        ?.blockType
                )
            ) {
                continue;
            }

            const sideHeight =
                topY -
                sideBottomY;

            if (
                sideHeight <=
                0.001
            ) {
                continue;
            }

            const sideCenterY =
                sideBottomY +
                sideHeight *
                    0.5;

            waterSideQuaternion
                .setFromAxisAngle(
                    waterUpAxis,
                    direction.rotationY
                );

            waterSideScale.set(
                1,
                sideHeight,
                1
            );

            waterSidePosition.set(
                x -
                    originX +
                    direction.dx *
                        0.501,
                sideCenterY,
                z -
                    originZ +
                    direction.dz *
                        0.501
            );

            const sideMatrix =
                new THREE.Matrix4();

            sideMatrix.compose(
                waterSidePosition,
                waterSideQuaternion,
                waterSideScale
            );

            sideInstances.push({
                key,
                matrix:
                    sideMatrix
            });
        }
    }

    const topMesh =
        createWaterInstanceMesh(
            waterTopGeometry,
            topMaterial,
            topInstances,
            `blocks-${blockType}-top`,
            blockType,
            11
        );

    if (
        topMesh
    ) {
        group.add(
            topMesh
        );
    }

    const sideMesh =
        createWaterInstanceMesh(
            waterSideGeometry,
            sideMaterial,
            sideInstances,
            `blocks-${blockType}-sides`,
            blockType,
            10
        );

    if (
        sideMesh
    ) {
        group.add(
            sideMesh
        );
    }
}

function createCrossPlantGeometry() {

    const geometry =
        new THREE.BufferGeometry();

    const positions =
        new Float32Array([

            -0.5, -0.5, -0.5,
             0.5, -0.5,  0.5,
             0.5,  0.5,  0.5,
            -0.5,  0.5, -0.5,

            -0.5, -0.5,  0.5,
             0.5, -0.5, -0.5,
             0.5,  0.5, -0.5,
            -0.5,  0.5,  0.5

        ]);

    const uvs =
        new Float32Array([

            0, 0,
            1, 0,
            1, 1,
            0, 1,

            0, 0,
            1, 0,
            1, 1,
            0, 1

        ]);

    const indices = [
        0, 1, 2,
        0, 2, 3,

        4, 5, 6,
        4, 6, 7
    ];

    geometry.setAttribute(
        'position',

        new THREE.BufferAttribute(
            positions,
            3
        )
    );

    geometry.setAttribute(
        'uv',

        new THREE.BufferAttribute(
            uvs,
            2
        )
    );

    geometry.setIndex(
        indices
    );

    geometry.computeVertexNormals();

    geometry.clearGroups();

    geometry.addGroup(
        0,
        indices.length,
        0
    );

    return geometry;

}

const crossPlantGeometry =
    createCrossPlantGeometry();

function createTallCrossPlantGeometry() {
    const geometry =
        new THREE.BufferGeometry();

    const positions =
        new Float32Array([
            // bottom half, diagonal plane A
            -0.5, -0.5, -0.5,
             0.5, -0.5,  0.5,
             0.5,  0.5,  0.5,
            -0.5,  0.5, -0.5,
            // bottom half, diagonal plane B
            -0.5, -0.5,  0.5,
             0.5, -0.5, -0.5,
             0.5,  0.5, -0.5,
            -0.5,  0.5,  0.5,
            // top half, diagonal plane A
            -0.5,  0.5, -0.5,
             0.5,  0.5,  0.5,
             0.5,  1.5,  0.5,
            -0.5,  1.5, -0.5,
            // top half, diagonal plane B
            -0.5,  0.5,  0.5,
             0.5,  0.5, -0.5,
             0.5,  1.5, -0.5,
            -0.5,  1.5,  0.5
        ]);

    const uvs =
        new Float32Array([
            0, 0, 1, 0, 1, 1, 0, 1,
            0, 0, 1, 0, 1, 1, 0, 1,
            0, 0, 1, 0, 1, 1, 0, 1,
            0, 0, 1, 0, 1, 1, 0, 1
        ]);

    const indices = new Uint16Array([
        0, 1, 2, 0, 2, 3,
        4, 5, 6, 4, 6, 7,
        8, 9, 10, 8, 10, 11,
        12, 13, 14, 12, 14, 15
    ]);

    geometry.setAttribute(
        'position',
        new THREE.BufferAttribute(
            positions,
            3
        )
    );

    geometry.setAttribute(
        'uv',
        new THREE.BufferAttribute(
            uvs,
            2
        )
    );

    geometry.setIndex(
        new THREE.BufferAttribute(
            indices,
            1
        )
    );

    geometry.computeVertexNormals();
    geometry.clearGroups();

    // getBlockMaterials order is right, left, top, bottom, front, back.
    // The bottom section uses material index 3 and the upper section index 2.
    geometry.addGroup(
        0,
        12,
        3
    );
    geometry.addGroup(
        12,
        12,
        2
    );

    return geometry;
}

const tallCrossPlantGeometry =
    createTallCrossPlantGeometry();

const groundCoverGeometry =
    new THREE.PlaneGeometry(
        0.92,
        0.92
    );

groundCoverGeometry.rotateX(
    -Math.PI /
    2
);

groundCoverGeometry.translate(
    0,
    -0.49,
    0
);

const slabGeometry =
    new THREE.BoxGeometry(
        1,
        0.5,
        1
    );

slabGeometry.translate(
    0,
    -0.25,
    0
);

function createTorchGeometry(blockType) {
    const geometry =
        new THREE.BoxGeometry(
            2 / 16,
            10 / 16,
            2 / 16
        );

    const {
        uMin,
        uMax,
        vMin,
        vMax
    } = getTorchTextureCrop(blockType);

    const uv =
        geometry.getAttribute('uv');

    for (
        let index = 0;
        index < uv.count;
        index++
    ) {
        uv.setXY(
            index,
            THREE.MathUtils.lerp(
                uMin,
                uMax,
                uv.getX(index)
            ),
            THREE.MathUtils.lerp(
                vMin,
                vMax,
                uv.getY(index)
            )
        );
    }

    uv.needsUpdate = true;

    geometry.translate(
        0,
        -0.5 + 5 / 16,
        0
    );

    return geometry;
}

const torchGeometryCache =
    new Map();

function getTorchGeometry(blockType) {
    if (
        !torchGeometryCache.has(
            blockType
        )
    ) {
        torchGeometryCache.set(
            blockType,
            createTorchGeometry(
                blockType
            )
        );
    }

    return torchGeometryCache.get(
        blockType
    );
}

function createLanternGeometry() {
    const geometry =
        new THREE.BoxGeometry(
            8 / 16,
            10 / 16,
            8 / 16
        );

    geometry.translate(
        0,
        -0.5 + 5 / 16,
        0
    );

    return geometry;
}

const lanternGeometry =
    createLanternGeometry();

function prepareCutoutMaterial(
    material
) {

    if (!material) {

        return;

    }

    material.transparent =
        false;

    material.opacity =
        1;

    material.alphaTest =
        Math.max(
            Number(
                material.alphaTest
            ) ||
                0,

            0.42
        );

    material.depthWrite =
        true;

    material.side =
        THREE.DoubleSide;

    material.needsUpdate =
        true;

}

export function getBlockKey(x, y, z) {
    return `${x},${y},${z}`;
}

function getChunkCoordinates(x, z) {
    return {
        x: Math.floor(x / CHUNK_SIZE),
        z: Math.floor(z / CHUNK_SIZE)
    };
}

function getChunkKey(chunkX, chunkZ) {
    return `${chunkX},${chunkZ}`;
}

function ensureWorldStores(scene) {
    scene.userData.blockMap ??= new Map();
    scene.userData.blockChunks ??= new Map();
    scene.userData.blockChunkMeshes ??= new Map();
    scene.userData.blockRenderMeshes ??= [];
    scene.userData.loadedTerrainChunks ??= new Set();
    scene.userData.generatingTerrainChunks ??= new Set();
    scene.userData.deferredUndergroundChunks ??= new Set();
    scene.userData.worldEditsByChunk ??= new Map();
    scene.userData.terrainProfileCache ??= new Map();

    if (!scene.userData.blockRenderRoot) {
        const root = new THREE.Group();

        root.name = 'block-render-root';

        scene.userData.blockRenderRoot = root;

        scene.add(root);
    }

    if (!Number.isFinite(scene.userData.renderDistanceBlocks)) {
        scene.userData.renderDistanceBlocks = 48;
    }
}

function isSuperflatWorld(scene) {
    return scene?.userData?.worldType === 'superflat';
}

function createSuperflatTerrainProfile() {
    return {
        height: SUPERFLAT_SURFACE_Y,
        biome: BIOMES.plains,
        climate: {
            temperature: 0.5,
            humidity: 0.5,
            continentalness: 0.5,
            erosion: 0.5,
            weirdness: 0.5,
            peaks: 0
        },
        isOcean: false,
        isRiver: false,
        isBeach: false,
        isMountain: false,
        hasSurfaceWater: false,
        waterLevel: null,
        isSuperflat: true
    };
}

function getTerrainProfileCached(scene, x, z) {
    const key = `${x},${z}`;
    const cache = scene.userData.terrainProfileCache;

    if (cache.has(key)) {
        return cache.get(key);
    }

    const profile =
        isSuperflatWorld(scene)
            ? createSuperflatTerrainProfile()
            : getTerrainProfile(x, z);

    cache.set(key, profile);

    if (cache.size > 20000) {
        const firstKey = cache.keys().next().value;
        cache.delete(firstKey);
    }

    return profile;
}

export function getTerrainInfo(scene, x, z) {
    ensureWorldStores(scene);

    return getTerrainProfileCached(
        scene,
        Math.floor(x),
        Math.floor(z)
    );
}

function registerBlockInChunk(
    scene,
    blockKey,
    x,
    z
) {
    const {
        x: chunkX,
        z: chunkZ
    } = getChunkCoordinates(x, z);

    const chunkKey =
        getChunkKey(chunkX, chunkZ);

    let keys =
        scene.userData.blockChunks.get(
            chunkKey
        );

    if (!keys) {
        keys = new Set();

        scene.userData.blockChunks.set(
            chunkKey,
            keys
        );
    }

    keys.add(blockKey);
}

function unregisterBlockFromChunk(
    scene,
    blockKey,
    x,
    z
) {
    const {
        x: chunkX,
        z: chunkZ
    } = getChunkCoordinates(x, z);

    const chunkKey =
        getChunkKey(chunkX, chunkZ);

    const keys =
        scene.userData.blockChunks.get(
            chunkKey
        );

    if (!keys) {
        return;
    }

    keys.delete(blockKey);

    if (keys.size === 0) {
        scene.userData.blockChunks.delete(
            chunkKey
        );
    }
}

function appendBlockToArray(
    blocks,
    block
) {
    block.userData.blockArrayIndex =
        blocks.length;

    blocks.push(
        block
    );
}

function removeBlockFromArray(
    blocks,
    block
) {
    if (
        !block ||
        blocks.length === 0
    ) {
        return false;
    }

    let index =
        Number(
            block.userData
                ?.blockArrayIndex
        );

    if (
        !Number.isInteger(index) ||
        index < 0 ||
        index >= blocks.length ||
        blocks[index] !== block
    ) {
        index =
            blocks.indexOf(
                block
            );
    }

    if (index === -1) {
        return false;
    }

    const lastIndex =
        blocks.length -
        1;

    const lastBlock =
        blocks[lastIndex];

    if (index !== lastIndex) {
        blocks[index] =
            lastBlock;

        if (lastBlock?.userData) {
            lastBlock.userData
                .blockArrayIndex =
                index;
        }
    }

    blocks.pop();

    if (block.userData) {
        block.userData
            .blockArrayIndex =
            -1;
    }

    return true;
}

function createBlockData(
    scene,
    blockType,
    x,
    y,
    z
) {
    const profile =
        getTerrainProfileCached(
            scene,
            x,
            z
        );

    const tintType =
        getBlockTintType(blockType);

    return {
        position:
            new THREE.Vector3(
                x,
                y,
                z
            ),

        visible: true,

        userData: {
            blockType,

            biomeId:
                profile.biome.id,

            tintType,

            tintColor:
                getBiomeTint(
                    profile.biome,
                    tintType
                )
        }
    };
}

function addBlock(
    scene,
    blocks,
    blockMap,
    blockType,
    x,
    y,
    z
) {
    const key =
        getBlockKey(x, y, z);

    if (blockMap.has(key)) {
        return null;
    }

    const block =
        createBlockData(
            scene,
            blockType,
            x,
            y,
            z
        );

    if (isFluidBlockType(blockType)) {
        ensureFluidStateOnBlock(block);

        // Fluids restored from a saved world edit must resume simulation after
        // their chunk materializes. Natural/generated ocean cells stay static
        // until a nearby mutation wakes them, avoiding a world-wide scan.
        if (hasWorldEditAt(scene, x, y, z)) {
            block.userData.fluidDynamic = true;
            block.userData.fluidNeedsInitialTick = true;
        }
    }

    appendBlockToArray(
        blocks,
        block
    );

    blockMap.set(
        key,
        block
    );

    registerBlockInChunk(
        scene,
        key,
        x,
        z
    );

    return block;
}

function getBlockAt(
    blockMap,
    x,
    y,
    z
) {
    return blockMap.get(
        getBlockKey(
            x,
            y,
            z
        )
    );
}

function isOccludingAt(
    blockMap,
    x,
    y,
    z
) {
    const neighbor =
        getBlockAt(
            blockMap,
            x,
            y,
            z
        );

    return Boolean(
        neighbor &&
        isBlockOccluding(
            neighbor.userData
                ?.blockType
        )
    );
}

export function updateBlockVisibility(
    block,
    blockMap
) {
    if (!block) {
        return;
    }

    const {
        x,
        y,
        z
    } = block.position;

    const blockType =
        block.userData.blockType;

    if (
        isWaterRenderType(
            blockType
        )
    ) {
        const waterAt = (nx, ny, nz) => {
            const neighbor = getBlockAt(blockMap, nx, ny, nz);
            return Boolean(
                neighbor &&
                isWaterRenderType(neighbor.userData?.blockType)
            );
        };

        block.visible = !(
            waterAt(x, y + 1, z) &&
            waterAt(x + 1, y, z) &&
            waterAt(x - 1, y, z) &&
            waterAt(x, y, z + 1) &&
            waterAt(x, y, z - 1)
        );

        return;
    }

    if (
        isBlockLiquid(
            blockType
        )
    ) {
        const above =
            getBlockAt(
                blockMap,
                x,
                y + 1,
                z
            );

        block.visible =
            !(
                above &&
                isBlockLiquid(
                    above.userData
                        ?.blockType
                )
            );

        return;
    }

    block.visible =
        !(
            isOccludingAt(
                blockMap,
                x + 1,
                y,
                z
            ) &&
            isOccludingAt(
                blockMap,
                x - 1,
                y,
                z
            ) &&
            isOccludingAt(
                blockMap,
                x,
                y + 1,
                z
            ) &&
            isOccludingAt(
                blockMap,
                x,
                y - 1,
                z
            ) &&
            isOccludingAt(
                blockMap,
                x,
                y,
                z + 1
            ) &&
            isOccludingAt(
                blockMap,
                x,
                y,
                z - 1
            )
        );
}

function getEditMap(
    scene,
    chunkX,
    chunkZ,
    create = false
) {
    const chunkKey =
        getChunkKey(
            chunkX,
            chunkZ
        );

    let edits =
        scene.userData
            .worldEditsByChunk
            .get(chunkKey);

    if (
        !edits &&
        create
    ) {
        edits =
            new Map();

        scene.userData
            .worldEditsByChunk
            .set(
                chunkKey,
                edits
            );
    }

    return edits;
}

function rememberEdit(
    scene,
    x,
    y,
    z,
    value
) {
    const {
        x: chunkX,
        z: chunkZ
    } = getChunkCoordinates(
        x,
        z
    );

    const edits =
        getEditMap(
            scene,
            chunkX,
            chunkZ,
            true
        );

    edits.set(
        getBlockKey(
            x,
            y,
            z
        ),
        value
    );
}

function getEditedType(
    scene,
    x,
    y,
    z,
    generatedType
) {
    const {
        x: chunkX,
        z: chunkZ
    } = getChunkCoordinates(
        x,
        z
    );

    const edits =
        getEditMap(
            scene,
            chunkX,
            chunkZ,
            false
        );

    const key =
        getBlockKey(
            x,
            y,
            z
        );

    if (
        !edits ||
        !edits.has(key)
    ) {
        return generatedType;
    }

    return edits.get(key);
}

function getGeneratedGroundType(
    profile,
    x,
    y,
    z
) {

    if (profile?.isSuperflat) {
        if (y === SUPERFLAT_SURFACE_Y) {
            return 'grass_block';
        }

        if (
            y < SUPERFLAT_SURFACE_Y &&
            y > SUPERFLAT_BEDROCK_Y
        ) {
            return 'dirt';
        }

        if (y === SUPERFLAT_BEDROCK_Y) {
            return 'bedrock';
        }

        return null;
    }

    const top =
        profile.height;

    const depth =
        top -
        y;

    if (
        y <=
        WORLD_MIN_Y +
            1
    ) {

        return 'bedrock';

    }

    if (
        isUndergroundAir(
            x,
            y,
            z,
            profile
        )
    ) {

        return null;

    }

    if (
        depth ===
        0
    ) {

        if (
            profile.biome
                .id ===
                'mountains' &&

            profile.height >=
                108
        ) {

            return 'snow';

        }

        return (
            profile.biome
                .surface
        );

    }

    if (
        depth <=
        3
    ) {

        return (
            profile.biome
                .subsurface
        );

    }

    return getUndergroundRockType(
        x,
        y,
        z,
        profile
    );

}

function getGeneratedBlockType(
    scene,
    x,
    y,
    z
) {

    const profile =
        getTerrainProfileCached(
            scene,
            x,
            z
        );

    if (
        y <=
        profile.height
    ) {

        return getGeneratedGroundType(
            profile,
            x,
            y,
            z
        );

    }

    return null;

}

function getColumnStartY(
    scene,
    x,
    z,
    profile
) {
    if (profile?.isSuperflat) {
        return SUPERFLAT_BEDROCK_Y;
    }

    let lowestNeighbor =
        profile.height;

    const neighborPositions = [
        [x + 1, z],
        [x - 1, z],
        [x, z + 1],
        [x, z - 1]
    ];

    for (
        const [
            nx,
            nz
        ] of
        neighborPositions
    ) {
        const neighbor =
            getTerrainProfileCached(
                scene,
                nx,
                nz
            );

        lowestNeighbor =
            Math.min(
                lowestNeighbor,
                neighbor.height
            );
    }

    return Math.max(
        WORLD_MIN_Y,

        Math.min(
            profile.height -
                SURFACE_DEPTH +
                1,

            lowestNeighbor - 2
        )
    );
}

function addGeneratedBlock(
    scene,
    blocks,
    x,
    y,
    z,
    generatedType
) {
    const blockType =
        getEditedType(
            scene,
            x,
            y,
            z,
            generatedType
        );

    if (!blockType) {
        return null;
    }

    return addBlock(
        scene,
        blocks,
        scene.userData.blockMap,
        blockType,
        x,
        y,
        z
    );
}

function hasWorldEditAt(
    scene,
    x,
    y,
    z
) {

    const {
        x: chunkX,
        z: chunkZ
    } =
        getChunkCoordinates(
            x,
            z
        );

    const edits =
        getEditMap(
            scene,
            chunkX,
            chunkZ,
            false
        );

    if (!edits) {

        return false;

    }

    return edits.has(
        getBlockKey(
            x,
            y,
            z
        )
    );

}

function removeGeneratedBlockDirect(
    scene,
    blocks,
    x,
    y,
    z
) {

    const key =
        getBlockKey(
            x,
            y,
            z
        );

    const block =
        scene.userData
            .blockMap
            .get(
                key
            );

    if (!block) {

        return false;

    }

    scene.userData
        .blockMap
        .delete(
            key
        );

    unregisterBlockFromChunk(
        scene,
        key,
        x,
        z
    );

    removeBlockFromArray(
        blocks,
        block
    );

    return true;

}

function setGeneratedStructureBlock(
    scene,
    blocks,
    x,
    y,
    z,
    blockType
) {

    if (
        hasWorldEditAt(
            scene,
            x,
            y,
            z
        )
    ) {

        return null;

    }

    const key =
        getBlockKey(
            x,
            y,
            z
        );

    const existing =
        scene.userData
            .blockMap
            .get(
                key
            );

    if (
        existing
            ?.userData
            ?.blockType ===
        blockType
    ) {

        return existing;

    }

    if (existing) {

        removeGeneratedBlockDirect(
            scene,
            blocks,
            x,
            y,
            z
        );

    }

    return addBlock(
        scene,
        blocks,

        scene.userData
            .blockMap,

        blockType,

        x,
        y,
        z
    );

}

function clearGeneratedStructureBlock(
    scene,
    blocks,
    x,
    y,
    z
) {

    if (
        hasWorldEditAt(
            scene,
            x,
            y,
            z
        )
    ) {

        return false;

    }

    return removeGeneratedBlockDirect(
        scene,
        blocks,
        x,
        y,
        z
    );

}

function isTreeCandidate(
    x,
    z,
    biome
) {
    if (
        !biome.tree ||
        biome.treeChance <= 0
    ) {
        return false;
    }

    const candidate =
        random2D(
            x,
            z,
            4001
        );

    if (
        candidate >
        biome.treeChance
    ) {
        return false;
    }

    const minimumDistance =
    Math.max(
        2,

        Number(
            biome.treeMinDistance
        ) ||
        (
            biome.id ===
                'forest'
                ? 3
                : 4
        )
    );

    for (
        let dx =
            -minimumDistance;
        dx <=
            minimumDistance;
        dx++
    ) {
        for (
            let dz =
                -minimumDistance;
            dz <=
                minimumDistance;
            dz++
        ) {
            if (
                dx === 0 &&
                dz === 0
            ) {
                continue;
            }

            if (
                dx * dx +
                    dz * dz >
                minimumDistance *
                    minimumDistance
            ) {
                continue;
            }

            const neighbor =
                random2D(
                    x + dx,
                    z + dz,
                    4001
                );

            if (
                neighbor <
                    candidate &&
                neighbor <=
                    biome.treeChance
            ) {
                return false;
            }
        }
    }

    return true;
}

function chooseBiomeTreeType(
    biome,
    x,
    z
) {

    if (!biome) {
        return 'oak';
    }

    const variants =
        Array.isArray(
            biome.treeVariants
        ) &&
        biome.treeVariants.length
            ? biome.treeVariants
            : (
                biome.tree
                    ? [biome.tree]
                    : []
            );

    if (!variants.length) {
        return 'oak';
    }

    const index = Math.min(
        variants.length - 1,
        Math.floor(
            random2D(
                x,
                z,
                4017
            ) * variants.length
        )
    );

    return (
        variants[index] ||
        biome.tree ||
        'oak'
    );

}

function getTreeBlocks(
    treeType
) {

    const trees = {

        oak: {
            log:
                'oak_log',

            leaves:
                'oak_leaves'
        },

        giant_oak: {
            log:
                'oak_log',

            leaves:
                'oak_leaves'
        },

        birch: {
            log:
                'birch_log',

            leaves:
                'birch_leaves'
        },

        giant_birch: {
            log:
                'birch_log',

            leaves:
                'birch_leaves'
        },

        spruce: {
            log:
                'spruce_log',

            leaves:
                'spruce_leaves'
        },

        giant_spruce: {
            log:
                'spruce_log',

            leaves:
                'spruce_leaves'
        },

        acacia: {
            log:
                'acacia_log',

            leaves:
                'acacia_leaves'
        },

        cherry: {
            log:
                'cherry_log',

            leaves:
                'cherry_leaves'
        },

        dark_oak: {
            log:
                'dark_oak_log',

            leaves:
                'dark_oak_leaves'
        },

        jungle: {
            log:
                'jungle_log',

            leaves:
                'jungle_leaves'
        },

        giant_jungle: {
            log:
                'jungle_log',

            leaves:
                'jungle_leaves'
        },

        mangrove: {
            log:
                'mangrove_log',

            leaves:
                'mangrove_leaves'
        }

    };

    return (
        trees[
            treeType
        ] ||
        trees.oak
    );

}

function addTreeLeaf(
    scene,
    blocks,
    type,
    x,
    y,
    z
) {

    addGeneratedBlock(
        scene,
        blocks,
        x,
        y,
        z,
        type
    );

}

function addLeafBlob(
    scene,
    blocks,
    leaves,
    centerX,
    centerY,
    centerZ,
    radius,
    salt
) {

    for (
        let dx = -radius;
        dx <= radius;
        dx++
    ) {

        for (
            let dy = -1;
            dy <= 1;
            dy++
        ) {

            for (
                let dz = -radius;
                dz <= radius;
                dz++
            ) {

                const horizontal =
                    Math.abs(
                        dx
                    ) +
                    Math.abs(
                        dz
                    );

                if (
                    horizontal >
                    radius +
                        1
                ) {

                    continue;

                }

                if (
                    Math.abs(
                        dx
                    ) ===
                        radius &&
                    Math.abs(
                        dz
                    ) ===
                        radius
                ) {

                    continue;

                }

                if (
                    horizontal >=
                        radius +
                            1 &&
                    random2D(
                        centerX +
                            dx +
                            centerY,

                        centerZ +
                            dz,

                        salt
                    ) <
                        0.52
                ) {

                    continue;

                }

                addTreeLeaf(
                    scene,
                    blocks,
                    leaves,

                    centerX +
                        dx,

                    centerY +
                        dy,

                    centerZ +
                        dz
                );

            }

        }

    }

}

function generateTree(
    scene,
    blocks,
    x,
    groundY,
    z,
    treeType
) {

    const {
        log,
        leaves
    } =
        getTreeBlocks(
            treeType
        );

    const randomHeight =
        random2D(
            x,
            z,
            5003
        );

    if (
        treeType ===
        'giant_spruce'
    ) {

        const treeHeight =
            14 +
            Math.floor(
                randomHeight *
                9
            );

        // Tall readable trunk like old-growth conifers. The lower trunk stays
        // relatively clean so the silhouette reads from far away.
        for (
            let y = 1;
            y <= treeHeight;
            y++
        ) {
            addGeneratedBlock(
                scene,
                blocks,
                x,
                groundY + y,
                z,
                log
            );
        }

        const canopyStart =
            Math.max(
                6,
                treeHeight - 12
            );

        for (
            let level = canopyStart;
            level <= treeHeight;
            level += 2
        ) {
            const fromTop =
                treeHeight - level;

            const radius =
                fromTop >= 9
                    ? 4
                    : fromTop >= 5
                        ? 3
                        : fromTop >= 2
                            ? 2
                            : 1;

            const worldY =
                groundY + level;

            // Layered, irregular conifer skirts. Remove corners and a
            // deterministic subset of edge leaves to keep the canopy detailed
            // instead of looking like stacked solid discs.
            for (
                let dx = -radius;
                dx <= radius;
                dx++
            ) {
                for (
                    let dz = -radius;
                    dz <= radius;
                    dz++
                ) {
                    const manhattan =
                        Math.abs(dx) +
                        Math.abs(dz);

                    if (
                        manhattan >
                        radius + 1
                    ) {
                        continue;
                    }

                    if (
                        Math.abs(dx) === radius &&
                        Math.abs(dz) === radius
                    ) {
                        continue;
                    }

                    if (
                        manhattan >= radius + 1 &&
                        random2D(
                            x + dx + level * 7,
                            z + dz - level * 5,
                            5219
                        ) < 0.42
                    ) {
                        continue;
                    }

                    if (dx === 0 && dz === 0) {
                        continue;
                    }

                    addGeneratedBlock(
                        scene,
                        blocks,
                        x + dx,
                        worldY,
                        z + dz,
                        leaves
                    );

                    if (
                        radius >= 3 &&
                        manhattan <= radius &&
                        random2D(
                            x + dx,
                            z + dz,
                            5231 + level
                        ) > 0.68
                    ) {
                        addGeneratedBlock(
                            scene,
                            blocks,
                            x + dx,
                            worldY - 1,
                            z + dz,
                            leaves
                        );
                    }
                }
            }

            // Visible branch bones on alternating levels add the same layered
            // structure seen in real spruce/pine silhouettes.
            const branchLength =
                Math.max(
                    1,
                    radius - 1
                );

            const branchAxis =
                (
                    Math.floor(
                        random2D(
                            x,
                            z,
                            5251 + level
                        ) * 2
                    )
                ) === 0;

            for (
                let step = 1;
                step <= branchLength;
                step++
            ) {
                const bx =
                    branchAxis
                        ? step
                        : 0;
                const bz =
                    branchAxis
                        ? 0
                        : step;

                addGeneratedBlock(
                    scene,
                    blocks,
                    x + bx,
                    worldY,
                    z + bz,
                    log
                );

                addGeneratedBlock(
                    scene,
                    blocks,
                    x - bx,
                    worldY,
                    z - bz,
                    log
                );
            }
        }

        addLeafBlob(
            scene,
            blocks,
            leaves,
            x,
            groundY + treeHeight + 1,
            z,
            1,
            5297
        );

        addGeneratedBlock(
            scene,
            blocks,
            x,
            groundY + treeHeight + 2,
            z,
            leaves
        );

        return;

    }

    if (
        treeType ===
        'giant_jungle'
    ) {

        const treeHeight =
            12 +
            Math.floor(
                randomHeight *
                7
            );

        for (
            let y = 1;
            y <= treeHeight;
            y++
        ) {

            addGeneratedBlock(
                scene,
                blocks,
                x,
                groundY + y,
                z,
                log
            );

            if (y <= treeHeight - 3 && y % 2 === 0) {
                addGeneratedBlock(
                    scene,
                    blocks,
                    x + 1,
                    groundY + y,
                    z,
                    log
                );
            }

        }

        for (
            let index = 0;
            index < 4;
            index++
        ) {
            const directions = [
                [1, 0],
                [-1, 0],
                [0, 1],
                [0, -1]
            ];
            const [dx, dz] = directions[index];
            const branchY = groundY + treeHeight - 4 - (index % 2);
            for (let step = 1; step <= 3; step++) {
                addGeneratedBlock(
                    scene,
                    blocks,
                    x + dx * step,
                    branchY + (step > 1 ? 1 : 0),
                    z + dz * step,
                    log
                );
            }
            addLeafBlob(
                scene,
                blocks,
                leaves,
                x + dx * 3,
                branchY + 2,
                z + dz * 3,
                3,
                6621 + index * 17
            );
        }

        addLeafBlob(
            scene,
            blocks,
            leaves,
            x,
            groundY + treeHeight,
            z,
            4,
            6651
        );

        addLeafBlob(
            scene,
            blocks,
            leaves,
            x,
            groundY + treeHeight + 3,
            z,
            2,
            6667
        );

        return;

    }

    if (
        treeType ===
        'giant_oak'
    ) {

        const treeHeight =
            9 +
            Math.floor(
                randomHeight *
                5
            );

        for (
            let y = 1;
            y <= treeHeight;
            y++
        ) {
            addGeneratedBlock(
                scene,
                blocks,
                x,
                groundY + y,
                z,
                log
            );
        }

        const directions = [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1]
        ];

        for (
            let index = 0;
            index < 4;
            index++
        ) {
            if (
                random2D(
                    x + index * 13,
                    z - index * 17,
                    6921
                ) < 0.18
            ) {
                continue;
            }
            const [dx, dz] = directions[index];
            const branchY = groundY + treeHeight - 3 + (index % 2);
            for (let step = 1; step <= 2; step++) {
                addGeneratedBlock(
                    scene,
                    blocks,
                    x + dx * step,
                    branchY + (step === 2 ? 1 : 0),
                    z + dz * step,
                    log
                );
            }
            addLeafBlob(
                scene,
                blocks,
                leaves,
                x + dx * 2,
                branchY + 2,
                z + dz * 2,
                2,
                6941 + index * 19
            );
        }

        addLeafBlob(
            scene,
            blocks,
            leaves,
            x,
            groundY + treeHeight,
            z,
            3,
            7001
        );
        addLeafBlob(
            scene,
            blocks,
            leaves,
            x,
            groundY + treeHeight + 2,
            z,
            2,
            7011
        );
        return;

    }

    if (
        treeType ===
        'giant_birch'
    ) {

        const treeHeight =
            10 +
            Math.floor(
                randomHeight *
                4
            );

        for (
            let y = 1;
            y <= treeHeight;
            y++
        ) {
            addGeneratedBlock(
                scene,
                blocks,
                x,
                groundY + y,
                z,
                log
            );
        }

        for (
            let index = 0;
            index < 3;
            index++
        ) {
            const directions = [
                [1, 0],
                [-1, 0],
                [0, 1],
                [0, -1]
            ];
            const [dx, dz] = directions[Math.floor(random2D(x + index * 7, z - index * 9, 6963) * 4)];
            const branchY = groundY + treeHeight - 2 - (index % 2);
            addGeneratedBlock(
                scene,
                blocks,
                x + dx,
                branchY,
                z + dz,
                log
            );
            addLeafBlob(
                scene,
                blocks,
                leaves,
                x + dx * 2,
                branchY + 1,
                z + dz * 2,
                2,
                6981 + index * 23
            );
        }

        addLeafBlob(
            scene,
            blocks,
            leaves,
            x,
            groundY + treeHeight,
            z,
            2,
            7031
        );
        addLeafBlob(
            scene,
            blocks,
            leaves,
            x,
            groundY + treeHeight + 2,
            z,
            1,
            7049
        );
        return;

    }

    if (
        treeType ===
        'spruce'
    ) {

        const treeHeight =
            5 +
            Math.floor(
                randomHeight *
                4
            );

        for (
            let y = 1;
            y <= treeHeight;
            y++
        ) {

            addGeneratedBlock(
                scene,
                blocks,
                x,
                groundY +
                    y,
                z,
                log
            );

        }

        for (
            let level = 0;
            level < 6;
            level++
        ) {

            const y =
                groundY +
                treeHeight -
                4 +
                level;

            const radius =
                level >=
                    4
                    ? 1
                    : (
                        level %
                            2 ===
                        0
                            ? 2
                            : 1
                    );

            for (
                let dx = -radius;
                dx <= radius;
                dx++
            ) {

                for (
                    let dz = -radius;
                    dz <= radius;
                    dz++
                ) {

                    if (
                        Math.abs(
                            dx
                        ) +
                        Math.abs(
                            dz
                        ) >
                        radius +
                            1
                    ) {

                        continue;

                    }

                    if (
                        dx === 0 &&
                        dz === 0 &&
                        y <=
                            groundY +
                                treeHeight
                    ) {

                        continue;

                    }

                    addGeneratedBlock(
                        scene,
                        blocks,

                        x +
                            dx,

                        y,

                        z +
                            dz,

                        leaves
                    );

                }

            }

        }

        addGeneratedBlock(
            scene,
            blocks,
            x,
            groundY +
                treeHeight +
                1,
            z,
            leaves
        );

        return;

    }

    if (
        treeType ===
        'cherry'
    ) {

        const treeHeight =
            5 +
            Math.floor(
                randomHeight *
                3
            );

        for (
            let y = 1;
            y <= treeHeight;
            y++
        ) {

            addGeneratedBlock(
                scene,
                blocks,
                x,
                groundY +
                    y,
                z,
                log
            );

        }

        const directions = [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1]
        ];

        for (
            let index = 0;
            index <
                directions.length;
            index++
        ) {

            if (
                random2D(
                    x +
                        index *
                            17,

                    z -
                        index *
                            11,

                    6201
                ) <
                0.20
            ) {

                continue;

            }

            const [
                dx,
                dz
            ] =
                directions[
                    index
                ];

            const branchY =
                groundY +
                treeHeight -
                2 +
                (
                    index %
                    2
                );

            for (
                let step = 1;
                step <= 2;
                step++
            ) {

                addGeneratedBlock(
                    scene,
                    blocks,

                    x +
                        dx *
                            step,

                    branchY +
                        (
                            step ===
                                2
                                ? 1
                                : 0
                        ),

                    z +
                        dz *
                            step,

                    log
                );

            }

            addLeafBlob(
                scene,
                blocks,
                leaves,

                x +
                    dx *
                        2,

                branchY +
                    2,

                z +
                    dz *
                        2,

                2,

                6301 +
                    index *
                        31
            );

        }

        addLeafBlob(
            scene,
            blocks,
            leaves,
            x,
            groundY +
                treeHeight +
                1,
            z,
            3,
            6401
        );

        addLeafBlob(
            scene,
            blocks,
            leaves,
            x,
            groundY +
                treeHeight +
                3,
            z,
            2,
            6407
        );

        return;

    }

    if (
        treeType ===
        'dark_oak'
    ) {

        const treeHeight =
            5 +
            Math.floor(
                randomHeight *
                3
            );

        for (
            let y = 1;
            y <= treeHeight;
            y++
        ) {

            addGeneratedBlock(
                scene,
                blocks,
                x,
                groundY +
                    y,
                z,
                log
            );

            addGeneratedBlock(
                scene,
                blocks,
                x + 1,
                groundY +
                    y,
                z,
                log
            );

            addGeneratedBlock(
                scene,
                blocks,
                x,
                groundY +
                    y,
                z + 1,
                log
            );

            addGeneratedBlock(
                scene,
                blocks,
                x + 1,
                groundY +
                    y,
                z + 1,
                log
            );

        }

        addLeafBlob(
            scene,
            blocks,
            leaves,
            x,
            groundY +
                treeHeight +
                1,
            z,
            3,
            6501
        );

        addLeafBlob(
            scene,
            blocks,
            leaves,
            x + 1,
            groundY +
                treeHeight +
                2,
            z + 1,
            2,
            6509
        );

        return;

    }

    if (
        treeType ===
        'jungle'
    ) {

        const treeHeight =
            7 +
            Math.floor(
                randomHeight *
                5
            );

        for (
            let y = 1;
            y <= treeHeight;
            y++
        ) {

            addGeneratedBlock(
                scene,
                blocks,
                x,
                groundY +
                    y,
                z,
                log
            );

        }

        addLeafBlob(
            scene,
            blocks,
            leaves,
            x,
            groundY +
                treeHeight,
            z,
            3,
            6601
        );

        addLeafBlob(
            scene,
            blocks,
            leaves,
            x,
            groundY +
                treeHeight +
                2,
            z,
            2,
            6611
        );

        return;

    }

    if (
        treeType ===
        'mangrove'
    ) {

        const treeHeight =
            5 +
            Math.floor(
                randomHeight *
                3
            );

        for (
            const [
                dx,
                dz
            ]
            of [
                [1, 0],
                [-1, 0],
                [0, 1],
                [0, -1]
            ]
        ) {

            addGeneratedBlock(
                scene,
                blocks,
                x + dx,
                groundY +
                    1,
                z + dz,
                'mangrove_roots'
            );

            addGeneratedBlock(
                scene,
                blocks,
                x + dx,
                groundY +
                    2,
                z + dz,
                log
            );

        }

        for (
            let y = 1;
            y <= treeHeight;
            y++
        ) {

            addGeneratedBlock(
                scene,
                blocks,
                x,
                groundY +
                    y,
                z,
                log
            );

        }

        addLeafBlob(
            scene,
            blocks,
            leaves,
            x,
            groundY +
                treeHeight +
                1,
            z,
            3,
            6701
        );

        return;

    }

    if (
        treeType ===
        'acacia'
    ) {

        const treeHeight =
            4 +
            Math.floor(
                randomHeight *
                3
            );

        for (
            let y = 1;
            y <= treeHeight;
            y++
        ) {

            addGeneratedBlock(
                scene,
                blocks,
                x,
                groundY +
                    y,
                z,
                log
            );

        }

        const direction =
            random2D(
                x,
                z,
                6801
            ) >
            0.5
                ? 1
                : -1;

        addGeneratedBlock(
            scene,
            blocks,
            x +
                direction,
            groundY +
                treeHeight,
            z,
            log
        );

        addGeneratedBlock(
            scene,
            blocks,
            x +
                direction *
                    2,
            groundY +
                treeHeight +
                1,
            z,
            log
        );

        addLeafBlob(
            scene,
            blocks,
            leaves,
            x +
                direction *
                    2,
            groundY +
                treeHeight +
                2,
            z,
            2,
            6811
        );

        addLeafBlob(
            scene,
            blocks,
            leaves,
            x,
            groundY +
                treeHeight +
                1,
            z,
            2,
            6821
        );

        return;

    }

    if (
        treeType === 'oak' ||
        treeType === 'birch'
    ) {

        const birch =
            treeType === 'birch';

        const treeHeight =
            (birch ? 6 : 5) +
            Math.floor(
                randomHeight *
                (birch ? 4 : 3)
            );

        for (
            let y = 1;
            y <= treeHeight;
            y++
        ) {
            addGeneratedBlock(
                scene,
                blocks,
                x,
                groundY + y,
                z,
                log
            );
        }

        const branchCount =
            birch
                ? 2
                : 3;

        for (
            let index = 0;
            index < branchCount;
            index++
        ) {
            const angleIndex =
                Math.floor(
                    random2D(
                        x + index * 19,
                        z - index * 23,
                        6953
                    ) * 4
                );

            const directions = [
                [1, 0],
                [-1, 0],
                [0, 1],
                [0, -1]
            ];

            const [dx, dz] =
                directions[angleIndex];

            const branchY =
                groundY +
                treeHeight -
                2 +
                (index % 2);

            addGeneratedBlock(
                scene,
                blocks,
                x + dx,
                branchY,
                z + dz,
                log
            );

            addLeafBlob(
                scene,
                blocks,
                leaves,
                x + dx * 2,
                branchY + 1,
                z + dz * 2,
                birch
                    ? 1
                    : index === 0
                        ? 2
                        : 1,
                6971 + index * 17
            );
        }

        addLeafBlob(
            scene,
            blocks,
            leaves,
            x,
            groundY + treeHeight,
            z,
            2,
            7013
        );

        addLeafBlob(
            scene,
            blocks,
            leaves,
            x,
            groundY + treeHeight + 2,
            z,
            1,
            7027
        );

        return;

    }

    const treeHeight =
        TREE_MIN_HEIGHT +
        Math.floor(
            randomHeight *
            (
                TREE_MAX_HEIGHT -
                TREE_MIN_HEIGHT +
                1
            )
        );

    for (
        let y = 1;
        y <= treeHeight;
        y++
    ) {

        addGeneratedBlock(
            scene,
            blocks,
            x,
            groundY +
                y,
            z,
            log
        );

    }

    const leafStart =
        groundY +
        treeHeight -
        2;

    const leafTop =
        groundY +
        treeHeight +
        2;

    for (
        let y = leafStart;
        y <= leafTop;
        y++
    ) {

        const relativeY =
            y -
            leafStart;

        const radius =
            relativeY >=
                3
                ? 1
                : 2;

        for (
            let dx = -radius;
            dx <= radius;
            dx++
        ) {

            for (
                let dz = -radius;
                dz <= radius;
                dz++
            ) {

                const distance =
                    Math.abs(
                        dx
                    ) +
                    Math.abs(
                        dz
                    );

                if (
                    distance >
                    radius +
                        1
                ) {

                    continue;

                }

                if (
                    distance ===
                        radius +
                            1 &&
                    random2D(
                        x +
                            dx +
                            y,

                        z +
                            dz,

                        6011
                    ) <
                        0.45
                ) {

                    continue;

                }

                if (
                    dx === 0 &&
                    dz === 0 &&
                    y <=
                        groundY +
                            treeHeight
                ) {

                    continue;

                }

                addGeneratedBlock(
                    scene,
                    blocks,
                    x + dx,
                    y,
                    z + dz,
                    leaves
                );

            }

        }

    }

}

function removeChunkRender(
    scene,
    chunkKey
) {
    const group =
        scene.userData
            .blockChunkMeshes
            ?.get(chunkKey);

    if (!group) {
        return;
    }

    group.traverse(
        object => {
            if (
                object.isInstancedMesh &&
                typeof object.dispose ===
                    'function'
            ) {
                object.dispose();
            }

            if (
                object.userData
                    ?.ownsVoxelGeometry &&
                object.geometry
            ) {
                object.geometry
                    .dispose();
            }

            // Fluid meshes own dynamically rebuilt BufferGeometry. Materials
            // are registry/cache resources and must stay shared.
            if (
                object.userData?.isFluidRenderMesh &&
                object.geometry
            ) {
                object.geometry.dispose();
            }
        }
    );

    scene.userData
        .blockRenderRoot
        .remove(group);

    scene.userData
        .blockChunkMeshes
        .delete(chunkKey);
}

function shouldShowChunk(
    scene,
    chunkX,
    chunkZ
) {
    const playerPosition =
        scene.userData
            .blockRenderCenter;

    if (!playerPosition) {
        return true;
    }

    const maxDistance =
        scene.userData
            .renderDistanceBlocks;

    const centerX =
        chunkX *
            CHUNK_SIZE +
        CHUNK_SIZE * 0.5;

    const centerZ =
        chunkZ *
            CHUNK_SIZE +
        CHUNK_SIZE * 0.5;

    const dx =
        centerX -
        playerPosition.x;

    const dz =
        centerZ -
        playerPosition.z;

    const visibleDistance =
        maxDistance +
        CHUNK_SIZE *
            Math.SQRT1_2;

    return (
        dx * dx +
            dz * dz <=
        visibleDistance *
            visibleDistance
    );
}

function rebuildRenderMeshList(
    scene
) {
    const meshes = [];

    for (
        const group of
        scene.userData
            .blockChunkMeshes
            .values()
    ) {
        for (
            const child of
            group.children
        ) {
            if (
                child.isInstancedMesh
            ) {
                meshes.push(
                    child
                );
            }
        }
    }

    scene.userData
        .blockRenderMeshes =
        meshes;
}

function collectVoxelLightSources(
    scene,
    chunkX,
    chunkZ
) {
    const blockMap =
        scene.userData.blockMap;

    const blockChunks =
        scene.userData.blockChunks;

    if (
        !blockMap ||
        !blockChunks
    ) {
        return [];
    }

    const sources = [];

    for (let dx = -1; dx <= 1; dx++) {
        for (let dz = -1; dz <= 1; dz++) {
            const neighborKey =
                getChunkKey(
                    chunkX + dx,
                    chunkZ + dz
                );

            const keys =
                blockChunks.get(
                    neighborKey
                );

            if (!keys) {
                continue;
            }

            for (const key of keys) {
                const block =
                    blockMap.get(key);

                if (
                    !block ||
                    block.visible === false
                ) {
                    continue;
                }

                const blockType =
                    block.userData
                        ?.blockType;

                const level =
                    getVoxelEmissionLevel(
                        blockType
                    );

                if (level <= 0) {
                    continue;
                }

                sources.push({
                    x: block.position.x,
                    y: block.position.y,
                    z: block.position.z,
                    level,
                    blockType
                });
            }
        }
    }

    return sources;
}

function rebuildChunkRender(
    scene,
    chunkX,
    chunkZ
) {
    ensureWorldStores(scene);

    const chunkKey =
        getChunkKey(
            chunkX,
            chunkZ
        );

    removeChunkRender(
        scene,
        chunkKey
    );

    const blockMap =
        scene.userData.blockMap;

    const geometry =
        scene.userData
            .blockGeometry;

    const keys =
        scene.userData
            .blockChunks
            .get(chunkKey);

    if (
        !blockMap ||
        !geometry ||
        !keys ||
        keys.size === 0
    ) {
        return;
    }

    const byType =
        new Map();

    let renderMinY = Infinity;
    let renderMaxY = -Infinity;

    for (
        const key of keys
    ) {
        const block =
            blockMap.get(key);

        if (
            !block ||
            !block.visible
        ) {
            continue;
        }

        renderMinY =
            Math.min(
                renderMinY,
                block.position.y
            );

        renderMaxY =
            Math.max(
                renderMaxY,
                block.position.y
            );

        const blockType =
            block.userData
                .blockType;

        let list =
            byType.get(
                blockType
            );

        if (!list) {
            list = [];

            byType.set(
                blockType,
                list
            );
        }

        list.push({
            key,
            block
        });
    }

    if (
        byType.size === 0
    ) {
        return;
    }

    const originX =
        chunkX *
        CHUNK_SIZE;

    const originZ =
        chunkZ *
        CHUNK_SIZE;

    const lightSources =
        collectVoxelLightSources(
            scene,
            chunkX,
            chunkZ
        );

    const voxelLighting =
        createVoxelLightingSampler(
            blockMap,
            {
                getSurfaceY:
                    (x, z) =>
                        getTerrainProfileCached(
                            scene,
                            x,
                            z
                        ).height,
                lightSources,
                bounds: {
                    minX: originX - 15,
                    maxX:
                        originX +
                        CHUNK_SIZE - 1 +
                        15,
                    minY:
                        Math.floor(
                            renderMinY
                        ) - 15,
                    maxY:
                        Math.ceil(
                            renderMaxY
                        ) + 15,
                    minZ: originZ - 15,
                    maxZ:
                        originZ +
                        CHUNK_SIZE - 1 +
                        15
                }
            }
        );

    const group =
        new THREE.Group();

    group.name =
        `block-chunk-${chunkX}-${chunkZ}`;

    group.position.set(
        originX,
        0,
        originZ
    );

    group.userData.chunkX =
        chunkX;

    group.userData.chunkZ =
        chunkZ;

    group.visible =
        shouldShowChunk(
            scene,
            chunkX,
            chunkZ
        );

    const shadowCenter =
        scene.userData.blockRenderCenter;

    const chunkCenterX =
        originX +
        CHUNK_SIZE * 0.5;

    const chunkCenterZ =
        originZ +
        CHUNK_SIZE * 0.5;

    const nearLeafShadow =
        !shadowCenter ||
        (
            (chunkCenterX - shadowCenter.x) ** 2 +
            (chunkCenterZ - shadowCenter.z) ** 2
        ) <= 56 * 56;

    for (
        const [
            blockType,
            entries
        ] of byType
    ) {
        const modelKind =
            getBlockModelKind(
                blockType
            );

        const crossPlant =
            modelKind ===
            BLOCK_MODEL_KIND.CROSS;

        const tallCrossPlant =
            modelKind ===
            BLOCK_MODEL_KIND.TALL_CROSS;

        const groundCover =
            modelKind ===
            BLOCK_MODEL_KIND.GROUND_COVER;

        const torch =
            modelKind ===
            BLOCK_MODEL_KIND.TORCH;

        const lantern =
            modelKind ===
            BLOCK_MODEL_KIND.LANTERN;

        const slab =
            modelKind ===
            BLOCK_MODEL_KIND.SLAB;

        const decorativePlant =
            crossPlant ||
            tallCrossPlant ||
            groundCover ||
            torch ||
            lantern;

        const baseRenderGeometry =
            tallCrossPlant
                ? tallCrossPlantGeometry
                : crossPlant
                    ? crossPlantGeometry
                    : groundCover
                    ? groundCoverGeometry
                    : torch
                        ? getTorchGeometry(blockType)
                        : lantern
                            ? lanternGeometry
                            : slab
                                ? slabGeometry
                                : geometry;

        const resources =
            getBlockInstancedResources(
                blockType,
                baseRenderGeometry
            );

        const liquid =
            isBlockLiquid(
                blockType
            );

        let renderGeometry =
            resources.geometry;

        let renderMaterial =
            resources.material;

if (
    decorativePlant
) {

    const materials =
        Array.isArray(
            renderMaterial
        )
            ? renderMaterial
            : [
                renderMaterial
            ];

    for (
        const material
        of materials
    ) {

        prepareCutoutMaterial(
            material
        );

    }

}

if (
    liquid
) {
    const definition =
        getFluidDefinitionForBlockType(
            blockType
        );

    const topResources =
        getBlockInstancedResources(
            definition?.renderTopBlock || blockType,
            waterTopGeometry
        );

    const sideResources =
        getBlockInstancedResources(
            definition?.renderSideBlock || blockType,
            waterSideGeometry
        );

    const topMaterial =
        Array.isArray(topResources.material)
            ? topResources.material[0]
            : topResources.material;

    const sideMaterial =
        Array.isArray(sideResources.material)
            ? sideResources.material[0]
            : sideResources.material;

    const fluidMesh =
        createFluidChunkMesh({
            blockMap,
            entries,
            blockType,
            originX,
            originZ,
            topMaterial,
            sideMaterial
        });

    if (fluidMesh) {
        group.add(fluidMesh);
    }

    continue;
}

const instanceGeometry =
    renderGeometry.clone();

const voxelLightA =
    new Float32Array(
        entries.length * 4
    );

const voxelLightB =
    new Float32Array(
        entries.length * 4
    );

instanceGeometry.setAttribute(
    'instanceVoxelLightA',
    new THREE.InstancedBufferAttribute(
        voxelLightA,
        4
    )
);

instanceGeometry.setAttribute(
    'instanceVoxelLightB',
    new THREE.InstancedBufferAttribute(
        voxelLightB,
        4
    )
);

const mesh =
    new THREE.InstancedMesh(
        instanceGeometry,
        renderMaterial,
        entries.length
    );

mesh.userData.ownsVoxelGeometry =
    true;

if (
    liquid
) {
    mesh.renderOrder =
        10;
}

        mesh.name =
            `blocks-${blockType}`;

        mesh.castShadow =
    !liquid &&
    !decorativePlant &&
    (
        !String(blockType).includes('leaves') ||
        nearLeafShadow
    );

        mesh.receiveShadow =
            true;

        mesh.instanceMatrix
            .setUsage(
                THREE.StaticDrawUsage
            );

        const instanceKeys =
            new Array(
                entries.length
            );

        for (
            let index = 0;
            index <
                entries.length;
            index++
        ) {
            const {
                key,
                block
            } =
                entries[index];

 instanceMatrix
     .makeTranslation(
         block.position.x - originX,
         liquid
             ? block.position.y + 0.501
             : block.position.y,
         block.position.z - originZ
     );

            mesh.setMatrixAt(
                index,
                instanceMatrix
            );

            instanceKeys[index] =
                key;

            const light =
                voxelLighting.sample(
                    block.position.x,
                    block.position.y,
                    block.position.z
                );

            const lightOffset =
                index * 4;

            voxelLightA[
                lightOffset
            ] =
                light.px;

            voxelLightA[
                lightOffset + 1
            ] =
                light.nx;

            voxelLightA[
                lightOffset + 2
            ] =
                light.py;

            voxelLightA[
                lightOffset + 3
            ] =
                light.ny;

            voxelLightB[
                lightOffset
            ] =
                light.pz;

            voxelLightB[
                lightOffset + 1
            ] =
                light.nz;

            voxelLightB[
                lightOffset + 2
            ] =
                1;

            voxelLightB[
                lightOffset + 3
            ] =
                1;

            instanceColor.setHex(
                block.userData
                    .tintColor ??
                    0xffffff
            );

            const naturalTone =
                getNaturalBlockTone(
                    blockType,
                    block.position.x,
                    block.position.y,
                    block.position.z
                );

            instanceColor
                .multiplyScalar(
                    naturalTone
                );

            mesh.setColorAt(
                index,
                instanceColor
            );
        }

        mesh.instanceMatrix
            .needsUpdate =
            true;

        instanceGeometry
            .getAttribute(
                'instanceVoxelLightA'
            )
            .needsUpdate =
            true;

        instanceGeometry
            .getAttribute(
                'instanceVoxelLightB'
            )
            .needsUpdate =
            true;

        if (
            mesh.instanceColor
        ) {
            mesh.instanceColor
                .needsUpdate =
                true;
        }

        mesh.userData.blockType =
            blockType;

        mesh.userData.instanceKeys =
            instanceKeys;

        mesh.userData
            .isBlockInstances =
            true;

        mesh.computeBoundingBox?.();
        mesh.computeBoundingSphere?.();

        group.add(mesh);
    }

    scene.userData
        .blockRenderRoot
        .add(group);

    scene.userData
        .blockChunkMeshes
        .set(
            chunkKey,
            group
        );
}

function refreshChunkVisibility(
    scene,
    chunkX,
    chunkZ
) {
    const chunkKey =
        getChunkKey(
            chunkX,
            chunkZ
        );

    const keys =
        scene.userData
            .blockChunks
            .get(chunkKey);

    if (!keys) {
        return;
    }

    for (
        const key of keys
    ) {
        const block =
            scene.userData
                .blockMap
                .get(key);

        updateBlockVisibility(
            block,
            scene.userData.blockMap
        );
    }
}

function refreshAroundChunk(
    scene,
    chunkX,
    chunkZ,
    rebuild = true
) {
    const chunks = [
        [
            chunkX,
            chunkZ
        ],

        [
            chunkX + 1,
            chunkZ
        ],

        [
            chunkX - 1,
            chunkZ
        ],

        [
            chunkX,
            chunkZ + 1
        ],

        [
            chunkX,
            chunkZ - 1
        ]
    ];

    for (
        const [
            cx,
            cz
        ] of chunks
    ) {
        refreshChunkVisibility(
            scene,
            cx,
            cz
        );
    }

    if (rebuild) {
        for (
            const [
                cx,
                cz
            ] of chunks
        ) {
            if (
                scene.userData
                    .blockChunks
                    .has(
                        getChunkKey(
                            cx,
                            cz
                        )
                    )
            ) {
                rebuildChunkRender(
                    scene,
                    cx,
                    cz
                );
            }
        }

        rebuildRenderMeshList(
            scene
        );
    }
}

const BIOME_DECORATION_DENSITY = Object.freeze({
    plains: 2.22,
    sunflower_plains: 2.36,
    meadow: 2.48,
    cherry_grove: 1.96,
    lavender_fields: 2.82,
    forest: 1.92,
    conifer_forest: 1.96,
    flower_forest: 2.68,
    birch_forest: 1.94,
    savanna: 1.64,
    taiga: 1.62,
    old_growth_taiga: 1.62,
    jungle: 1.72,
    sparse_jungle: 1.66,
    swamp: 1.62,
    mangrove_swamp: 1.56,
    desert: 1.04
});

function isDesertCactusAnchor(
    x,
    z
) {

    // Cacti behave more like sparse desert trees than ground cover. One
    // deterministic anchor per broad cell prevents the old wall-of-cactus
    // look while keeping occasional small clusters in the landscape.
    const spacing = 8;
    const margin = 2;
    const usable = spacing - margin * 2;
    const cellX = Math.floor(x / spacing);
    const cellZ = Math.floor(z / spacing);
    const anchorX = cellX * spacing + margin + Math.floor(
        random2D(cellX, cellZ, 7147) * usable
    );
    const anchorZ = cellZ * spacing + margin + Math.floor(
        random2D(cellX, cellZ, 7151) * usable
    );

    return (
        x === anchorX &&
        z === anchorZ &&
        random2D(cellX, cellZ, 7159) < 0.82
    );

}

function chooseBiomeDecoration(
    biome,
    x,
    z
) {

    const decorations =
        biome?.decorations ||
        [];

    if (
        decorations.length ===
        0
    ) {

        return null;

    }

    const biomeId = String(biome?.id || '');

    if (
        biomeId === 'desert' &&
        isDesertCactusAnchor(x, z)
    ) {
        return 'cactus';
    }

    const roll =
        random2D(
            x,
            z,
            7103
        );

    const baseDensity =
        BIOME_DECORATION_DENSITY[
            biome?.id
        ] ||
        1;

    // Keep the landscape lush without turning every column into uniform noise.
    // Broad deterministic fertility patches create flower/grass-rich pockets
    // separated by calmer breathing spaces, closer to a hand-authored RPG map.
    const broadFertility = random2D(
        Math.floor(x / 18),
        Math.floor(z / 18),
        7121
    );
    const localFertility = random2D(
        Math.floor(x / 7),
        Math.floor(z / 7),
        7133
    );
    const fertility = THREE.MathUtils.clamp(
        0.70 + broadFertility * 0.48 + (localFertility - 0.5) * 0.20,
        0.62,
        1.34
    );
    const density = baseDensity * fertility;

    let cursor =
        0;

    for (
        const decoration
        of decorations
    ) {

        if (
            biomeId === 'desert' &&
            decoration.block === 'cactus'
        ) {
            continue;
        }

        cursor +=
            (
                Number(
                    decoration.chance
                ) ||
                0
            ) *
            density;

        if (
            roll <
            cursor
        ) {

            return (
                decoration.block ||
                null
            );

        }

    }

    return null;

}

function canDecorateSurface(
    scene,
    x,
    groundY,
    z
) {

    const ground =
        scene.userData
            .blockMap
            .get(
                getBlockKey(
                    x,
                    groundY,
                    z
                )
            );

    if (
        !ground ||
        isBlockLiquid(
            ground.userData
                ?.blockType
        )
    ) {

        return false;

    }

    const above =
        scene.userData
            .blockMap
            .get(
                getBlockKey(
                    x,
                    groundY +
                        1,
                    z
                )
            );

    return !above;

}

function generateSurfaceDecoration(
    scene,
    blocks,
    candidate
) {

    const {
        x,
        z,
        groundY,
        blockType
    } =
        candidate;

    if (
        !blockType ||
        !canDecorateSurface(
            scene,
            x,
            groundY,
            z
        )
    ) {

        return;

    }

    if (blockType === 'cactus') {
        const height =
            2 +
            Math.floor(
                random2D(
                    x,
                    z,
                    7351
                ) * 3
            );

        for (
            let offsetY = 1;
            offsetY <= height;
            offsetY++
        ) {
            addGeneratedBlock(
                scene,
                blocks,
                x,
                groundY + offsetY,
                z,
                'cactus'
            );
        }

        if (
            random2D(
                x,
                z,
                7369
            ) > 0.78
        ) {
            addGeneratedBlock(
                scene,
                blocks,
                x,
                groundY + height + 1,
                z,
                'cactus_flower'
            );
        }

        return;
    }

    addGeneratedBlock(
        scene,
        blocks,
        x,
        groundY +
            1,
        z,
        blockType
    );

}

function generateUndergroundSurfaces(
    scene,
    blocks,
    chunkX,
    chunkZ,
    columnStart = 0,
    columnCount =
        (CHUNK_SIZE + 2) *
        (CHUNK_SIZE + 2),
    includeCaveDetails = true
) {

    if (includeCaveDetails) {
        generateCaveDetails(
            scene,
            blocks,
            chunkX,
            chunkZ
        );
    }

    const startX =
        chunkX *
        CHUNK_SIZE;

    const startZ =
        chunkZ *
        CHUNK_SIZE;

    const minX =
        startX;

    const maxX =
        startX +
        CHUNK_SIZE -
        1;

    const minZ =
        startZ;

    const maxZ =
        startZ +
        CHUNK_SIZE -
        1;

    const borderSize =
        CHUNK_SIZE +
        2;

    const totalColumns =
        borderSize *
        borderSize;

    const firstColumn =
        THREE.MathUtils.clamp(
            Math.floor(
                Number(
                    columnStart
                ) ||
                0
            ),
            0,
            totalColumns
        );

    const safeColumnCount =
        Math.max(
            0,
            Math.floor(
                Number(
                    columnCount
                ) ||
                0
            )
        );

    const lastColumn =
        Math.min(
            totalColumns,
            firstColumn +
                safeColumnCount
        );

    for (
        let columnIndex =
            firstColumn;
        columnIndex <
            lastColumn;
        columnIndex++
    ) {
        const x =
            minX -
            1 +
            Math.floor(
                columnIndex /
                borderSize
            );

        const z =
            minZ -
            1 +
            (
                columnIndex %
                borderSize
            );

            const profile =
                getTerrainProfileCached(
                    scene,
                    x,
                    z
                );

            const maxY =
                profile.height;

            for (
                let y =
                    WORLD_MIN_Y +
                    2;

                y <=
                    maxY;

                y++
            ) {

                if (
                    !isUndergroundAir(
                        x,
                        y,
                        z,
                        profile
                    )
                ) {

                    continue;

                }

                for (
                    const [
                        dx,
                        dy,
                        dz
                    ]
                    of UNDERGROUND_DIRECTIONS
                ) {

                    const nx =
                        x +
                        dx;

                    const ny =
                        y +
                        dy;

                    const nz =
                        z +
                        dz;

                    if (
                        nx <
                            minX ||
                        nx >
                            maxX ||
                        nz <
                            minZ ||
                        nz >
                            maxZ
                    ) {

                        continue;

                    }

                    if (
                        ny <
                        WORLD_MIN_Y
                    ) {

                        continue;

                    }

                    const neighborProfile =
                        getTerrainProfileCached(
                            scene,
                            nx,
                            nz
                        );

                    if (
                        ny >
                        neighborProfile
                            .height
                    ) {

                        continue;

                    }

const baseBlockType =
    getGeneratedGroundType(
        neighborProfile,
        nx,
        ny,
        nz
    );

if (
    !baseBlockType
) {

    continue;

}

const surfaceKind =
    dy === -1
        ? 'floor'
        : dy === 1
            ? 'ceiling'
            : 'wall';

const blockType =
    getCaveSurfaceBlockType(
        baseBlockType,
        nx,
        ny,
        nz,
        neighborProfile,
        surfaceKind
    );

addGeneratedBlock(
    scene,
    blocks,
    nx,
    ny,
    nz,
    blockType
);

                }

            }

    }

}

function canPlaceInCaveAir(
    scene,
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

        return false;

    }

    return (
        !scene.userData
            .blockMap
            .has(
                getBlockKey(
                    x,
                    y,
                    z
                )
            )
    );

}

function placeGeneratedCaveBlock(
    scene,
    blocks,
    x,
    y,
    z,
    blockType,
    profile
) {

    if (
        !canPlaceInCaveAir(
            scene,
            x,
            y,
            z,
            profile
        )
    ) {

        return false;

    }

    return Boolean(
        addGeneratedBlock(
            scene,
            blocks,
            x,
            y,
            z,
            blockType
        )
    );

}

function generateFloorDripstone(
    scene,
    blocks,
    x,
    y,
    z,
    profile,
    length
) {

    for (
        let index = 0;
        index < length;
        index++
    ) {

        const py =
            y +
            index;

        let blockType;

        if (
            length === 1 ||
            index ===
                length - 1
        ) {

            blockType =
                'pointed_dripstone_up_tip';

        }
        else if (
            index === 0
        ) {

            blockType =
                'pointed_dripstone_up_base';

        }
        else {

            blockType =
                'pointed_dripstone_up_middle';

        }

        if (
            !placeGeneratedCaveBlock(
                scene,
                blocks,
                x,
                py,
                z,
                blockType,
                profile
            )
        ) {

            break;

        }

    }

}

function generateCeilingDripstone(
    scene,
    blocks,
    x,
    y,
    z,
    profile,
    length
) {

    for (
        let index = 0;
        index < length;
        index++
    ) {

        const py =
            y -
            index;

        let blockType;

        if (
            length === 1 ||
            index ===
                length - 1
        ) {

            blockType =
                'pointed_dripstone_down_tip';

        }
        else if (
            index === 0
        ) {

            blockType =
                'pointed_dripstone_down_base';

        }
        else {

            blockType =
                'pointed_dripstone_down_middle';

        }

        if (
            !placeGeneratedCaveBlock(
                scene,
                blocks,
                x,
                py,
                z,
                blockType,
                profile
            )
        ) {

            break;

        }

    }

}

function generateCaveVine(
    scene,
    blocks,
    x,
    y,
    z,
    profile,
    length
) {

    const lit =
        isCaveVineLit(
            x,
            y,
            z
        );

    for (
        let index = 0;
        index < length;
        index++
    ) {

        const py =
            y -
            index;

        const isTip =
            index ===
            length - 1;

        const blockType =
            isTip &&
            lit
                ? 'cave_vines_plant_lit'
                : 'cave_vines_plant';

        if (
            !placeGeneratedCaveBlock(
                scene,
                blocks,
                x,
                py,
                z,
                blockType,
                profile
            )
        ) {

            break;

        }

    }

}

function generateCaveDetails(
    scene,
    blocks,
    chunkX,
    chunkZ,
    columnStart = 0,
    columnCount =
        CHUNK_SIZE *
        CHUNK_SIZE
) {

    const startX =
        chunkX *
        CHUNK_SIZE;

    const startZ =
        chunkZ *
        CHUNK_SIZE;

    const totalColumns =
        CHUNK_SIZE *
        CHUNK_SIZE;

    const firstColumn =
        THREE.MathUtils.clamp(
            Math.floor(
                Number(
                    columnStart
                ) ||
                0
            ),
            0,
            totalColumns
        );

    const safeColumnCount =
        Math.max(
            0,
            Math.floor(
                Number(
                    columnCount
                ) ||
                0
            )
        );

    const lastColumn =
        Math.min(
            totalColumns,
            firstColumn +
                safeColumnCount
        );

    for (
        let columnIndex =
            firstColumn;
        columnIndex <
            lastColumn;
        columnIndex++
    ) {
        const localX =
            Math.floor(
                columnIndex /
                CHUNK_SIZE
            );

        const localZ =
            columnIndex %
            CHUNK_SIZE;

            const x =
                startX +
                localX;

            const z =
                startZ +
                localZ;

            const profile =
                getTerrainProfileCached(
                    scene,
                    x,
                    z
                );

            for (
                let y =
                    WORLD_MIN_Y +
                        3;

                y <
                    profile.height;

                y++
            ) {

                if (
                    !isUndergroundAir(
                        x,
                        y,
                        z,
                        profile
                    )
                ) {

                    continue;

                }

                const key =
                    getBlockKey(
                        x,
                        y,
                        z
                    );

                if (
                    scene.userData
                        .blockMap
                        .has(
                            key
                        )
                ) {

                    continue;

                }

                const fluid =
                    getCaveFluidType(
                        x,
                        y,
                        z,
                        profile
                    );

                if (fluid) {

                    addGeneratedBlock(
                        scene,
                        blocks,
                        x,
                        y,
                        z,
                        fluid
                    );

                    continue;

                }

                const below =
                    scene.userData
                        .blockMap
                        .get(
                            getBlockKey(
                                x,
                                y - 1,
                                z
                            )
                        );

                const above =
                    scene.userData
                        .blockMap
                        .get(
                            getBlockKey(
                                x,
                                y + 1,
                                z
                            )
                        );

                const hasFloor =
                    Boolean(
                        below &&
                        !isBlockLiquid(
                            below.userData
                                ?.blockType
                        )
                    );

                const hasCeiling =
                    Boolean(
                        above &&
                        !isBlockLiquid(
                            above.userData
                                ?.blockType
                        )
                    );

                if (
                    hasFloor
                ) {

                    const spikeLength =
                        getCaveFloorSpikeLength(
                            x,
                            y,
                            z,
                            profile
                        );

                    if (
                        spikeLength >
                        0
                    ) {

                        generateFloorDripstone(
                            scene,
                            blocks,
                            x,
                            y,
                            z,
                            profile,
                            spikeLength
                        );

                        continue;

                    }

                    const floorDecoration =
                        getCaveFloorDecoration(
                            x,
                            y,
                            z,
                            profile
                        );

                    if (
                        floorDecoration
                    ) {

                        placeGeneratedCaveBlock(
                            scene,
                            blocks,
                            x,
                            y,
                            z,
                            floorDecoration,
                            profile
                        );

                        continue;

                    }

                }

                if (
                    hasCeiling
                ) {

                    const vineLength =
                        getCaveVineLength(
                            x,
                            y,
                            z,
                            profile
                        );

                    if (
                        vineLength >
                        0
                    ) {

                        generateCaveVine(
                            scene,
                            blocks,
                            x,
                            y,
                            z,
                            profile,
                            vineLength
                        );

                        continue;

                    }

                    const spikeLength =
                        getCaveCeilingSpikeLength(
                            x,
                            y,
                            z,
                            profile
                        );

                    if (
                        spikeLength >
                        0
                    ) {

                        generateCeilingDripstone(
                            scene,
                            blocks,
                            x,
                            y,
                            z,
                            profile,
                            spikeLength
                        );

                    }

                }

            }

    }

}

function getStructureWorker() {
    if (
        structureWorkerFailed ||
        typeof Worker === 'undefined'
    ) {
        return null;
    }

    if (structureWorker) {
        return structureWorker;
    }

    try {
        structureWorker = new Worker(
            new URL(
                './structure_worker.js',
                import.meta.url
            ),
            {
                type: 'module',
                name: 'minecraft-structure-worker'
            }
        );

        structureWorker.onmessage = event => {
            const data = event?.data || {};
            const request =
                structureWorkerRequests.get(
                    Number(data.id)
                );

            if (!request) {
                return;
            }

            structureWorkerRequests.delete(
                Number(data.id)
            );

            if (data.error) {
                request.status = 'error';
                request.error = data.error;
                return;
            }

            request.status = 'ready';
            request.operations =
                Array.isArray(data.operations)
                    ? data.operations
                    : [];
        };

        structureWorker.onerror = error => {
            console.warn(
                '[WorldStreaming] Structure worker disabled; using main-thread fallback.',
                error
            );

            structureWorkerFailed = true;

            for (
                const request
                of structureWorkerRequests.values()
            ) {
                request.status = 'error';
                request.error = 'worker_failed';
            }

            structureWorkerRequests.clear();
            structureWorker?.terminate?.();
            structureWorker = null;
        };
    }
    catch (error) {
        console.warn(
            '[WorldStreaming] Structure worker unavailable; using fallback.',
            error
        );
        structureWorkerFailed = true;
        structureWorker = null;
    }

    return structureWorker;
}

function startStructureWorkerRequest(
    chunkX,
    chunkZ
) {
    const worker =
        getStructureWorker();

    if (!worker) {
        return null;
    }

    const id =
        ++structureRequestSerial;

    const request = {
        id,
        status: 'pending',
        operations: null,
        error: null,
        applyIndex: 0
    };

    structureWorkerRequests.set(
        id,
        request
    );

    try {
        worker.postMessage({
            id,
            seed:
                getWorldSeed(),
            chunkX,
            chunkZ,
            chunkSize:
                CHUNK_SIZE
        });
    }
    catch (error) {
        structureWorkerRequests.delete(
            id
        );
        request.status = 'error';
        request.error =
            error?.message ||
            String(error);
    }

    return request;
}

function applyStructureWorkerOperations(
    job,
    limit = STRUCTURE_OPERATIONS_PER_STEP
) {
    const request =
        job.structureRequest;

    if (!request) {
        return true;
    }

    if (request.status === 'pending') {
        return false;
    }

    if (request.status === 'error') {
        generateStructuresForJob(
            job
        );
        job.structureRequest = null;
        return true;
    }

    const operations =
        request.operations || [];

    const end =
        Math.min(
            operations.length,
            request.applyIndex +
                Math.max(1, limit)
        );

    for (
        let index = request.applyIndex;
        index < end;
        index++
    ) {
        const operation =
            operations[index];

        if (!operation) {
            continue;
        }

        if (operation[0] === 1) {
            setGeneratedStructureBlock(
                job.scene,
                job.blocks,
                operation[1],
                operation[2],
                operation[3],
                operation[4]
            );
        }
        else {
            clearGeneratedStructureBlock(
                job.scene,
                job.blocks,
                operation[1],
                operation[2],
                operation[3]
            );
        }
    }

    request.applyIndex = end;

    if (
        request.applyIndex >=
        operations.length
    ) {
        job.structureRequest = null;
        return true;
    }

    return false;
}

function createChunkGenerationJob(
    scene,
    blocks,
    chunkX,
    chunkZ,
    options = {}
) {
    ensureWorldStores(scene);

    const chunkKey =
        getChunkKey(
            chunkX,
            chunkZ
        );

    if (
        scene.userData
            .loadedTerrainChunks
            .has(chunkKey) ||
        scene.userData
            .generatingTerrainChunks
            .has(chunkKey)
    ) {
        return null;
    }

    scene.userData
        .generatingTerrainChunks
        .add(chunkKey);

    const job = {
        scene,
        blocks,
        chunkX,
        chunkZ,
        chunkKey,

        includeUnderground:
            options.includeUnderground !== false,

        undergroundUpgrade:
            false,

        startX:
            chunkX *
            CHUNK_SIZE,

        startZ:
            chunkZ *
            CHUNK_SIZE,

        phase:
            'surface',

        surfaceColumn:
            0,

        caveDetailColumn:
            0,

        caveSurfaceColumn:
            0,

        treeCandidates:
            [],

        decorationCandidates:
            [],

        treeIndex:
            0,

        decorationIndex:
            0,

        editIterator:
            null,

        visibilityIterator:
            null,

        structureRequest:
            null
    };

    // Start expensive deterministic structure planning in parallel with surface
    // and cave generation. By the time this job reaches the structure phase,
    // the worker result is usually ready and main-thread work is reduced to
    // small batches of block placements.
    if (!isSuperflatWorld(scene)) {
        job.structureRequest =
            startStructureWorkerRequest(
                chunkX,
                chunkZ
            );
    }

    return job;
}

function generateChunkSurfaceColumns(
    job,
    columnCount
) {
    const {
        scene,
        blocks,
        startX,
        startZ,
        treeCandidates,
        decorationCandidates
    } = job;

    const totalColumns =
        CHUNK_SIZE *
        CHUNK_SIZE;

    const endColumn =
        Math.min(
            totalColumns,
            job.surfaceColumn +
                columnCount
        );

    while (
        job.surfaceColumn <
        endColumn
    ) {
        const columnIndex =
            job.surfaceColumn++;

        const localX =
            Math.floor(
                columnIndex /
                CHUNK_SIZE
            );

        const localZ =
            columnIndex %
            CHUNK_SIZE;

        const x =
            startX +
            localX;

        const z =
            startZ +
            localZ;

        const profile =
            getTerrainProfileCached(
                scene,
                x,
                z
            );

        const startY =
            getColumnStartY(
                scene,
                x,
                z,
                profile
            );

        for (
            let y =
                startY;
            y <=
                profile.height;
            y++
        ) {
            const generatedType =
                getGeneratedGroundType(
                    profile,
                    x,
                    y,
                    z
                );

            addGeneratedBlock(
                scene,
                blocks,
                x,
                y,
                z,
                generatedType
            );
        }

        if (profile.isSuperflat) {
            continue;
        }

        const safeTreeBorder =
            localX >= 4 &&
            localX <=
                CHUNK_SIZE -
                5 &&
            localZ >= 4 &&
            localZ <=
                CHUNK_SIZE -
                5;

        if (
            safeTreeBorder &&
            !profile.hasSurfaceWater &&
            !isVillageReservedAt(
                x,
                z
            ) &&
            !isWorldDetailReservedAt(
                x,
                z
            ) &&
            profile.height >
                SEA_LEVEL +
                1 &&
            profile.height <
                122 &&
            isTreeCandidate(
                x,
                z,
                profile.biome
            )
        ) {
            treeCandidates.push({
                x,
                z,
                groundY:
                    profile.height,
                treeType:
                    chooseBiomeTreeType(
                        profile.biome,
                        x,
                        z
                    )
            });
        }

        if (
            !profile.hasSurfaceWater &&
            !isVillageReservedAt(
                x,
                z
            ) &&
            !isWorldDetailReservedAt(
                x,
                z
            ) &&
            profile.height >
                SEA_LEVEL -
                1 &&
            profile.height <
                126
        ) {
            const decoration =
                chooseBiomeDecoration(
                    profile.biome,
                    x,
                    z
                );

            if (decoration) {
                decorationCandidates.push({
                    x,
                    z,
                    groundY:
                        profile.height,
                    blockType:
                        decoration
                });
            }
        }
    }
}

function generateStructuresForJob(
    job
) {
    const {
        scene,
        blocks,
        chunkX,
        chunkZ
    } = job;

    generateStructuresForChunk({
        chunkX,
        chunkZ,
        chunkSize:
            CHUNK_SIZE,

        setBlock(
            x,
            y,
            z,
            blockType
        ) {
            setGeneratedStructureBlock(
                scene,
                blocks,
                x,
                y,
                z,
                blockType
            );
        },

        clearBlock(
            x,
            y,
            z
        ) {
            clearGeneratedStructureBlock(
                scene,
                blocks,
                x,
                y,
                z
            );
        }
    });
}

function generateWorldDetailsForJob(
    job
) {
    const {
        scene,
        blocks,
        chunkX,
        chunkZ
    } = job;

    generateWorldDetailsForChunk({
        chunkX,
        chunkZ,
        chunkSize:
            CHUNK_SIZE,

        setBlock(
            x,
            y,
            z,
            blockType
        ) {
            setGeneratedStructureBlock(
                scene,
                blocks,
                x,
                y,
                z,
                blockType
            );
        },

        clearBlock(
            x,
            y,
            z
        ) {
            clearGeneratedStructureBlock(
                scene,
                blocks,
                x,
                y,
                z
            );
        }
    });
}

function generateTreeForJob(
    job,
    tree
) {
    const {
        scene,
        blocks
    } = job;

    const ground =
        scene.userData
            .blockMap
            .get(
                getBlockKey(
                    tree.x,
                    tree.groundY,
                    tree.z
                )
            );

    if (
        !ground ||
        isBlockLiquid(
            ground.userData
                .blockType
        )
    ) {
        return;
    }

    const aboveKey =
        getBlockKey(
            tree.x,
            tree.groundY +
                1,
            tree.z
        );

    if (
        scene.userData
            .blockMap
            .has(aboveKey)
    ) {
        return;
    }

    generateTree(
        scene,
        blocks,
        tree.x,
        tree.groundY,
        tree.z,
        tree.treeType
    );
}

function applySavedChunkEdit(
    job,
    key,
    blockType
) {
    if (
        !blockType ||
        job.scene.userData
            .blockMap
            .has(key)
    ) {
        return;
    }

    const [
        x,
        y,
        z
    ] =
        key
            .split(',')
            .map(Number);

    addBlock(
        job.scene,
        job.blocks,
        job.scene.userData
            .blockMap,
        blockType,
        x,
        y,
        z
    );
}

function createUndergroundUpgradeJob(
    scene,
    blocks,
    chunkX,
    chunkZ
) {
    ensureWorldStores(scene);

    const chunkKey =
        getChunkKey(
            chunkX,
            chunkZ
        );

    if (
        !scene.userData.loadedTerrainChunks.has(chunkKey) ||
        !scene.userData.deferredUndergroundChunks.has(chunkKey) ||
        scene.userData.generatingTerrainChunks.has(chunkKey)
    ) {
        return null;
    }

    scene.userData.generatingTerrainChunks.add(chunkKey);

    return {
        scene,
        blocks,
        chunkX,
        chunkZ,
        chunkKey,
        includeUnderground:
            true,
        undergroundUpgrade:
            true,
        startX:
            chunkX * CHUNK_SIZE,
        startZ:
            chunkZ * CHUNK_SIZE,
        phase:
            'cave-details',
        surfaceColumn:
            CHUNK_SIZE * CHUNK_SIZE,
        caveDetailColumn:
            0,
        caveSurfaceColumn:
            0,
        treeCandidates:
            [],
        decorationCandidates:
            [],
        treeIndex:
            0,
        decorationIndex:
            0,
        editIterator:
            null,
        visibilityIterator:
            null
    };
}

function findUndergroundUpgradeCandidate(
    scene,
    centerX,
    centerZ
) {
    const deferred =
        scene.userData.deferredUndergroundChunks;

    if (
        !(deferred instanceof Set) ||
        deferred.size === 0
    ) {
        return null;
    }

    let best = null;
    let bestDistance = Infinity;

    for (const chunkKey of deferred) {
        if (
            scene.userData.generatingTerrainChunks.has(chunkKey)
        ) {
            continue;
        }

        const [chunkX, chunkZ] =
            chunkKey.split(',').map(Number);
        const dx =
            chunkX - centerX;
        const dz =
            chunkZ - centerZ;
        const distance =
            dx * dx + dz * dz;

        if (
            distance <= CAVE_UPGRADE_RADIUS_SQ &&
            distance < bestDistance
        ) {
            bestDistance = distance;
            best = { x: chunkX, z: chunkZ };
        }
    }

    return best;
}

function processChunkGenerationJob(
    job
) {
    const {
        scene,
        blocks,
        chunkX,
        chunkZ
    } = job;

    if (
        job.undergroundUpgrade &&
        !scene.userData
            .loadedTerrainChunks
            .has(job.chunkKey)
    ) {
        scene.userData
            .generatingTerrainChunks
            .delete(job.chunkKey);
        scene.userData
            .deferredUndergroundChunks
            .delete(job.chunkKey);
        job.phase =
            'done';
        return true;
    }

    if (
        job.phase ===
        'surface'
    ) {
        generateChunkSurfaceColumns(
            job,
            SURFACE_COLUMNS_PER_STEP
        );

        if (
            job.surfaceColumn >=
            CHUNK_SIZE *
                CHUNK_SIZE
        ) {
            job.phase =
                isSuperflatWorld(scene)
                    ? 'edits'
                    : job.includeUnderground
                        ? 'cave-details'
                        : 'structures';
        }

        return false;
    }

    if (
        job.phase ===
        'cave-details'
    ) {
        generateCaveDetails(
            scene,
            blocks,
            chunkX,
            chunkZ,
            job.caveDetailColumn,
            CAVE_DETAIL_COLUMNS_PER_STEP
        );

        job.caveDetailColumn +=
            CAVE_DETAIL_COLUMNS_PER_STEP;

        if (
            job.caveDetailColumn >=
            CHUNK_SIZE *
                CHUNK_SIZE
        ) {
            job.phase =
                'cave-surfaces';
        }

        return false;
    }

    if (
        job.phase ===
        'cave-surfaces'
    ) {
        const borderSize =
            CHUNK_SIZE +
            2;

        generateUndergroundSurfaces(
            scene,
            blocks,
            chunkX,
            chunkZ,
            job.caveSurfaceColumn,
            CAVE_SURFACE_COLUMNS_PER_STEP,
            false
        );

        job.caveSurfaceColumn +=
            CAVE_SURFACE_COLUMNS_PER_STEP;

        if (
            job.caveSurfaceColumn >=
            borderSize *
                borderSize
        ) {
            job.phase =
                job.undergroundUpgrade
                    ? 'visibility'
                    : 'structures';
        }

        return false;
    }

    if (
        job.phase ===
        'structures'
    ) {
        const structuresFinished =
            job.structureRequest
                ? applyStructureWorkerOperations(
                    job
                )
                : (() => {
                    generateStructuresForJob(
                        job
                    );
                    return true;
                })();

        if (!structuresFinished) {
            job.waitingForStructureWorker =
                job.structureRequest?.status ===
                'pending';
            return false;
        }

        job.waitingForStructureWorker =
            false;

        job.phase =
            'world-details';

        return false;
    }

    if (
        job.phase ===
        'world-details'
    ) {
        generateWorldDetailsForJob(
            job
        );

        job.phase =
            'trees';

        return false;
    }

    if (
        job.phase ===
        'trees'
    ) {
        if (
            job.treeIndex <
            job.treeCandidates.length
        ) {
            generateTreeForJob(
                job,
                job.treeCandidates[
                    job.treeIndex++
                ]
            );

            return false;
        }

        job.phase =
            'decorations';
    }

    if (
        job.phase ===
        'decorations'
    ) {
        const end =
            Math.min(
                job.decorationCandidates
                    .length,
                job.decorationIndex +
                    8
            );

        while (
            job.decorationIndex <
            end
        ) {
            generateSurfaceDecoration(
                scene,
                blocks,
                job.decorationCandidates[
                    job.decorationIndex++
                ]
            );
        }

        if (
            job.decorationIndex <
            job.decorationCandidates
                .length
        ) {
            return false;
        }

        job.phase =
            'edits';
    }

    if (
        job.phase ===
        'edits'
    ) {
        if (!job.editIterator) {
            const edits =
                getEditMap(
                    scene,
                    chunkX,
                    chunkZ,
                    false
                );

            job.editIterator =
                edits
                    ? edits.entries()
                    : [][Symbol.iterator]();
        }

        let processed = 0;

        while (
            processed < 16
        ) {
            const next =
                job.editIterator
                    .next();

            if (next.done) {
                job.phase =
                    'visibility';
                break;
            }

            applySavedChunkEdit(
                job,
                next.value[0],
                next.value[1]
            );

            processed++;
        }

        if (
            job.phase ===
            'edits'
        ) {
            return false;
        }
    }

    if (
        job.phase ===
        'visibility'
    ) {
        if (!job.visibilityIterator) {
            const keys =
                scene.userData
                    .blockChunks
                    .get(
                        job.chunkKey
                    );

            job.visibilityIterator =
                keys
                    ? keys.values()
                    : [][Symbol.iterator]();
        }

        let processed = 0;

        while (
            processed <
            VISIBILITY_BLOCKS_PER_STEP
        ) {
            const next =
                job.visibilityIterator
                    .next();

            if (next.done) {
                job.phase =
                    'render';
                break;
            }

            const block =
                scene.userData
                    .blockMap
                    .get(
                        next.value
                    );

            updateBlockVisibility(
                block,
                scene.userData
                    .blockMap
            );

            processed++;
        }

        if (
            job.phase ===
            'visibility'
        ) {
            return false;
        }
    }

    if (
        job.phase ===
        'render'
    ) {
        rebuildChunkRender(
            scene,
            chunkX,
            chunkZ
        );

        scene.userData
            .loadedTerrainChunks
            .add(
                job.chunkKey
            );

        if (
            !job.includeUnderground &&
            !isSuperflatWorld(scene)
        ) {
            scene.userData
                .deferredUndergroundChunks
                .add(
                    job.chunkKey
                );
        }
        else {
            scene.userData
                .deferredUndergroundChunks
                .delete(
                    job.chunkKey
                );
        }

        scene.userData
            .generatingTerrainChunks
            .delete(
                job.chunkKey
            );

        rebuildRenderMeshList(
            scene
        );

        scene.userData
            .requestShadowUpdate
            ?.();

        job.phase =
            'done';

        return true;
    }

    return (
        job.phase ===
        'done'
    );
}

function generateChunk(
    scene,
    blocks,
    chunkX,
    chunkZ
) {
    const job =
        createChunkGenerationJob(
            scene,
            blocks,
            chunkX,
            chunkZ
        );

    if (!job) {
        return false;
    }

    while (
        !processChunkGenerationJob(
            job
        )
    ) {
    }

    return true;
}

export function ensureWorldReadyAt(
    scene,
    blocks,
    position,
    {
        includeUnderground = true
    } = {}
) {
    if (!scene || !Array.isArray(blocks) || !position) {
        return false;
    }

    ensureWorldStores(scene);

    const chunk =
        getChunkCoordinates(
            Number(position.x) || 0,
            Number(position.z) || 0
        );

    const chunkKey =
        getChunkKey(
            chunk.x,
            chunk.z
        );

    const activeJob =
        scene.userData
            .activeChunkGenerationJob;

    if (
        activeJob &&
        activeJob.chunkKey === chunkKey
    ) {
        while (
            !processChunkGenerationJob(
                activeJob
            )
        ) {
        }

        scene.userData
            .activeChunkGenerationJob =
            null;
    }

    if (
        !scene.userData
            .loadedTerrainChunks
            .has(chunkKey)
    ) {
        // The player's own chunk is special: it must exist before physics is
        // allowed to run.  Streaming remains incremental everywhere else.
        generateChunk(
            scene,
            blocks,
            chunk.x,
            chunk.z
        );
    }

    if (
        includeUnderground &&
        scene.userData
            .deferredUndergroundChunks
            ?.has(chunkKey)
    ) {
        const upgrade =
            createUndergroundUpgradeJob(
                scene,
                blocks,
                chunk.x,
                chunk.z
            );

        if (upgrade) {
            while (
                !processChunkGenerationJob(
                    upgrade
                )
            ) {
            }
        }
    }

    return (
        scene.userData
            .loadedTerrainChunks
            .has(chunkKey) &&
        (
            !includeUnderground ||
            !scene.userData
                .deferredUndergroundChunks
                ?.has(chunkKey)
        )
    );
}

function unloadChunk(
    scene,
    blocks,
    chunkX,
    chunkZ,
    rebuildNeighbors = true
) {
    const chunkKey =
        getChunkKey(
            chunkX,
            chunkZ
        );

    if (
        !scene.userData
            .loadedTerrainChunks
            .has(chunkKey)
    ) {
        return false;
    }

    scene.userData
        .loadedTerrainChunks
        .delete(chunkKey);

    scene.userData
        .deferredUndergroundChunks
        ?.delete(
            chunkKey
        );

    removeChunkRender(
        scene,
        chunkKey
    );

    const keys =
        scene.userData
            .blockChunks
            .get(chunkKey);

    if (keys) {
        for (
            const key of
            keys
        ) {
            const block =
                scene.userData
                    .blockMap
                    .get(key);

            if (block) {
                removeBlockFromArray(
                    blocks,
                    block
                );
            }

            scene.userData
                .blockMap
                .delete(key);
        }
    }

    scene.userData
        .blockChunks
        .delete(chunkKey);

    if (rebuildNeighbors) {
        refreshAroundChunk(
            scene,
            chunkX,
            chunkZ,
            true
        );
    }

    return true;
}

function compactLoadedBlocks(
    scene,
    blocks
) {
    const blockMap =
        scene.userData.blockMap;

    let writeIndex = 0;

    for (
        let readIndex = 0;
        readIndex <
            blocks.length;
        readIndex++
    ) {
        const block =
            blocks[readIndex];

        const key =
            getBlockKey(
                block.position.x,
                block.position.y,
                block.position.z
            );

        if (
            blockMap.get(key) !==
            block
        ) {
            continue;
        }

        blocks[writeIndex] =
            block;

        writeIndex++;
    }

    blocks.length =
        writeIndex;
}

export function rebuildBlockRendering(
    scene
) {
    ensureWorldStores(scene);

    for (
        const chunkKey of
        [
            ...scene.userData
                .blockChunkMeshes
                .keys()
        ]
    ) {
        removeChunkRender(
            scene,
            chunkKey
        );
    }

    for (
        const chunkKey of
        scene.userData
            .blockChunks
            .keys()
    ) {
        const [
            chunkX,
            chunkZ
        ] =
            chunkKey
                .split(',')
                .map(Number);

        refreshChunkVisibility(
            scene,
            chunkX,
            chunkZ
        );

        rebuildChunkRender(
            scene,
            chunkX,
            chunkZ
        );
    }

    rebuildRenderMeshList(
        scene
    );

    scene.userData
        .requestShadowUpdate?.();
}

export function rebuildAffectedBlockChunks(
    scene,
    x,
    z
) {
    const chunks =
        new Map();

    for (
        const [
            px,
            pz
        ] of [
            [x, z],
            [x + 1, z],
            [x - 1, z],
            [x, z + 1],
            [x, z - 1]
        ]
    ) {
        const chunk =
            getChunkCoordinates(
                px,
                pz
            );

        chunks.set(
            getChunkKey(
                chunk.x,
                chunk.z
            ),
            chunk
        );
    }

    for (
        const chunk of
        chunks.values()
    ) {
        refreshChunkVisibility(
            scene,
            chunk.x,
            chunk.z
        );

        rebuildChunkRender(
            scene,
            chunk.x,
            chunk.z
        );
    }

    rebuildRenderMeshList(
        scene
    );

    scene.userData
        .requestShadowUpdate?.();
}

export function rebuildAffectedBlockChunksForPositions(
    scene,
    positions = []
) {
    const chunks = new Map();

    for (const position of positions) {
        const x = Number(position?.x);
        const z = Number(position?.z);

        if (!Number.isFinite(x) || !Number.isFinite(z)) {
            continue;
        }

        for (const [px, pz] of [
            [x, z],
            [x + 1, z],
            [x - 1, z],
            [x, z + 1],
            [x, z - 1]
        ]) {
            const chunk = getChunkCoordinates(px, pz);
            chunks.set(getChunkKey(chunk.x, chunk.z), chunk);
        }
    }

    for (const chunk of chunks.values()) {
        refreshChunkVisibility(scene, chunk.x, chunk.z);
        rebuildChunkRender(scene, chunk.x, chunk.z);
    }

    if (chunks.size > 0) {
        rebuildRenderMeshList(scene);
        scene.userData.requestShadowUpdate?.();
    }
}

function materializeGeneratedNeighbors(
    scene,
    blocks,
    x,
    y,
    z
) {

    const positions = [

        [x + 1, y, z],
        [x - 1, y, z],

        [x, y + 1, z],
        [x, y - 1, z],

        [x, y, z + 1],
        [x, y, z - 1]

    ];

    for (
        const [
            nx,
            ny,
            nz
        ]
        of positions
    ) {

        if (
            ny <
            WORLD_MIN_Y
        ) {

            continue;

        }

        const key =
            getBlockKey(
                nx,
                ny,
                nz
            );

        if (
            scene.userData
                .blockMap
                .has(
                    key
                )
        ) {

            continue;

        }

        const generatedType =
            getGeneratedBlockType(
                scene,
                nx,
                ny,
                nz
            );

        if (
            !generatedType
        ) {

            continue;

        }

        const editedType =
            getEditedType(
                scene,
                nx,
                ny,
                nz,
                generatedType
            );

        if (
            !editedType
        ) {

            continue;

        }

        addBlock(
            scene,
            blocks,

            scene.userData
                .blockMap,

            editedType,

            nx,
            ny,
            nz
        );

    }

}

export function addRuntimeBlock(
    scene,
    blocks,
    blockType,
    x,
    y,
    z,
    options = {}
) {
    ensureWorldStores(scene);

    const block =
        addBlock(
            scene,
            blocks,
            scene.userData.blockMap,
            blockType,
            x,
            y,
            z
        );

    if (block) {
        if (options.rememberEdit !== false) {
            rememberEdit(
                scene,
                x,
                y,
                z,
                blockType
            );
        }

        if (isFluidBlockType(blockType)) {
            block.userData.fluidDynamic = true;
            block.userData.fluidNeedsInitialTick = true;
        }
    }

    return block;
}

export function removeRuntimeBlock(
    scene,
    blocks,
    block,
    options = {}
) {
    ensureWorldStores(scene);

    if (!block) {
        return false;
    }

    const {
        x,
        y,
        z
    } =
        block.position;

    const key =
        getBlockKey(
            x,
            y,
            z
        );

    const currentBlock =
        scene.userData
            .blockMap
            .get(key);

    // Um hit antigo pode sobreviver alguns frames enquanto o chunk é
    // reconstruído ou sincronizado no multiplayer. Nunca remova o bloco que
    // passou a ocupar a mesma coordenada usando a referência antiga; isso
    // também evita drops duplicados em ações repetidas sobre o mesmo alvo.
    if (currentBlock !== block) {
        return false;
    }

    if (
        !scene.userData
            .blockMap
            .delete(key)
    ) {
        return false;
    }

    if (block.userData) {
        block.userData.removed = true;
    }

    if (options.rememberEdit !== false) {
        rememberEdit(
            scene,
            x,
            y,
            z,
            null
        );
    }

    unregisterBlockFromChunk(
        scene,
        key,
        x,
        z
    );

    removeBlockFromArray(
        blocks,
        block
    );

  materializeGeneratedNeighbors(
    scene,
    blocks,
    x,
    y,
    z
);

    return true;
}

export function updateBlockRenderDistance(
    scene,
    playerPosition,
    renderDistanceBlocks
) {
    ensureWorldStores(scene);

    const distance =
        Math.max(
            CHUNK_SIZE,

            Number(
                renderDistanceBlocks
            ) || 48
        );

    scene.userData
        .renderDistanceBlocks =
        distance;

    scene.userData
        .blockRenderCenter ??=
        new THREE.Vector3();

    scene.userData
        .blockRenderCenter
        .copy(
            playerPosition
        );

    const chunkX =
        Math.floor(
            playerPosition.x /
            CHUNK_SIZE
        );

    const chunkZ =
        Math.floor(
            playerPosition.z /
            CHUNK_SIZE
        );

    if (
        scene.userData
            .lastRenderChunkX ===
            chunkX &&

        scene.userData
            .lastRenderChunkZ ===
            chunkZ &&

        scene.userData
            .lastRenderDistance ===
            distance
    ) {
        return;
    }

    scene.userData
        .lastRenderChunkX =
        chunkX;

    scene.userData
        .lastRenderChunkZ =
        chunkZ;

    scene.userData
        .lastRenderDistance =
        distance;

    for (
        const group of
        scene.userData
            .blockChunkMeshes
            .values()
    ) {
        group.visible =
            shouldShowChunk(
                scene,

                group.userData
                    .chunkX,

                group.userData
                    .chunkZ
            );

        const groupCenterX =
            group.userData.chunkX *
                CHUNK_SIZE +
            CHUNK_SIZE * 0.5;

        const groupCenterZ =
            group.userData.chunkZ *
                CHUNK_SIZE +
            CHUNK_SIZE * 0.5;

        const leafShadowNear =
            (
                groupCenterX -
                playerPosition.x
            ) ** 2 +
            (
                groupCenterZ -
                playerPosition.z
            ) ** 2 <=
            56 * 56;

        for (const child of group.children) {
            if (
                child.isInstancedMesh &&
                String(
                    child.userData
                        ?.blockType ||
                    ''
                ).includes('leaves')
            ) {
                child.castShadow =
                    leafShadowNear;
            }
        }
    }
}

function hasPendingUserInput() {
    try {
        return Boolean(
            globalThis.navigator
                ?.scheduling
                ?.isInputPending
                ?.()
        );
    }
    catch {
        return false;
    }
}

function updateStreamingMovementState(
    scene,
    playerPosition,
    now
) {
    const previousX =
        scene.userData
            .lastStreamPlayerX;

    const previousZ =
        scene.userData
            .lastStreamPlayerZ;

    if (
        Number.isFinite(previousX) &&
        Number.isFinite(previousZ)
    ) {
        const dx =
            playerPosition.x -
            previousX;

        const dz =
            playerPosition.z -
            previousZ;

        const distanceSq =
            dx * dx +
            dz * dz;

        if (distanceSq > 0.000025) {
            scene.userData
                .lastWorldStreamMovementAt =
                now;

            const length =
                Math.sqrt(
                    distanceSq
                );

            if (length > 0) {
                scene.userData
                    .streamDirectionX =
                    dx /
                    length;

                scene.userData
                    .streamDirectionZ =
                    dz /
                    length;
            }
        }
    }
    else {
        scene.userData
            .lastWorldStreamMovementAt =
            now;
    }

    scene.userData
        .lastStreamPlayerX =
        playerPosition.x;

    scene.userData
        .lastStreamPlayerZ =
        playerPosition.z;
}

function rebuildNeighborsAfterBatchUnload(
    scene,
    affectedChunks
) {
    let rebuiltAny =
        false;

    for (
        const chunk of
        affectedChunks.values()
    ) {
        const chunkKey =
            getChunkKey(
                chunk.x,
                chunk.z
            );

        if (
            !scene.userData
                .loadedTerrainChunks
                .has(chunkKey)
        ) {
            continue;
        }

        refreshChunkVisibility(
            scene,
            chunk.x,
            chunk.z
        );

        rebuildChunkRender(
            scene,
            chunk.x,
            chunk.z
        );

        rebuiltAny =
            true;
    }

    if (rebuiltAny) {
        rebuildRenderMeshList(
            scene
        );

        scene.userData
            .requestShadowUpdate
            ?.();
    }
}

export function updateWorldStreaming(
    scene,
    blocks,
    playerPosition,
    renderDistanceBlocks = 48
) {
    ensureWorldStores(scene);

    const now =
        globalThis.performance
            ?.now
            ?.() ??
        Date.now();

    updateStreamingMovementState(
        scene,
        playerPosition,
        now
    );

    const centerX =
        Math.floor(
            playerPosition.x /
            CHUNK_SIZE
        );

    const centerZ =
        Math.floor(
            playerPosition.z /
            CHUNK_SIZE
        );

    const directionX =
        Number(
            scene.userData
                .streamDirectionX
        ) ||
        0;

    const directionZ =
        Number(
            scene.userData
                .streamDirectionZ
        ) ||
        0;

    // Keep the requested render radius centred on the player at all times.
    // Motion direction only affects scheduling priority below; it never removes
    // or shifts chunks out of the visible circle. This prevents the giant
    // terrain gaps that appeared when turning or changing direction quickly.
    const generationCenterX =
        centerX;

    const generationCenterZ =
        centerZ;


    const radius =
        THREE.MathUtils.clamp(
            Math.ceil(
                (
                    Number(
                        renderDistanceBlocks
                    ) ||
                    48
                ) /
                CHUNK_SIZE
            ) + 1,
            2,
            9
        );

    const stateKey =
        `${centerX},${centerZ},${generationCenterX},${generationCenterZ},${radius}`;

    if (
        scene.userData
            .lastStreamingState !==
        stateKey
    ) {
        scene.userData
            .lastStreamingState =
            stateKey;

        const desired = [];

        for (
            let dx = -radius;
            dx <= radius;
            dx++
        ) {
            for (
                let dz = -radius;
                dz <= radius;
                dz++
            ) {
                if (
                    dx * dx +
                        dz * dz >
                    (
                        radius +
                        0.75
                    ) ** 2
                ) {
                    continue;
                }

                const chunkX =
                    generationCenterX +
                    dx;

                const chunkZ =
                    generationCenterZ +
                    dz;

                const chunkKey =
                    getChunkKey(
                        chunkX,
                        chunkZ
                    );

                if (
                    scene.userData
                        .loadedTerrainChunks
                        .has(chunkKey) ||
                    scene.userData
                        .generatingTerrainChunks
                        .has(chunkKey)
                ) {
                    continue;
                }

                const distance =
                    dx * dx +
                    dz * dz;

                const playerDx =
                    chunkX -
                    centerX;

                const playerDz =
                    chunkZ -
                    centerZ;

                const playerDistance =
                    playerDx * playerDx +
                    playerDz * playerDz;

                const forward =
                    dx *
                        directionX +
                    dz *
                        directionZ;

                // Preserve a complete circular render radius, but schedule the
                // chunks that can become visible/physical first.  This avoids
                // camera-direction culling (which caused large holes when the
                // player turned) while still prewarming terrain ahead of motion.
                const nearPlayerBonus =
                    playerDistance <= 2
                        ? 3.5
                        : playerDistance <= 5
                            ? 1.4
                            : 0;

                desired.push({
                    x:
                        chunkX,
                    z:
                        chunkZ,
                    distance:
                        playerDistance,
                    priority:
                        distance * 0.72 +
                        playerDistance * 0.52 -
                        forward * 1.05 -
                        nearPlayerBonus
                });
            }
        }

        desired.sort(
            (a, b) =>
                a.priority -
                b.priority
        );

        scene.userData
            .chunkLoadQueue =
            desired;

        const unloadRadius =
            radius +
            UNLOAD_PADDING;

        const chunksToUnload =
            [];

        for (
            const chunkKey of
            scene.userData
                .loadedTerrainChunks
        ) {
            const [
                chunkX,
                chunkZ
            ] =
                chunkKey
                    .split(',')
                    .map(Number);

            const dx =
                chunkX -
                centerX;

            const dz =
                chunkZ -
                centerZ;

            if (
                dx * dx +
                    dz * dz >
                unloadRadius *
                    unloadRadius
            ) {
                chunksToUnload.push({
                    x:
                        chunkX,
                    z:
                        chunkZ
                });
            }
        }

        if (
            chunksToUnload.length >
            0
        ) {
            const affectedChunks =
                new Map();

            for (
                const chunk of
                chunksToUnload
            ) {
                for (
                    const [
                        offsetX,
                        offsetZ
                    ] of [
                        [1, 0],
                        [-1, 0],
                        [0, 1],
                        [0, -1]
                    ]
                ) {
                    const x =
                        chunk.x +
                        offsetX;

                    const z =
                        chunk.z +
                        offsetZ;

                    affectedChunks.set(
                        getChunkKey(
                            x,
                            z
                        ),
                        {
                            x,
                            z
                        }
                    );
                }

                unloadChunk(
                    scene,
                    blocks,
                    chunk.x,
                    chunk.z,
                    false
                );
            }

            rebuildNeighborsAfterBatchUnload(
                scene,
                affectedChunks
            );
        }
    }

    const queue =
        scene.userData
            .chunkLoadQueue ||
        [];

    const lastMovementAt =
        Number(
            scene.userData
                .lastWorldStreamMovementAt
        ) ||
        now;

    const idleLongEnough =
        now -
            lastMovementAt >=
        STREAMING_IDLE_AFTER_MS;

    const baseFrameBudget =
        idleLongEnough
            ? STREAMING_FRAME_BUDGET_IDLE_MS
            : STREAMING_FRAME_BUDGET_MOVING_MS;

    const recentFrameMs =
        Math.max(
            1,
            Number(
                scene.userData
                    .smoothedFrameMs
            ) || 16.6
        );

    // Budget generation instead of hiding geometry.  When the renderer is
    // under pressure we yield earlier; when it has headroom and chunks are
    // waiting we spend a little more time preloading.  Render quality and
    // visibility never change here.
    const framePressureScale =
        recentFrameMs >= 25
            ? 0.66
            : recentFrameMs >= 20
                ? 0.82
                : recentFrameMs <= 14.8
                    ? 1.18
                    : 1;

    const queuePressureScale =
        queue.length >= 20
            ? 1.12
            : queue.length >= 8
                ? 1.06
                : 1;

    const frameBudget =
        THREE.MathUtils.clamp(
            baseFrameBudget *
                framePressureScale *
                queuePressureScale,
            idleLongEnough ? 4.5 : 2.2,
            idleLongEnough ? 11.5 : 5.2
        );

    const deadline =
        now +
        frameBudget;

    let steps = 0;

    while (
        steps <
            MAX_STREAM_STEPS_PER_FRAME
    ) {
        let job =
            scene.userData
                .activeChunkGenerationJob;

        if (!job) {
            const upgrade =
                (
                    idleLongEnough ||
                    queue.length === 0
                )
                    ? findUndergroundUpgradeCandidate(
                        scene,
                        centerX,
                        centerZ
                    )
                    : null;

            if (upgrade) {
                job =
                    createUndergroundUpgradeJob(
                        scene,
                        blocks,
                        upgrade.x,
                        upgrade.z
                    );

                if (job) {
                    scene.userData
                        .activeChunkGenerationJob =
                        job;
                }
            }

            let chunk =
                null;

            while (
                !job &&
                queue.length >
                0 &&
                !chunk
            ) {
                const candidate =
                    queue.shift();

                const key =
                    getChunkKey(
                        candidate.x,
                        candidate.z
                    );

                if (
                    scene.userData
                        .loadedTerrainChunks
                        .has(key) ||
                    scene.userData
                        .generatingTerrainChunks
                        .has(key)
                ) {
                    continue;
                }

                chunk =
                    candidate;
            }

            if (!job) {
                if (!chunk) {
                    break;
                }

                job =
                    createChunkGenerationJob(
                        scene,
                        blocks,
                        chunk.x,
                        chunk.z,
                        {
                            includeUnderground:
                                chunk.distance <=
                                FULL_CAVE_STREAM_RADIUS_SQ
                        }
                    );

                scene.userData
                    .activeChunkGenerationJob =
                    job;

                if (!job) {
                    continue;
                }
            }
        }

        if (
            steps > 0 &&
            hasPendingUserInput()
        ) {
            break;
        }

        const finished =
            processChunkGenerationJob(
                job
            );

        steps++;

        if (job.waitingForStructureWorker) {
            break;
        }

        if (finished) {
            scene.userData
                .activeChunkGenerationJob =
                null;
        }

        const currentTime =
            globalThis.performance
                ?.now
                ?.() ??
            Date.now();

        if (
            currentTime >=
            deadline
        ) {
            break;
        }
    }
}

export function getVisibleBlockRenderMeshes(
    scene
) {
    return (
        scene.userData
            .blockRenderMeshes ||
        []
    ).filter(
        mesh =>
            mesh.visible !==
                false &&
            mesh.parent
                ?.visible !==
                false
    );
}

function findSpawn(scene) {
    const spawnBiomeScore = Object.freeze({
        plains: 82,
        sunflower_plains: 86,
        meadow: 88,
        forest: 84,
        flower_forest: 90,
        birch_forest: 82,
        cherry_grove: 88,
        lavender_fields: 90,
        conifer_forest: 84,
        taiga: 76,
        old_growth_taiga: 72,
        jungle: 70,
        sparse_jungle: 74,
        savanna: 70,
        swamp: 54,
        mangrove_swamp: 48,
        snowy_taiga: 44,
        snowy_plains: 40,
        desert: 34,
        badlands: 26,
        windswept_hills: 52,
        stony_peaks: 28,
        frozen_peaks: 20,
        mountains: 24
    });

    let best = null;
    let bestScore = -Infinity;

    // Sample a coarse area instead of accepting the first valid coordinate.
    // This prevents seeds from repeatedly spawning beside huge deserts while
    // keeping the spawn deterministic and cheap enough for world creation.
    const searchRadius = 160;
    const spacing = 16;

    for (
        let x = -searchRadius;
        x <= searchRadius;
        x += spacing
    ) {
        for (
            let z = -searchRadius;
            z <= searchRadius;
            z += spacing
        ) {
            const distance =
                Math.hypot(x, z);

            if (distance > searchRadius) {
                continue;
            }

            const profile =
                getTerrainProfileCached(
                    scene,
                    x,
                    z
                );

            if (
                profile.isOcean ||
                profile.height < SEA_LEVEL + 1 ||
                profile.height > 94
            ) {
                continue;
            }

            const biomeId =
                profile.biome?.id ||
                'plains';

            const biomeScore =
                spawnBiomeScore[biomeId] ??
                62;

            const heightScore =
                16 -
                Math.min(
                    16,
                    Math.abs(
                        profile.height -
                        (SEA_LEVEL + 15)
                    ) * 0.75
                );

            const seedVariety =
                random2D(
                    x,
                    z,
                    9901
                ) * 18;

            const distancePenalty =
                distance * 0.095;

            const score =
                biomeScore +
                heightScore +
                seedVariety -
                distancePenalty;

            if (score > bestScore) {
                bestScore = score;
                best = {
                    x,
                    z,
                    profile
                };
            }
        }
    }

    best ??= {
        x: 0,
        z: 0,
        profile:
            getTerrainProfileCached(
                scene,
                0,
                0
            )
    };

    scene.userData
        .spawnPoint =
        new THREE.Vector3(
            best.x,
            best.profile.height +
                0.51,
            best.z
        );
}

export function generateTerrain(
    scene,
    geometry
) {
    const blocks = [];

    scene.userData.blockMap =
        new Map();

    scene.userData.blockGeometry =
        geometry;

    scene.userData.blockChunks =
        new Map();

    scene.userData.blockChunkMeshes =
        new Map();

    scene.userData.blockRenderMeshes =
        [];

    scene.userData.loadedTerrainChunks =
        new Set();

    scene.userData.generatingTerrainChunks =
        new Set();

    scene.userData.deferredUndergroundChunks =
        new Set();

    scene.userData.activeChunkGenerationJob =
        null;

    scene.userData.chunkLoadQueue =
        [];

    scene.userData.worldEditsByChunk =
        scene.userData.initialWorldEdits instanceof Map
            ? scene.userData.initialWorldEdits
            : new Map();

    scene.userData.terrainProfileCache =
        new Map();

    scene.userData.worldSeed =
        getWorldSeed();

    ensureWorldStores(scene);

    findSpawn(scene);

    const spawnChunk =
        getChunkCoordinates(
            scene.userData
                .spawnPoint.x,

            scene.userData
                .spawnPoint.z
        );

    generateChunk(
        scene,
        blocks,
        spawnChunk.x,
        spawnChunk.z
    );

    scene.userData
        .blockRenderCenter =
        scene.userData
            .spawnPoint
            .clone();

    rebuildBlockRendering(
        scene
    );

    console.info(
        `[World] type=${scene.userData.worldType || 'normal'} seed=${scene.userData.worldSeed} spawn=${scene.userData.spawnPoint.x},${scene.userData.spawnPoint.y.toFixed(1)},${scene.userData.spawnPoint.z}`
    );

    return blocks;
}

export {
    BIOMES,
    SEA_LEVEL
};
