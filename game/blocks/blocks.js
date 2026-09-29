import * as THREE from 'three';

import {
    getBlockKey,
    updateBlockVisibility,
    addRuntimeBlock,
    removeRuntimeBlock,
    rebuildAffectedBlockChunks,
    rebuildAffectedBlockChunksForPositions,
    getVisibleBlockRenderMeshes
} from '../world/world_generator.js';

import { playBlockSound } from '../audio/sound.js';
import {
    isBlockLiquid,
    isBlockSolid,
    getMiningTimeSeconds,
    isCorrectToolForDrops
} from './block_properties.js';
import {
    getBlockCollisionBounds,
    getBlockSelectionBounds
} from './block_models.js';
import { isPlaceableBlock } from '../items/inventory.js';
import { getBlockMaterials } from './block_textures.js';
import {
    applyPlayerDamage,
    tryFeedPlayer
} from '../player/player.js';

const BLOCK_SIZE = 1;
const MAX_REACH = 5;
const raycaster = new THREE.Raycaster();
raycaster.near = 0;
raycaster.far = MAX_REACH;

const BREAK_REPEAT_DELAY = 0.20;
const PLACE_REPEAT_DELAY = 0.20;
const RETRY_INTERACTION_DELAY = 0.055;
const TNT_FUSE_SECONDS = 4;
const TNT_EXPLOSION_POWER = 4;
const TNT_ENTITY_HALF_SIZE = 0.47;
const TNT_GRAVITY = 16;

// Vanilla-like leaf decay. Leaves are considered supported while they can
// reach a log through other leaves within six steps. Decay is intentionally
// spread across frames so chopping a large tree never rebuilds a whole canopy
// in one frame.
const LEAF_SUPPORT_DISTANCE = 6;
const LEAF_SCAN_RADIUS = 6;
// Leaf removals are grouped into a small batch.  Rebuilding an instanced
// chunk is much more expensive than deleting a voxel from the block map, so
// one rebuild per batch is dramatically smoother than one rebuild per leaf.
const LEAF_DECAY_INTERVAL = 0.12;
const LEAF_DECAY_PER_TICK = 4;

const PATHABLE_BLOCKS = new Set([
    'grass_block',
    'dirt',
    'coarse_dirt',
    'podzol',
    'mycelium',
    'rooted_dirt'
]);

const EXPLOSION_PROOF_BLOCKS = new Set([
    'bedrock',
    'obsidian',
    'crying_obsidian',
    'end_portal',
    'end_portal_frame',
    'end_gateway',
    'command_block',
    'chain_command_block',
    'repeating_command_block',
    'structure_block',
    'jigsaw'
]);

const aimOrigin = new THREE.Vector3();
const aimDirection = new THREE.Vector3();
const playerEyePosition = new THREE.Vector3();

function getDropType(blockType) {
    const type = String(blockType || '');
    if (type === 'grass_block' || type === 'podzol' || type === 'mycelium') return 'dirt';
    if (type === 'stone') return 'cobblestone';
    if (type === 'coal_ore' || type === 'deepslate_coal_ore') return 'coal';
    if (type === 'diamond_ore' || type === 'deepslate_diamond_ore') return 'diamond';
    if (type === 'emerald_ore' || type === 'deepslate_emerald_ore') return 'emerald';
    if (type === 'redstone_ore' || type === 'deepslate_redstone_ore') return 'redstone';
    if (type === 'lapis_ore' || type === 'deepslate_lapis_ore') return 'lapis_lazuli';
    return type;
}


function randomHarvestCount(min, max) {
    const low = Math.ceil(Number(min) || 0);
    const high = Math.max(low, Math.floor(Number(max) || low));
    return low + Math.floor(Math.random() * (high - low + 1));
}

// Crop loot follows the useful vanilla behaviour: immature crops return their
// planting item, while mature crops return both produce and seeds (when the
// crop has a separate seed item). Keeping this here also prevents internal
// stage block ids such as `wheat_stage7` from ever becoming inventory drops.
function getCropHarvestDrops(blockType) {
    const type = String(blockType || '').toLowerCase();
    let match = type.match(/^wheat_stage(\d+)$/);
    if (match) {
        return Number(match[1]) >= 7
            ? [
                { type: 'wheat', count: 1 },
                { type: 'wheat_seeds', count: randomHarvestCount(1, 3) }
            ]
            : [{ type: 'wheat_seeds', count: 1 }];
    }

    match = type.match(/^beetroots_stage(\d+)$/);
    if (match) {
        return Number(match[1]) >= 3
            ? [
                { type: 'beetroot', count: 1 },
                { type: 'beetroot_seeds', count: randomHarvestCount(1, 4) }
            ]
            : [{ type: 'beetroot_seeds', count: 1 }];
    }

    match = type.match(/^carrots_stage(\d+)$/);
    if (match) {
        return [{
            type: 'carrot',
            count: Number(match[1]) >= 3 ? randomHarvestCount(2, 5) : 1
        }];
    }

    match = type.match(/^potatoes_stage(\d+)$/);
    if (match) {
        const mature = Number(match[1]) >= 3;
        const drops = [{
            type: 'potato',
            count: mature ? randomHarvestCount(2, 5) : 1
        }];
        if (mature && Math.random() < 0.02) {
            drops.push({ type: 'poisonous_potato', count: 1 });
        }
        return drops;
    }

    match = type.match(/^nether_wart_stage(\d+)$/);
    if (match) {
        return [{
            type: 'nether_wart',
            count: Number(match[1]) >= 2 ? randomHarvestCount(2, 4) : 1
        }];
    }

    match = type.match(/^cocoa_stage(\d+)$/);
    if (match) {
        return [{
            type: 'cocoa_beans',
            count: Number(match[1]) >= 2 ? 3 : 1
        }];
    }

    match = type.match(/^sweet_berry_bush_stage(\d+)$/);
    if (match) {
        const stage = Number(match[1]);
        return [{
            type: 'sweet_berries',
            count: stage >= 3 ? randomHarvestCount(2, 3) : stage >= 2 ? randomHarvestCount(1, 2) : 1
        }];
    }

    if (type === 'melon_stem' || type === 'attached_melon_stem') {
        return [{ type: 'melon_seeds', count: randomHarvestCount(1, 3) }];
    }
    if (type === 'pumpkin_stem' || type === 'attached_pumpkin_stem') {
        return [{ type: 'pumpkin_seeds', count: randomHarvestCount(1, 3) }];
    }
    if (type === 'torchflower_crop_stage0') {
        return [{ type: 'torchflower_seeds', count: 1 }];
    }
    if (type === 'torchflower_crop_stage1') {
        return [{ type: 'torchflower', count: 1 }];
    }

    return null;
}

