import * as THREE from 'three';

import { isBlockSolid } from '../blocks/block_properties.js';
import { getBlockKey } from '../world/world_generator.js';
import { MOB_DEFINITIONS } from './mob_definitions.js';
import {
    createMobModel,
    disposeMobModel,
    updateMobModelAnimation
} from './mob_model.js';

const INITIAL_SPECIES = ['pig', 'cow', 'sheep', 'chicken'];

function getBlockType(blockMap, x, y, z) {
    return blockMap.get(getBlockKey(x, y, z))?.userData?.blockType || null;
}

function canOccupy(blockMap, x, y, z, collisionBox) {
    const halfWidth = (collisionBox?.width || 0.8) / 2;
    const halfDepth = (collisionBox?.depth || collisionBox?.width || 0.8) / 2;
    const height = collisionBox?.height || 1;
    const minX = x - halfWidth;
    const maxX = x + halfWidth;
    const minY = y + 0.02;
    const maxY = y + height - 0.02;
    const minZ = z - halfDepth;
    const maxZ = z + halfDepth;

    const startX = Math.floor(minX + 0.5);
    const endX = Math.floor(maxX + 0.5);
    const startY = Math.floor(minY + 0.5);
    const endY = Math.floor(maxY + 0.5);
    const startZ = Math.floor(minZ + 0.5);
    const endZ = Math.floor(maxZ + 0.5);

    for (let bx = startX; bx <= endX; bx++) {
        for (let by = startY; by <= endY; by++) {
            for (let bz = startZ; bz <= endZ; bz++) {
                if (isBlockSolid(getBlockType(blockMap, bx, by, bz))) return false;
            }
        }
    }
    return true;
}

function findGround(blockMap, x, z, aroundY) {
    const bx = Math.round(x);
    const bz = Math.round(z);
    const top = Math.floor(aroundY + 10);
    const bottom = Math.floor(aroundY - 18);

    for (let y = top; y >= bottom; y--) {
        const type = getBlockType(blockMap, bx, y, bz);
        if (!isBlockSolid(type)) continue;
        const above = getBlockType(blockMap, bx, y + 1, bz);
        const above2 = getBlockType(blockMap, bx, y + 2, bz);
        if (!isBlockSolid(above) && !isBlockSolid(above2)) {
            return y + 0.5;
        }
    }
    return null;
}

function createEntry(species, index, scene, player, blockMap) {
    const definition = MOB_DEFINITIONS[species];
    const model = createMobModel(species);
    if (!definition || !model) return null;

    const angle = (index / INITIAL_SPECIES.length) * Math.PI * 2 + 0.45;
    const radius = 6 + index * 1.35;
    const x = player.position.x + Math.cos(angle) * radius;
    const z = player.position.z + Math.sin(angle) * radius;
    const groundY = findGround(blockMap, x, z, player.position.y);
    if (groundY == null) {
        disposeMobModel(model);
        return null;
    }

    model.position.set(x, groundY, z);
    model.userData.entityId = `local-${species}-${index}`;
    model.userData.mobState = 'idle';
    scene.add(model);

    return {
        id: model.userData.entityId,
        species,
        definition,
        model,
        heading: angle + Math.PI,
        nextTurnAt: 1.5 + index * 0.7,
        walking: false,
        phase: index * 1.7
    };
}

export function createMobSystem({ scene, player, enabled = true } = {}) {
    const entries = [];
    let spawnRetry = 0;
    let elapsed = 0;
    let initialized = false;

    function trySpawn() {
        if (!enabled || initialized) return;
        const blockMap = scene?.userData?.blockMap;
        if (!(blockMap instanceof Map) || blockMap.size === 0) return;

        const spawned = [];
        INITIAL_SPECIES.forEach((species, index) => {
            const entry = createEntry(species, index, scene, player, blockMap);
            if (entry) spawned.push(entry);
        });
        if (!spawned.length) return;

        entries.push(...spawned);
        initialized = true;
        scene.userData.mobEntities = entries;
    }

    function update(delta) {
        if (!enabled) return;
        const safeDelta = Math.min(0.05, Math.max(0, Number(delta) || 0));
        elapsed += safeDelta;
        spawnRetry -= safeDelta;

        if (!initialized && spawnRetry <= 0) {
            spawnRetry = 1;
            trySpawn();
        }

        const blockMap = scene?.userData?.blockMap;
        if (!(blockMap instanceof Map)) return;

        for (const entry of entries) {
            const { model, definition } = entry;
            if (elapsed >= entry.nextTurnAt) {
                entry.heading += Math.sin(entry.phase + elapsed * 0.53) * 1.25;
                entry.nextTurnAt = elapsed + 3.4 + (entry.phase % 1.8);
            }

            const distanceToPlayer = model.position.distanceTo(player.position);
            const shouldWalk = distanceToPlayer < 46 && Math.sin(elapsed * 0.55 + entry.phase) > -0.35;
            entry.walking = shouldWalk;

            let actualSpeed = 0;
            if (shouldWalk) {
                const speed = definition.moveSpeed || 0.7;
                const dx = -Math.sin(entry.heading) * speed * safeDelta;
                const dz = -Math.cos(entry.heading) * speed * safeDelta;
                const nx = model.position.x + dx;
                const nz = model.position.z + dz;
                const groundY = findGround(blockMap, nx, nz, model.position.y + 0.5);

                if (
                    groundY != null &&
                    Math.abs(groundY - model.position.y) <= 1.05 &&
                    canOccupy(blockMap, nx, groundY, nz, definition.collisionBox)
                ) {
                    model.position.set(nx, groundY, nz);
                    model.rotation.y = entry.heading;
                    actualSpeed = speed;
                }
                else {
                    entry.heading += Math.PI * (0.5 + ((entry.phase % 1) * 0.35));
                }
            }

            const toPlayer = new THREE.Vector3().subVectors(player.position, model.position);
            const localTargetYaw = THREE.MathUtils.clamp(
                Math.atan2(-toPlayer.x, -toPlayer.z) - model.rotation.y,
                -0.7,
                0.7
            );
            const vertical = (player.position.y + 1.45) - (model.position.y + definition.eyeHeight);
            const lookPitch = THREE.MathUtils.clamp(-Math.atan2(vertical, Math.max(1.2, Math.hypot(toPlayer.x, toPlayer.z))), -0.45, 0.45);

            updateMobModelAnimation(model, {
                delta: safeDelta,
                time: elapsed + entry.phase,
                walking: entry.walking && actualSpeed > 0,
                speed: actualSpeed,
                headYaw: distanceToPlayer < 10 ? localTargetYaw : 0,
                headPitch: distanceToPlayer < 10 ? lookPitch : 0
            });
        }
    }

    function dispose() {
        for (const entry of entries) disposeMobModel(entry.model);
        entries.length = 0;
        if (scene?.userData?.mobEntities === entries) delete scene.userData.mobEntities;
    }

    return { update, dispose, entries };
}
