import * as THREE from 'three';

import {
    getBlockKey,
    updateBlockVisibility,
    addRuntimeBlock,
    removeRuntimeBlock,
    rebuildAffectedBlockChunks,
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

const BLOCK_SIZE = 1;
const MAX_REACH = 5;
const raycaster = new THREE.Raycaster();
raycaster.near = 0;
raycaster.far = MAX_REACH;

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
    const onBlockAction = typeof options.onBlockAction === 'function'
        ? options.onBlockAction
        : null;
    const onMiningIntent = typeof options.onMiningIntent === 'function'
        ? options.onMiningIntent
        : null;
    let mining = null;
    let leftMouseDown = false;
    let currentTarget = null;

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
        return inventory?.isOpen?.() || document.body.classList.contains('pause-open');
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

    function removeBlock(hit, shouldDrop = true, emitAction = true) {
        if (!hit?.block) return false;
        const block = hit.block;
        const blockType = block.userData.blockType;
        const x = block.position.x;
        const y = block.position.y;
        const z = block.position.z;

        if (!removeRuntimeBlock(scene, blocks, block)) return false;
        playBlockSound(blockType, 'break', { volume: 0.8 });
        updateNeighbors(block);
        rebuildAffectedBlockChunks(scene, x, z);

        if (shouldDrop && inventory) {
            const held = inventory.getSelectedStack?.()?.type || null;
            if (isCorrectToolForDrops(blockType, held)) {
                inventory.spawnDrop(getDropType(blockType), block.position.clone(), 1);
            }
        }
        scene.userData.requestShadowUpdate?.();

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

    function startMining() {
        if (interactionBlocked()) return;
        const hit = getTargetBlock();
        if (!hit) return;

        onMiningIntent?.({
            type: 'start',
            x: hit.block.position.x,
            y: hit.block.position.y,
            z: hit.block.position.z,
            startedAt: Date.now()
        });

        if (inventory?.getGameMode?.() === 'creative') {
            removeBlock(hit, false);
            return;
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

    function placeBlock() {
        if (interactionBlocked()) return;
        const hit = getTargetBlock();
        if (!hit || (!hit.face && !hit.worldNormal)) return;

        if (inventory?.openBlock?.(hit.block, hit.blockKey)) return;

        const selected = inventory?.getSelectedStack?.();
        const blockType = selected?.type;
        if (!blockType || !isPlaceableBlock(blockType)) return;

        const normal = hit.worldNormal
            ? hit.worldNormal.clone()
            : hit.face.normal.clone();

        if (!hit.worldNormal) {
            normal.transformDirection(
                hit.renderObject.matrixWorld
            );
        }

        const position = hit.block.position.clone().add(normal.multiplyScalar(BLOCK_SIZE));
        position.set(Math.round(position.x), Math.round(position.y), Math.round(position.z));

        if (playerIntersectsBlock(position, blockType) || blockExistsAt(position)) return;
        if (!inventory?.consumeSelected?.(1)) return;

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
            return;
        }

        updateBlockVisibility(newBlock, blockMap);
        updateNeighbors(newBlock);
        rebuildAffectedBlockChunks(scene, position.x, position.z);
        playBlockSound(blockType, 'place', { volume: 0.8 });
        scene.userData.requestShadowUpdate?.();

        onBlockAction?.({
            type: 'place',
            x: position.x,
            y: position.y,
            z: position.z,
            blockType
        });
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
        if (sound) playBlockSound(blockType, 'place', { volume: 0.45 });
        scene.userData.requestShadowUpdate?.();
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
        if (interactionBlocked()) {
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
        } else {
            selection.visible = false;
        }

        if (!leftMouseDown || !mining) return;
        if (!currentTarget || currentTarget.blockKey !== mining.key) {
            stopMining();
            if (leftMouseDown && currentTarget) startMining();
            return;
        }

        if (!Number.isFinite(mining.duration)) {
            miningFill.style.width = '0%';
            return;
        }

        mining.elapsed += delta;
        const progress = Math.min(1, mining.elapsed / Math.max(0.01, mining.duration));
        if (miningFill) miningFill.style.width = `${progress * 100}%`;
        if (progress >= 1) {
            const hit = currentTarget;
            stopMining(false);
            removeBlock(hit, true);
            if (leftMouseDown) startMining();
        }
    }

    renderer.domElement.addEventListener('mousedown', event => {
        if (interactionBlocked()) return;
        if (event.button === 0) {
            leftMouseDown = true;
            startMining();
        } else if (event.button === 2) {
            placeBlock();
        }
    });

    window.addEventListener('mouseup', event => {
        if (event.button === 0) {
            leftMouseDown = false;
            stopMining();
        }
    });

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