export function setupBlockSystem(
    renderer,
    camera,
    scene,
    blocks,
    geometry,
    material,
    player,
    options = {}
) {
    const inventory = options.inventory || null;
    const cameraSystem = options.cameraSystem || null;
    const itemActions = options.itemActions || null;
    const onBlockAction = typeof options.onBlockAction === 'function'
        ? options.onBlockAction
        : null;
    const onMiningIntent = typeof options.onMiningIntent === 'function'
        ? options.onMiningIntent
        : null;
    let mining = null;
    let leftMouseDown = false;
    let rightMouseDown = false;
    let breakRepeatCooldown = 0;
    let placeRepeatCooldown = 0;
    let currentTarget = null;
    const primedTnts = [];
    const explosionEffects = [];
    const tntGeometry = new THREE.BoxGeometry(0.98, 0.98, 0.98);
    const leafDecayQueue = new Map();
    let leafDecayClock = 0;
    let leafDecayAccumulator = 0;

    const selectionGeometry = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.012, 1.012, 1.012));
    const selectionMaterial = new THREE.LineBasicMaterial({ color: 0x050505, transparent: true, opacity: 0.95, depthTest: true });
    const selection = new THREE.LineSegments(selectionGeometry, selectionMaterial);
    selection.visible = false;
    selection.renderOrder = 999;
    scene.add(selection);

    const miningBar = document.createElement('div');
    miningBar.id = 'mc-mining-progress';
    miningBar.innerHTML = '<span></span>';
    document.body.appendChild(miningBar);
    const miningFill = miningBar.querySelector('span');

    function interactionBlocked() {
        return (
            inventory?.isOpen?.() ||
            document.body.classList.contains('pause-open') ||
            document.body.classList.contains('game-chat-open') ||
            document.body.classList.contains('multiplayer-chat-open')
        );
    }

    function hasGameplayPointer() {
        return document.pointerLockElement === renderer.domElement;
    }

    function getPlayerEyePosition(target) {
        target.copy(player.position);
        target.y += Number(player.userData?.eyeHeight) || 1.6;
        return target;
    }

    function getAimRay() {
        const mode = cameraSystem?.getMode?.();

        if (mode === 'shoulder') {
            camera.getWorldPosition(aimOrigin);
            camera.getWorldDirection(aimDirection).normalize();

            return {
                origin: aimOrigin,
                direction: aimDirection,
                rayDistance: MAX_REACH + 5,
                validatePlayerReach: true
            };
        }

        getPlayerEyePosition(aimOrigin);
        camera.getWorldDirection(aimDirection).normalize();

        if (mode === 'third-person-front') {
            aimDirection.multiplyScalar(-1);
        }

        return {
            origin: aimOrigin,
            direction: aimDirection,
            rayDistance: MAX_REACH,
            validatePlayerReach: true
        };
    }

    function getVoxelTargetFallback(
        origin,
        direction
    ) {
        const blockMap =
            scene.userData.blockMap;

        if (!blockMap) return null;

        // O mundo usa blocos centrados em coordenadas inteiras. O deslocamento
        // de 0.5 converte essas células para a grade clássica de voxel e evita
        // que o alcance dependa de quais chunks já possuem mesh renderizada.
        const ox = origin.x + 0.5;
        const oy = origin.y + 0.5;
        const oz = origin.z + 0.5;

        let x = Math.floor(ox);
        let y = Math.floor(oy);
        let z = Math.floor(oz);

        const stepX = Math.sign(direction.x);
        const stepY = Math.sign(direction.y);
        const stepZ = Math.sign(direction.z);

        const deltaX = stepX ? Math.abs(1 / direction.x) : Infinity;
        const deltaY = stepY ? Math.abs(1 / direction.y) : Infinity;
        const deltaZ = stepZ ? Math.abs(1 / direction.z) : Infinity;

        let maxX = stepX > 0
            ? ((x + 1) - ox) / direction.x
            : stepX < 0
                ? (ox - x) / -direction.x
                : Infinity;

        let maxY = stepY > 0
            ? ((y + 1) - oy) / direction.y
            : stepY < 0
                ? (oy - y) / -direction.y
                : Infinity;

        let maxZ = stepZ > 0
            ? ((z + 1) - oz) / direction.z
            : stepZ < 0
                ? (oz - z) / -direction.z
                : Infinity;

        let distance = 0;
        const worldNormal = new THREE.Vector3();

        while (distance <= MAX_REACH + 0.001) {
            const blockKey =
                getBlockKey(x, y, z);

            const block =
                blockMap.get(blockKey);

            if (
                block &&
                !isBlockLiquid(
                    block.userData?.blockType
                )
            ) {
                return {
                    block,
                    blockKey,
                    distance,
                    point: origin.clone().addScaledVector(
                        direction,
                        distance
                    ),
                    worldNormal: worldNormal.clone()
                };
            }

            if (maxX <= maxY && maxX <= maxZ) {
                x += stepX;
                distance = maxX;
                maxX += deltaX;
                worldNormal.set(-stepX, 0, 0);
            }
            else if (maxY <= maxZ) {
                y += stepY;
                distance = maxY;
                maxY += deltaY;
                worldNormal.set(0, -stepY, 0);
            }
            else {
                z += stepZ;
                distance = maxZ;
                maxZ += deltaZ;
                worldNormal.set(0, 0, -stepZ);
            }
        }

        return null;
    }

    function getTargetBlock() {
        const {
            origin,
            direction,
            rayDistance,
            validatePlayerReach
        } = getAimRay();

        raycaster.set(origin, direction);
        raycaster.far = rayDistance;

        const renderMeshes = getVisibleBlockRenderMeshes(scene);
        const intersections = raycaster.intersectObjects(renderMeshes, false);

        const blockMap = scene.userData.blockMap;
        for (const hit of intersections) {
            if (hit.distance > rayDistance) break;

            if (validatePlayerReach) {
                getPlayerEyePosition(playerEyePosition);

                if (
                    playerEyePosition.distanceTo(hit.point) >
                    MAX_REACH + 0.001
                ) {
                    continue;
                }
            }

            const instanceId = hit.instanceId;
            if (instanceId === undefined) continue;
            const blockKey = hit.object.userData.instanceKeys?.[instanceId];
            if (!blockKey) continue;
            const block = blockMap?.get(blockKey);
            if (!block || isBlockLiquid(block.userData?.blockType)) continue;
            return { ...hit, block, blockKey, renderObject: hit.object };
        }

        getPlayerEyePosition(playerEyePosition);

        const fallback =
            getVoxelTargetFallback(
                origin,
                direction
            );

        if (
            fallback &&
            playerEyePosition.distanceTo(
                fallback.point
            ) <= MAX_REACH + 0.001
        ) {
            return fallback;
        }

        return null;
    }

    function updateNeighbors(block) {
        const { x, y, z } = block.position;
        const blockMap = scene.userData.blockMap;
        if (!blockMap) return;
        const positions = [[x+1,y,z],[x-1,y,z],[x,y+1,z],[x,y-1,z],[x,y,z+1],[x,y,z-1]];
        for (const [nx, ny, nz] of positions) {
            const neighbor = blockMap.get(getBlockKey(nx, ny, nz));
            if (neighbor) updateBlockVisibility(neighbor, blockMap);
        }
    }

    function notifyFluidChange(x, y, z, details = {}) {
        scene.userData.fluidSimulator?.notifyBlockChanged?.(x, y, z, details);
    }

    function isTreeLog(blockType) {
        const type = String(blockType || '').toLowerCase();
        return type.endsWith('_log') || type.endsWith('_wood');
    }

    function isLeafBlock(blockType) {
        return String(blockType || '').toLowerCase().includes('leaves');
    }

    function leafDecayHash(x, y, z) {
        const value = Math.sin(x * 17.131 + y * 41.733 + z * 73.219) * 43758.5453123;
        return value - Math.floor(value);
    }

    function scheduleLeafDecayAround(x, y, z, emitAction = true) {
        const blockMap = scene.userData.blockMap;
        if (!(blockMap instanceof Map)) return;

        for (let dx = -LEAF_SCAN_RADIUS; dx <= LEAF_SCAN_RADIUS; dx++) {
            for (let dy = -LEAF_SCAN_RADIUS; dy <= LEAF_SCAN_RADIUS; dy++) {
                for (let dz = -LEAF_SCAN_RADIUS; dz <= LEAF_SCAN_RADIUS; dz++) {
                    // Tree canopies fit naturally in a rounded search volume;
                    // skipping far cube corners saves lookups on large trees.
                    if (Math.abs(dx) + Math.abs(dy) + Math.abs(dz) > LEAF_SCAN_RADIUS * 2) continue;
                    const bx = x + dx;
                    const by = y + dy;
                    const bz = z + dz;
                    const key = getBlockKey(bx, by, bz);
                    const block = blockMap.get(key);
                    if (!block || !isLeafBlock(block.userData?.blockType)) continue;

                    const delay = 0.35 + leafDecayHash(bx, by, bz) * 1.85;
                    const previous = leafDecayQueue.get(key);
                    leafDecayQueue.set(key, {
                        x: bx,
                        y: by,
                        z: bz,
                        due: Math.min(previous?.due ?? Infinity, leafDecayClock + delay),
                        emitAction: Boolean(previous?.emitAction || emitAction)
                    });
                }
            }
        }
    }

    function leafHasLogSupport(startX, startY, startZ) {
        const blockMap = scene.userData.blockMap;
        if (!(blockMap instanceof Map)) return true;

        const startKey = getBlockKey(startX, startY, startZ);
        const start = blockMap.get(startKey);
        if (!start || !isLeafBlock(start.userData?.blockType)) return true;

        const queue = [[startX, startY, startZ, 0]];
        const visited = new Set([startKey]);
        const directions = [
            [1, 0, 0], [-1, 0, 0], [0, 1, 0],
            [0, -1, 0], [0, 0, 1], [0, 0, -1]
        ];

        for (let index = 0; index < queue.length; index++) {
            const [x, y, z, distance] = queue[index];
            if (distance >= LEAF_SUPPORT_DISTANCE) continue;

            for (const [dx, dy, dz] of directions) {
                const nx = x + dx;
                const ny = y + dy;
                const nz = z + dz;
                const key = getBlockKey(nx, ny, nz);
                if (visited.has(key)) continue;
                visited.add(key);

                const block = blockMap.get(key);
                const type = block?.userData?.blockType;
                if (!block) continue;
                if (isTreeLog(type)) return true;
                if (isLeafBlock(type)) queue.push([nx, ny, nz, distance + 1]);
            }
        }

        return false;
    }

    function updateLeafDecay(delta) {
        leafDecayClock += Math.max(0, Number(delta) || 0);
        leafDecayAccumulator += Math.max(0, Number(delta) || 0);
        if (leafDecayAccumulator < LEAF_DECAY_INTERVAL || leafDecayQueue.size === 0) return;
        leafDecayAccumulator %= LEAF_DECAY_INTERVAL;

        const dueEntries = [];
        for (const [key, entry] of leafDecayQueue) {
            if (dueEntries.length >= LEAF_DECAY_PER_TICK) break;
            if (entry.due > leafDecayClock) continue;
            leafDecayQueue.delete(key);
            dueEntries.push([key, entry]);
        }

        if (dueEntries.length === 0) return;

        const removedPositions = [];
        let changed = false;

        for (const [key, entry] of dueEntries) {
            const block = scene.userData.blockMap?.get(key);
            if (!block || !isLeafBlock(block.userData?.blockType)) continue;
            if (leafHasLogSupport(entry.x, entry.y, entry.z)) continue;

            const blockType = block.userData.blockType;
            const x = block.position.x;
            const y = block.position.y;
            const z = block.position.z;

            // Do not call removeBlock() here.  That helper rebuilds the
            // instanced chunk immediately, which used to happen once for
            // every single leaf and caused the visible hitch when a canopy
            // started decaying.  Remove voxels first and rebuild once below.
            if (!removeRuntimeBlock(scene, blocks, block)) continue;

            updateNeighbors(block);
            notifyFluidChange(x, y, z, {
                previousType: blockType,
                blockType: null
            });

            removedPositions.push({ x, y, z });
            changed = true;

            if (entry.emitAction && onBlockAction) {
                onBlockAction({
                    type: 'remove',
                    x,
                    y,
                    z,
                    previousType: blockType
                });
            }
        }

        if (!changed) return;

        rebuildAffectedBlockChunksForPositions(
            scene,
            removedPositions
        );

        // One lighting/shadow refresh for the whole decay batch.
        scene.userData.requestShadowUpdate?.();
        scene.userData.requestLocalLightRefresh?.();
    }

    function removeBlock(hit, shouldDrop = true, emitAction = true, { sound = true } = {}) {
        if (!hit?.block) return false;
        const block = hit.block;
        const blockType = block.userData.blockType;
        const x = block.position.x;
        const y = block.position.y;
        const z = block.position.z;

        if (!removeRuntimeBlock(scene, blocks, block)) return false;
        if (sound) {
            playBlockSound(blockType, 'break', { volume: 0.8 });
        }
        updateNeighbors(block);
        rebuildAffectedBlockChunks(scene, x, z);
        notifyFluidChange(x, y, z, { previousType: blockType, blockType: null });

        if (isTreeLog(blockType)) {
            scheduleLeafDecayAround(x, y, z, emitAction);
        }

        if (shouldDrop && inventory) {
            const cropDrops = getCropHarvestDrops(blockType);
            if (cropDrops) {
                for (const drop of cropDrops) {
                    if (!drop?.type || !(drop.count > 0)) continue;
                    inventory.spawnDrop(
                        drop.type,
                        block.position.clone(),
                        drop.count
                    );
                }
            }
            else {
                const held = inventory.getSelectedStack?.()?.type || null;
                if (isCorrectToolForDrops(blockType, held)) {
                    inventory.spawnDrop(getDropType(blockType), block.position.clone(), 1);
                }
            }
        }
        scene.userData.requestShadowUpdate?.();
        scene.userData.requestLocalLightRefresh?.();

        if (emitAction && onBlockAction) {
            onBlockAction({
                type: 'remove',
                x,
                y,
                z,
                previousType: blockType
            });
        }

        return true;
    }

    function isExplosionProof(blockType) {
        const type = String(blockType || '').toLowerCase();
        return (
            EXPLOSION_PROOF_BLOCKS.has(type) ||
            type.includes('command_block')
        );
    }

    function coordinateHash(x, y, z) {
        const value = Math.sin(
            x * 12.9898 +
            y * 78.233 +
            z * 37.719
        ) * 43758.5453;
        return value - Math.floor(value);
    }

    function createPrimedTntMesh(position) {
        const materials =
            getBlockMaterials('tnt')
                .map(material => material.clone());

        for (const material of materials) {
            material.transparent = false;
            material.opacity = 1;
            material.emissive = new THREE.Color(0x000000);
            material.emissiveIntensity = 0;
        }

        const mesh = new THREE.Mesh(
            tntGeometry,
            materials
        );

        mesh.position.copy(position);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.userData.isPrimedTnt = true;
        scene.add(mesh);
        return mesh;
    }

    function disposePrimedTnt(tnt) {
        if (!tnt) return;
        tnt.mesh?.removeFromParent();
        const materials = Array.isArray(tnt.mesh?.material)
            ? tnt.mesh.material
            : [tnt.mesh?.material];
        for (const material of materials) {
            material?.dispose?.();
        }
    }

    function tntCollidesAt(x, y, z) {
        const blockMap = scene.userData.blockMap;
        if (!blockMap) return false;

        const minX = Math.floor(x - TNT_ENTITY_HALF_SIZE + 0.5);
        const maxX = Math.floor(x + TNT_ENTITY_HALF_SIZE + 0.5);
        const minY = Math.floor(y - TNT_ENTITY_HALF_SIZE + 0.5);
        const maxY = Math.floor(y + TNT_ENTITY_HALF_SIZE + 0.5);
        const minZ = Math.floor(z - TNT_ENTITY_HALF_SIZE + 0.5);
        const maxZ = Math.floor(z + TNT_ENTITY_HALF_SIZE + 0.5);

        for (let bx = minX; bx <= maxX; bx++) {
            for (let by = minY; by <= maxY; by++) {
                for (let bz = minZ; bz <= maxZ; bz++) {
                    const block = blockMap.get(getBlockKey(bx, by, bz));
                    const type = block?.userData?.blockType;
                    if (!block || !isBlockSolid(type)) continue;

                    const bounds = getBlockCollisionBounds(type);
                    const blockMinX = bx + bounds.minX;
                    const blockMaxX = bx + bounds.maxX;
                    const blockMinY = by + bounds.minY;
                    const blockMaxY = by + bounds.maxY;
                    const blockMinZ = bz + bounds.minZ;
                    const blockMaxZ = bz + bounds.maxZ;

                    if (
                        x + TNT_ENTITY_HALF_SIZE > blockMinX &&
                        x - TNT_ENTITY_HALF_SIZE < blockMaxX &&
                        y + TNT_ENTITY_HALF_SIZE > blockMinY &&
                        y - TNT_ENTITY_HALF_SIZE < blockMaxY &&
                        z + TNT_ENTITY_HALF_SIZE > blockMinZ &&
                        z - TNT_ENTITY_HALF_SIZE < blockMaxZ
                    ) {
                        return true;
                    }
                }
            }
        }

        return false;
    }

    function primeTntBlock(
        block,
        fuse = TNT_FUSE_SECONDS,
        emitAction = true,
        initialVelocity = null
    ) {
        if (!block || block.userData?.blockType !== 'tnt') return false;

        const position = block.position.clone();
        const key = getBlockKey(position.x, position.y, position.z);

        if (!removeBlock(
            { block, blockKey: key },
            false,
            emitAction,
            { sound: false }
        )) {
            return false;
        }

        const angle = coordinateHash(
            position.x,
            position.y,
            position.z
        ) * Math.PI * 2;

        const velocity = initialVelocity?.isVector3
            ? initialVelocity.clone()
            : new THREE.Vector3(
                Math.cos(angle) * 0.38,
                3.9,
                Math.sin(angle) * 0.38
            );

        primedTnts.push({
            mesh: createPrimedTntMesh(position),
            velocity,
            fuse: Math.max(0.05, Number(fuse) || TNT_FUSE_SECONDS),
            totalFuse: Math.max(0.05, Number(fuse) || TNT_FUSE_SECONDS)
        });

        return true;
    }

    function createExplosionFlash(position) {
        const light = new THREE.PointLight(
            0xffb35a,
            18,
            12,
            1.08
        );
        light.position.copy(position);
        scene.add(light);
        explosionEffects.push({
            light,
            remaining: 0.18,
            duration: 0.18
        });
    }

    function applyExplosionToPlayer(position) {
        if (!player || player.userData.gameMode === 'creative') return;

        const center = position.clone();
        center.y += 0.15;

        const playerCenter = player.position.clone();
        playerCenter.y += 0.9;

        const maxDistance = TNT_EXPLOSION_POWER * 2;
        const distance = playerCenter.distanceTo(center);
        if (distance >= maxDistance) return;

        const impact = THREE.MathUtils.clamp(
            1 - distance / maxDistance,
            0,
            1
        );

        const damage = Math.floor(
            ((impact * impact + impact) / 2) *
            7 * maxDistance +
            1
        );

        const killed = applyPlayerDamage(
            player,
            damage,
            'explosion',
            {
                explosionPower: TNT_EXPLOSION_POWER,
                distance
            }
        );

        if (!killed) {
            player.userData.velocityY = Math.max(
                Number(player.userData.velocityY) || 0,
                impact * 6.5
            );
        }
    }

    function explodeTnt(tnt) {
        const center = tnt.mesh.position.clone();
        disposePrimedTnt(tnt);
        createExplosionFlash(center);
        applyExplosionToPlayer(center);

        const blockMap = scene.userData.blockMap;
        if (!blockMap) return;

        const radius = TNT_EXPLOSION_POWER;
        const minX = Math.floor(center.x - radius);
        const maxX = Math.ceil(center.x + radius);
        const minY = Math.floor(center.y - radius);
        const maxY = Math.ceil(center.y + radius);
        const minZ = Math.floor(center.z - radius);
        const maxZ = Math.ceil(center.z + radius);
        const changed = [];
        const rebuildChunks = new Map();

        for (let x = minX; x <= maxX; x++) {
            for (let y = minY; y <= maxY; y++) {
                for (let z = minZ; z <= maxZ; z++) {
                    const block = blockMap.get(getBlockKey(x, y, z));
                    if (!block) continue;

                    const type = block.userData?.blockType;
                    if (!type || isBlockLiquid(type) || isExplosionProof(type)) {
                        continue;
                    }

                    const distance = center.distanceTo(block.position);
                    const noisyRadius =
                        radius - 0.35 +
                        coordinateHash(x, y, z) * 0.75;

                    if (distance > noisyRadius) continue;

                    if (type === 'tnt') {
                        const chainFuse =
                            0.5 +
                            coordinateHash(z, x, y) * 1.0;

                        const away = block.position.clone()
                            .sub(center)
                            .normalize()
                            .multiplyScalar(1.4);
                        away.y = Math.max(2.2, Math.abs(away.y) + 2.2);

                        primeTntBlock(
                            block,
                            chainFuse,
                            true,
                            away
                        );
                        continue;
                    }

                    const previousType = type;
                    const bx = block.position.x;
                    const by = block.position.y;
                    const bz = block.position.z;

                    if (!removeRuntimeBlock(scene, blocks, block)) {
                        continue;
                    }

                    changed.push({ x: bx, y: by, z: bz });
                    notifyFluidChange(bx, by, bz, { previousType, blockType: null });
                    rebuildChunks.set(
                        `${Math.floor(bx / 16)},${Math.floor(bz / 16)}`,
                        { x: bx, z: bz }
                    );

                    onBlockAction?.({
                        type: 'remove',
                        x: bx,
                        y: by,
                        z: bz,
                        previousType
                    });
                }
            }
        }

        for (const changedBlock of changed) {
            const positions = [
                [changedBlock.x + 1, changedBlock.y, changedBlock.z],
                [changedBlock.x - 1, changedBlock.y, changedBlock.z],
                [changedBlock.x, changedBlock.y + 1, changedBlock.z],
                [changedBlock.x, changedBlock.y - 1, changedBlock.z],
                [changedBlock.x, changedBlock.y, changedBlock.z + 1],
                [changedBlock.x, changedBlock.y, changedBlock.z - 1]
            ];

            for (const [nx, ny, nz] of positions) {
                const neighbor = blockMap.get(getBlockKey(nx, ny, nz));
                if (neighbor) updateBlockVisibility(neighbor, blockMap);
            }
        }

        for (const chunk of rebuildChunks.values()) {
            rebuildAffectedBlockChunks(scene, chunk.x, chunk.z);
        }

        scene.userData.requestShadowUpdate?.();
        scene.userData.requestLocalLightRefresh?.();
    }

    function updateExplosionEffects(delta) {
        for (let index = explosionEffects.length - 1; index >= 0; index--) {
            const effect = explosionEffects[index];
            effect.remaining -= delta;
            const ratio = THREE.MathUtils.clamp(
                effect.remaining / effect.duration,
                0,
                1
            );
            effect.light.intensity = 18 * ratio;
            if (effect.remaining <= 0) {
                effect.light.removeFromParent();
                explosionEffects.splice(index, 1);
            }
        }
    }

    function updatePrimedTnts(delta) {
        const dt = Math.max(0, Number(delta) || 0);
        updateExplosionEffects(dt);
        if (dt <= 0) return;

        for (let index = primedTnts.length - 1; index >= 0; index--) {
            const tnt = primedTnts[index];
            const mesh = tnt.mesh;

            tnt.fuse -= dt;
            tnt.velocity.y -= TNT_GRAVITY * dt;

            const nextX = mesh.position.x + tnt.velocity.x * dt;
            if (!tntCollidesAt(nextX, mesh.position.y, mesh.position.z)) {
                mesh.position.x = nextX;
            }
            else {
                tnt.velocity.x *= -0.42;
            }

            const nextZ = mesh.position.z + tnt.velocity.z * dt;
            if (!tntCollidesAt(mesh.position.x, mesh.position.y, nextZ)) {
                mesh.position.z = nextZ;
            }
            else {
                tnt.velocity.z *= -0.42;
            }

            const nextY = mesh.position.y + tnt.velocity.y * dt;
            if (!tntCollidesAt(mesh.position.x, nextY, mesh.position.z)) {
                mesh.position.y = nextY;
            }
            else if (tnt.velocity.y < 0) {
                tnt.velocity.y = Math.abs(tnt.velocity.y) * 0.30;
                tnt.velocity.x *= 0.72;
                tnt.velocity.z *= 0.72;

                if (tnt.velocity.y < 0.35) {
                    tnt.velocity.y = 0;
                }
            }
            else {
                tnt.velocity.y *= -0.30;
            }

            const progress = 1 - tnt.fuse / tnt.totalFuse;
            const flashRate = progress > 0.78 ? 16 : 7;
            const flashing =
                Math.floor(progress * flashRate * 4) % 2 === 0;

            const scale = flashing && progress > 0.55
                ? 1 + progress * 0.055
                : 1;
            mesh.scale.setScalar(scale);

            const materials = Array.isArray(mesh.material)
                ? mesh.material
                : [mesh.material];
            for (const material of materials) {
                if (!material?.emissive) continue;
                material.emissive.setHex(flashing ? 0xffffff : 0x000000);
                material.emissiveIntensity = flashing ? 0.55 : 0;
            }

            if (tnt.fuse <= 0) {
                primedTnts.splice(index, 1);
                explodeTnt(tnt);
            }
        }
    }

    function tryActivateBlock(hit) {
        const blockType = hit?.block?.userData?.blockType;
        if (blockType !== 'tnt') return false;

        const held = inventory?.getSelectedStack?.()?.type || null;
        if (held !== 'flint_and_steel' && held !== 'fire_charge') {
            return false;
        }

        if (
            held === 'fire_charge' &&
            !inventory?.consumeSelected?.(1)
        ) {
            return false;
        }

        return primeTntBlock(
            hit.block,
            TNT_FUSE_SECONDS,
            true
        );
    }

    function startMining() {
        if (interactionBlocked() || !hasGameplayPointer()) return false;
        const hit = getTargetBlock();
        if (!hit) return false;

        onMiningIntent?.({
            type: 'start',
            x: hit.block.position.x,
            y: hit.block.position.y,
            z: hit.block.position.z,
            startedAt: Date.now()
        });

        if (inventory?.getGameMode?.() === 'creative') {
            const removed = removeBlock(hit, false);
            if (removed) {
                breakRepeatCooldown = BREAK_REPEAT_DELAY;
            }
            return removed;
        }

        const held = inventory?.getSelectedStack?.()?.type || null;
        mining = {
            key: hit.blockKey,
            x: hit.block.position.x,
            y: hit.block.position.y,
            z: hit.block.position.z,
            startedAt: Date.now(),
            elapsed: 0,
            duration: getMiningTimeSeconds(hit.block.userData.blockType, held)
        };
        miningBar.classList.add('active');
        if (miningFill) miningFill.style.width = '0%';
        return true;
    }

    function stopMining(notify = true) {
        if (notify && mining) {
            onMiningIntent?.({
                type: 'cancel',
                x: mining.x,
                y: mining.y,
                z: mining.z,
                startedAt: mining.startedAt
            });
        }
        mining = null;
        miningBar.classList.remove('active');
        if (miningFill) miningFill.style.width = '0%';
    }

    function getHitWorldNormal(hit) {
        if (!hit) return null;
        const normal = hit.worldNormal
            ? hit.worldNormal.clone()
            : hit.face?.normal?.clone?.();
        if (!normal) return null;

        if (!hit.worldNormal && hit.renderObject?.matrixWorld) {
            normal.transformDirection(hit.renderObject.matrixWorld);
        }
        return normal.normalize();
    }

    function tryUseSpawnEgg(hit, allowOneShotItems) {
        if (!allowOneShotItems) return false;

        const selected = inventory?.getSelectedStack?.();
        const itemType = String(selected?.type || '').toLowerCase();
        if (!itemType.endsWith('_spawn_egg')) return false;

        const mobSystem = scene.userData.mobSystem;
        if (!mobSystem?.spawnFromEgg) return false;

        const normal = getHitWorldNormal(hit);
        if (!normal) return false;

        const point = hit.point?.clone?.() || hit.block.position.clone();
        // Put the requested spawn just outside the clicked face.  mobSystem
        // then snaps the entity to the nearest valid ground and verifies its
        // collision box before committing the spawn.
        point.addScaledVector(normal, 0.56);

        const spawned = mobSystem.spawnFromEgg(itemType, {
            x: point.x,
            y: point.y,
            z: point.z
        });
        if (!spawned) return false;

        if (inventory?.getGameMode?.() !== 'creative') {
            inventory?.consumeSelected?.(1);
        }
        return true;
    }

    function tryCreatePath(hit, allowOneShotItems) {
        if (!allowOneShotItems || !hit?.block) return false;

        const held =
            String(
                inventory
                    ?.getSelectedStack?.()
                    ?.type ||
                ''
            ).toLowerCase();

        if (!held.endsWith('_shovel')) {
            return false;
        }

        const currentType =
            String(
                hit.block.userData
                    ?.blockType ||
                ''
            );

        if (!PATHABLE_BLOCKS.has(currentType)) {
            return false;
        }

        const normal =
            getHitWorldNormal(hit);

        if (!normal || normal.y < 0.5) {
            return false;
        }

        const x =
            Math.round(
                hit.block.position.x
            );

        const y =
            Math.round(
                hit.block.position.y
            );

        const z =
            Math.round(
                hit.block.position.z
            );

        const above =
            scene.userData.blockMap
                ?.get(
                    getBlockKey(
                        x,
                        y + 1,
                        z
                    )
                );

        if (
            above &&
            isBlockSolid(
                above.userData
                    ?.blockType
            )
        ) {
            return false;
        }

        const changed =
            applyNetworkBlockState(
                x,
                y,
                z,
                'dirt_path',
                {
                    sound:
                        true
                }
            );

        if (!changed) {
            return false;
        }

        // Keep multiplayer compatible without introducing a special block
        // protocol: replacement is represented as remove + place.
        onBlockAction?.({
            type:
                'remove',
            x,
            y,
            z,
            blockType:
                currentType,
            tool:
                held
        });

        onBlockAction?.({
            type:
                'place',
            x,
            y,
            z,
            blockType:
                'dirt_path',
            previousType:
                currentType,
            tool:
                held
        });

        window.dispatchEvent(
            new CustomEvent(
                'project-minecraft-path-made',
                {
                    detail: {
                        x,
                        y,
                        z,
                        previousType:
                            currentType
                    }
                }
            )
        );

        return true;
    }

    function placeBlock({ allowOneShotItems = true } = {}) {
        if (interactionBlocked() || !hasGameplayPointer()) return false;
        const hit = getTargetBlock();
        if (!hit) {
            if (!allowOneShotItems) return false;
            return tryFeedPlayer(
                player,
                inventory?.getSelectedStack?.()?.type,
                () => inventory?.consumeSelected?.(1)
            );
        }
        if (!hit.face && !hit.worldNormal) return false;

        if (tryCreatePath(hit, allowOneShotItems)) return true;

        if (tryActivateBlock(hit)) return true;

        if (inventory?.openBlock?.(hit.block, hit.blockKey)) {
            rightMouseDown = false;
            return true;
        }

        if (tryUseSpawnEgg(hit, allowOneShotItems)) return true;

        if (
            allowOneShotItems &&
            tryFeedPlayer(
                player,
                inventory?.getSelectedStack?.()?.type,
                () => inventory?.consumeSelected?.(1)
            )
        ) {
            return true;
        }

        const selected = inventory?.getSelectedStack?.();
        const blockType = selected?.type;
        if (!blockType || !isPlaceableBlock(blockType)) return false;

        const normal = getHitWorldNormal(hit);
        if (!normal) return false;

        const position = hit.block.position.clone().add(normal.multiplyScalar(BLOCK_SIZE));
        position.set(Math.round(position.x), Math.round(position.y), Math.round(position.z));

        if (playerIntersectsBlock(position, blockType) || blockExistsAt(position)) return false;
        if (!inventory?.consumeSelected?.(1)) return false;

        const blockMap = scene.userData.blockMap;
        const replacedLiquid =
            blockMap?.get(
                getBlockKey(position.x, position.y, position.z)
            );

        if (replacedLiquid && isBlockLiquid(replacedLiquid.userData?.blockType)) {
            removeRuntimeBlock(scene, blocks, replacedLiquid);
        }

        const newBlock = addRuntimeBlock(scene, blocks, blockType, position.x, position.y, position.z);
        if (!newBlock) {
            inventory?.addItem?.(blockType, 1);
            return false;
        }

        updateBlockVisibility(newBlock, blockMap);
        updateNeighbors(newBlock);
        rebuildAffectedBlockChunks(scene, position.x, position.z);
        notifyFluidChange(position.x, position.y, position.z, {
            previousType: replacedLiquid?.userData?.blockType || null,
            blockType
        });
        playBlockSound(blockType, 'place', { volume: 0.8 });
        scene.userData.requestShadowUpdate?.();
        scene.userData.requestLocalLightRefresh?.();

        onBlockAction?.({
            type: 'place',
            x: position.x,
            y: position.y,
            z: position.z,
            blockType
        });

        return true;
    }

    function getBlockStateAt(x, y, z) {
        const block = scene.userData.blockMap?.get(getBlockKey(x, y, z));
        return block?.userData?.blockType || null;
    }

    function applyNetworkBlockState(x, y, z, blockType, { sound = false } = {}) {
        const blockMap = scene.userData.blockMap;
        const key = getBlockKey(x, y, z);
        const existing = blockMap?.get(key) || null;
        const existingType = existing?.userData?.blockType || null;

        if (blockType === existingType) {
            return false;
        }

        if (existing) {
            removeBlock({ block: existing, blockKey: key }, false, false);
        }

        if (!blockType) {
            return Boolean(existing);
        }

        const newBlock = addRuntimeBlock(scene, blocks, blockType, x, y, z);
        if (!newBlock) return false;

        updateBlockVisibility(newBlock, blockMap);
        updateNeighbors(newBlock);
        rebuildAffectedBlockChunks(scene, x, z);
        notifyFluidChange(x, y, z, { previousType: existingType, blockType });
        if (sound) playBlockSound(blockType, 'place', { volume: 0.45 });
        scene.userData.requestShadowUpdate?.();
        scene.userData.requestLocalLightRefresh?.();
        return true;
    }

    function applyNetworkAction(action, options = {}) {
        if (!action || !Number.isFinite(action.x) || !Number.isFinite(action.y) || !Number.isFinite(action.z)) {
            return false;
        }

        if (action.type === 'remove') {
            return applyNetworkBlockState(action.x, action.y, action.z, null, options);
        }

        if (action.type === 'place' && action.blockType) {
            return applyNetworkBlockState(action.x, action.y, action.z, String(action.blockType), options);
        }

        return false;
    }

    function blockExistsAt(position) {
        const existing =
            scene.userData.blockMap?.get(
                getBlockKey(position.x, position.y, position.z)
            );

        return Boolean(
            existing &&
            !isBlockLiquid(existing.userData?.blockType)
        );
    }

    function playerIntersectsBlock(position, blockType) {
        if (!isBlockSolid(blockType)) {
            return false;
        }

        const playerWidth = 0.6;
        const playerHeight = player.userData.isCrouching ? 1.2 : 1.8;
        const halfWidth = playerWidth / 2;
        const playerMinX = player.position.x - halfWidth;
        const playerMaxX = player.position.x + halfWidth;
        const playerMinY = player.position.y;
        const playerMaxY = player.position.y + playerHeight;
        const playerMinZ = player.position.z - halfWidth;
        const playerMaxZ = player.position.z + halfWidth;
        const localBounds = getBlockCollisionBounds(blockType);
        const blockMinX = position.x + localBounds.minX;
        const blockMaxX = position.x + localBounds.maxX;
        const blockMinY = position.y + localBounds.minY;
        const blockMaxY = position.y + localBounds.maxY;
        const blockMinZ = position.z + localBounds.minZ;
        const blockMaxZ = position.z + localBounds.maxZ;

        return (
            playerMaxX > blockMinX &&
            playerMinX < blockMaxX &&
            playerMaxY > blockMinY &&
            playerMinY < blockMaxY &&
            playerMaxZ > blockMinZ &&
            playerMinZ < blockMaxZ
        );
    }

    function update(delta) {
        const dt = Math.max(0, Number(delta) || 0);

        updatePrimedTnts(dt);
        updateLeafDecay(dt);

        breakRepeatCooldown = Math.max(
            0,
            breakRepeatCooldown - dt
        );
        placeRepeatCooldown = Math.max(
            0,
            placeRepeatCooldown - dt
        );

        if (
            interactionBlocked() ||
            !hasGameplayPointer()
        ) {
            selection.visible = false;
            stopMining();
            return;
        }

        currentTarget = getTargetBlock();
        if (currentTarget?.block) {
            const targetBlock = currentTarget.block;
            const bounds = getBlockSelectionBounds(
                targetBlock.userData?.blockType
            );

            selection.visible = true;
            selection.position.set(
                targetBlock.position.x + (bounds.minX + bounds.maxX) / 2,
                targetBlock.position.y + (bounds.minY + bounds.maxY) / 2,
                targetBlock.position.z + (bounds.minZ + bounds.maxZ) / 2
            );
            selection.scale.set(
                Math.max(0.02, bounds.maxX - bounds.minX),
                Math.max(0.02, bounds.maxY - bounds.minY),
                Math.max(0.02, bounds.maxZ - bounds.minZ)
            );
        }
        else {
            selection.visible = false;
        }

        if (leftMouseDown) {
            if (!mining) {
                if (
                    breakRepeatCooldown <= 0 &&
                    currentTarget
                ) {
                    startMining();
                }
            }
            else if (
                !currentTarget ||
                currentTarget.blockKey !== mining.key
            ) {
                stopMining();
                breakRepeatCooldown = 0;
                if (currentTarget) startMining();
            }
            else if (!Number.isFinite(mining.duration)) {
                if (miningFill) miningFill.style.width = '0%';
            }
            else {
                mining.elapsed += dt;
                const progress = Math.min(
                    1,
                    mining.elapsed / Math.max(0.01, mining.duration)
                );

                if (miningFill) {
                    miningFill.style.width = `${progress * 100}%`;
                }

                if (progress >= 1) {
                    const hit = currentTarget;
                    stopMining(false);
                    if (removeBlock(hit, true)) {
                        breakRepeatCooldown = BREAK_REPEAT_DELAY;
                    }
                }
            }
        }
        else if (mining) {
            stopMining();
        }

        if (
            rightMouseDown &&
            placeRepeatCooldown <= 0
        ) {
            const placedOrUsed = placeBlock({ allowOneShotItems: false });
            placeRepeatCooldown = placedOrUsed
                ? PLACE_REPEAT_DELAY
                : RETRY_INTERACTION_DELAY;
        }
    }

    function resetInteractionInput() {
        leftMouseDown = false;
        rightMouseDown = false;
        breakRepeatCooldown = 0;
        placeRepeatCooldown = 0;
        stopMining();
        itemActions
            ?.cancelUse
            ?.();
    }

    function onMouseDown(event) {
        if (
            interactionBlocked() ||
            !hasGameplayPointer()
        ) {
            return;
        }

        if (event.button === 0) {
            leftMouseDown = true;
            breakRepeatCooldown = 0;
            startMining();
            return;
        }

        if (event.button === 2) {
            if (
                itemActions
                    ?.onUseStart
                    ?.({
                        hit:
                            getTargetBlock()
                    })
            ) {
                rightMouseDown = false;
                placeRepeatCooldown = PLACE_REPEAT_DELAY;
                return;
            }

            rightMouseDown = true;
            placeRepeatCooldown = 0;
            const placedOrUsed = placeBlock();
            placeRepeatCooldown = placedOrUsed
                ? PLACE_REPEAT_DELAY
                : RETRY_INTERACTION_DELAY;
        }
    }

    function onMouseUp(event) {
        if (event.button === 0) {
            leftMouseDown = false;
            stopMining();
        }
        else if (event.button === 2) {
            rightMouseDown = false;
            itemActions
                ?.onUseRelease
                ?.();
        }
    }

    function onPointerLockChange() {
        if (!hasGameplayPointer()) {
            resetInteractionInput();
        }
    }

    renderer.domElement.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('blur', resetInteractionInput);
    window.addEventListener('project-minecraft-input-reset', resetInteractionInput);
    document.addEventListener('pointerlockchange', onPointerLockChange);

    renderer.domElement.addEventListener('contextmenu', event => event.preventDefault());

    return {
        getTargetBlock,
        update,
        cancelMining: stopMining,
        getSelectedBlock: () => currentTarget?.block || null,
        getBlockStateAt,
        applyNetworkAction,
        applyNetworkBlockState
    };
}
