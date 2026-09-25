import * as THREE from 'three';

import {
    isBlockLiquid,
    isBlockSolid
} from '../blocks/block_properties.js';

import {
    CHUNK_SIZE,
    getBlockKey,
    getTerrainInfo
} from '../world/world_generator.js';

import { random2D } from '../world/world_seed.js';
import { MOB_DEFINITIONS } from './mob_definitions.js';
import {
    createMobModel,
    disposeMobModel,
    updateMobModelAnimation
} from './mob_model.js';

const NATURAL_CREATURE_CAP = 34;
const NATURAL_CHUNKS_PER_PASS = 5;
const NATURAL_SPAWN_PASS_SECONDS = 0.65;
const NATURAL_MIN_PLAYER_DISTANCE = 14;
const NATURAL_MAX_PLAYER_DISTANCE = 72;
const NATURAL_RELEASE_DISTANCE = 104;
const NATURAL_CHUNK_SPAWN_CHANCE = 0.46;

const PASSIVE_GROUND_BLOCKS = new Set([
    'grass_block'
]);

// Vanilla's passive-creature pool is weighted (sheep 12, pigs/chickens 10,
// cows 8 in the common grassland pool).  Keep that relationship here while
// limiting species to the four models that have already been validated.
const COMMON_PASSIVE_POOL = Object.freeze([
    Object.freeze({ species: 'sheep', weight: 12 }),
    Object.freeze({ species: 'pig', weight: 10 }),
    Object.freeze({ species: 'chicken', weight: 10 }),
    Object.freeze({ species: 'cow', weight: 8 })
]);

const CHICKEN_HEAVY_POOL = Object.freeze([
    Object.freeze({ species: 'chicken', weight: 16 }),
    Object.freeze({ species: 'pig', weight: 8 }),
    Object.freeze({ species: 'cow', weight: 5 }),
    Object.freeze({ species: 'sheep', weight: 5 })
]);

const COLD_PASSIVE_POOL = Object.freeze([
    Object.freeze({ species: 'sheep', weight: 16 }),
    Object.freeze({ species: 'cow', weight: 7 }),
    Object.freeze({ species: 'pig', weight: 6 }),
    Object.freeze({ species: 'chicken', weight: 5 })
]);

const NATURAL_PASSIVE_POOLS = Object.freeze({
    plains: COMMON_PASSIVE_POOL,
    sunflower_plains: COMMON_PASSIVE_POOL,
    meadow: COMMON_PASSIVE_POOL,
    forest: COMMON_PASSIVE_POOL,
    flower_forest: COMMON_PASSIVE_POOL,
    birch_forest: COMMON_PASSIVE_POOL,
    cherry_grove: COMMON_PASSIVE_POOL,
    savanna: COMMON_PASSIVE_POOL,
    windswept_hills: COMMON_PASSIVE_POOL,

    taiga: COLD_PASSIVE_POOL,
    old_growth_taiga: COLD_PASSIVE_POOL,
    snowy_taiga: COLD_PASSIVE_POOL,
    snowy_plains: COLD_PASSIVE_POOL,

    jungle: CHICKEN_HEAVY_POOL,
    sparse_jungle: CHICKEN_HEAVY_POOL,
    swamp: CHICKEN_HEAVY_POOL,
    mangrove_swamp: CHICKEN_HEAVY_POOL
});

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

function getGroundBlockType(blockMap, x, y, z) {
    return getBlockType(
        blockMap,
        Math.round(x),
        Math.round(y - 0.5),
        Math.round(z)
    );
}

function isDryMobSpace(blockMap, x, y, z) {
    const bx = Math.round(x);
    const bz = Math.round(z);
    const feetBlock = getBlockType(blockMap, bx, Math.round(y + 0.5), bz);
    const bodyBlock = getBlockType(blockMap, bx, Math.round(y + 1.5), bz);
    return !isBlockLiquid(feetBlock) && !isBlockLiquid(bodyBlock);
}

function canNaturallyStand(blockMap, x, y, z, definition) {
    return (
        PASSIVE_GROUND_BLOCKS.has(getGroundBlockType(blockMap, x, y, z)) &&
        isDryMobSpace(blockMap, x, y, z) &&
        canOccupy(blockMap, x, y, z, definition.collisionBox)
    );
}

function finiteOr(value, fallback) {
    const number = Number(value);
    return Number.isFinite(number) ? number : fallback;
}

function parseChunkKey(chunkKey) {
    const [x, z] = String(chunkKey || '').split(',').map(Number);
    if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
    return { x, z };
}

function chooseWeightedSpecies(pool, roll) {
    if (!Array.isArray(pool) || pool.length === 0) return null;
    const total = pool.reduce((sum, entry) => sum + Math.max(0, entry.weight || 0), 0);
    if (!(total > 0)) return null;

    let cursor = THREE.MathUtils.clamp(roll, 0, 0.999999) * total;
    for (const entry of pool) {
        cursor -= Math.max(0, entry.weight || 0);
        if (cursor < 0) return entry.species;
    }
    return pool[pool.length - 1].species;
}

function getNaturalPoolForBiome(biomeId) {
    return NATURAL_PASSIVE_POOLS[String(biomeId || '').toLowerCase()] || null;
}

function getChunkCenter(chunkX, chunkZ) {
    return {
        x: chunkX * CHUNK_SIZE + CHUNK_SIZE * 0.5,
        z: chunkZ * CHUNK_SIZE + CHUNK_SIZE * 0.5
    };
}

export function createMobSystem({ scene, player, enabled = true } = {}) {
    const entries = [];
    const processedNaturalChunks = new Set();
    const naturalPopulationByChunk = new Map();
    let elapsed = 0;
    let spawnSerial = 0;
    let naturalSpawnTimer = 0;
    let naturalScanCursor = 0;

    function trackNaturalEntry(entry, chunkKey) {
        if (!entry || !chunkKey) return;
        entry.naturalChunkKey = chunkKey;
        naturalPopulationByChunk.set(
            chunkKey,
            (naturalPopulationByChunk.get(chunkKey) || 0) + 1
        );
    }

    function releaseNaturalEntry(entry) {
        const chunkKey = entry?.naturalChunkKey;
        if (!chunkKey) return;

        const next = Math.max(0, (naturalPopulationByChunk.get(chunkKey) || 0) - 1);
        if (next > 0) {
            naturalPopulationByChunk.set(chunkKey, next);
        }
        else {
            naturalPopulationByChunk.delete(chunkKey);
            // A chunk may produce a fresh passive pack if it is unloaded and
            // visited again later in the same session.
            processedNaturalChunks.delete(chunkKey);
        }
    }

    function addMob(species, position, {
        heading = 0,
        snapToGround = true,
        entityId = null,
        spawnReason = 'command',
        naturalChunkKey = null
    } = {}) {
        if (!enabled) return null;

        const definition = MOB_DEFINITIONS[String(species || '').toLowerCase()];
        const blockMap = scene?.userData?.blockMap;
        if (!definition || !(blockMap instanceof Map) || blockMap.size === 0) return null;

        const model = createMobModel(definition.id);
        if (!model) return null;

        const x = finiteOr(position?.x, player?.position?.x || 0);
        const z = finiteOr(position?.z, player?.position?.z || 0);
        const yHint = finiteOr(position?.y, player?.position?.y || 0);
        const y = snapToGround
            ? findGround(blockMap, x, z, yHint)
            : yHint;

        if (y == null || !canOccupy(blockMap, x, y, z, definition.collisionBox)) {
            disposeMobModel(model);
            return null;
        }

        const serial = ++spawnSerial;
        model.position.set(x, y, z);
        model.rotation.y = finiteOr(heading, 0);
        model.userData.entityId = entityId || `local-${definition.id}-${serial}`;
        model.userData.mobState = 'idle';
        model.userData.mobSpecies = definition.id;
        model.userData.spawnReason = spawnReason;
        scene.add(model);

        const entry = {
            id: model.userData.entityId,
            species: definition.id,
            definition,
            model,
            heading: model.rotation.y,
            nextTurnAt: elapsed + 2.2 + ((serial * 0.71) % 2.6),
            walking: false,
            phase: serial * 1.371,
            spawnReason,
            naturalChunkKey: null
        };

        entries.push(entry);
        if (spawnReason === 'natural' && naturalChunkKey) {
            trackNaturalEntry(entry, naturalChunkKey);
        }
        scene.userData.mobEntities = entries;
        return entry;
    }

    function removeMobAt(index) {
        const entry = entries[index];
        if (!entry) return;
        releaseNaturalEntry(entry);
        disposeMobModel(entry.model);
        entries.splice(index, 1);
    }

    function spawn(species, position, options = {}) {
        return addMob(species, position, options);
    }

    function spawnFromEgg(itemId, position, options = {}) {
        const id = String(itemId || '').toLowerCase();
        if (!id.endsWith('_spawn_egg')) return null;
        const species = id.slice(0, -'_spawn_egg'.length);
        return addMob(species, position, {
            ...options,
            spawnReason: options.spawnReason || 'spawn_egg'
        });
    }

    function countNaturalMobs() {
        let count = 0;
        for (const entry of entries) {
            if (entry.spawnReason === 'natural') count++;
        }
        return count;
    }

    function spawnNaturalPack(chunkKey, chunkX, chunkZ) {
        const blockMap = scene?.userData?.blockMap;
        if (!(blockMap instanceof Map)) return 0;

        const center = getChunkCenter(chunkX, chunkZ);
        const centerDistance = Math.hypot(
            center.x - player.position.x,
            center.z - player.position.z
        );

        if (
            centerDistance < NATURAL_MIN_PLAYER_DISTANCE ||
            centerDistance > NATURAL_MAX_PLAYER_DISTANCE
        ) {
            return -1;
        }

        const centerProfile = getTerrainInfo(scene, center.x, center.z);
        if (
            !centerProfile ||
            centerProfile.isOcean ||
            centerProfile.isRiver ||
            centerProfile.hasSurfaceWater
        ) {
            return 0;
        }

        const pool = getNaturalPoolForBiome(centerProfile.biome?.id);
        if (!pool) return 0;

        const spawnRoll = random2D(chunkX, chunkZ, 94001);
        if (spawnRoll > NATURAL_CHUNK_SPAWN_CHANCE) return 0;

        const species = chooseWeightedSpecies(
            pool,
            random2D(chunkX, chunkZ, 94017)
        );
        const definition = MOB_DEFINITIONS[species];
        if (!definition) return 0;

        const remainingCap = NATURAL_CREATURE_CAP - countNaturalMobs();
        if (remainingCap <= 0) return -1;

        const requestedPack = 2 + Math.floor(random2D(chunkX, chunkZ, 94031) * 3);
        const packSize = Math.min(requestedPack, remainingCap);
        const anchorX = chunkX * CHUNK_SIZE + 3 + Math.floor(random2D(chunkX, chunkZ, 94047) * (CHUNK_SIZE - 6));
        const anchorZ = chunkZ * CHUNK_SIZE + 3 + Math.floor(random2D(chunkX, chunkZ, 94061) * (CHUNK_SIZE - 6));
        let spawned = 0;

        for (let index = 0; index < packSize; index++) {
            const angle = random2D(chunkX * 31 + index, chunkZ * 37 - index, 94079) * Math.PI * 2;
            const radius = index === 0
                ? 0
                : 1.5 + random2D(chunkX * 41 - index, chunkZ * 43 + index, 94091) * 4.2;
            const x = anchorX + Math.cos(angle) * radius;
            const z = anchorZ + Math.sin(angle) * radius;

            if (
                x < chunkX * CHUNK_SIZE + 1 ||
                x > (chunkX + 1) * CHUNK_SIZE - 1 ||
                z < chunkZ * CHUNK_SIZE + 1 ||
                z > (chunkZ + 1) * CHUNK_SIZE - 1
            ) {
                continue;
            }

            const profile = getTerrainInfo(scene, x, z);
            if (
                !profile ||
                profile.isOcean ||
                profile.isRiver ||
                profile.hasSurfaceWater ||
                !getNaturalPoolForBiome(profile.biome?.id)
            ) {
                continue;
            }

            const distanceToPlayer = Math.hypot(
                x - player.position.x,
                z - player.position.z
            );
            if (distanceToPlayer < NATURAL_MIN_PLAYER_DISTANCE) continue;

            const groundY = findGround(blockMap, x, z, profile.height + 1.5);
            if (
                groundY == null ||
                !canNaturallyStand(blockMap, x, groundY, z, definition)
            ) {
                continue;
            }

            const heading = random2D(chunkX * 53 + index, chunkZ * 59 - index, 94103) * Math.PI * 2;
            const entry = addMob(species, { x, y: groundY, z }, {
                heading,
                snapToGround: false,
                entityId: `natural-${chunkX}-${chunkZ}-${species}-${index}`,
                spawnReason: 'natural',
                naturalChunkKey: chunkKey
            });
            if (entry) spawned++;
        }

        return spawned;
    }

    function updateNaturalSpawning(delta) {
        naturalSpawnTimer -= delta;
        if (naturalSpawnTimer > 0) return;
        naturalSpawnTimer = NATURAL_SPAWN_PASS_SECONDS;

        const loaded = scene?.userData?.loadedTerrainChunks;
        if (!(loaded instanceof Set) || loaded.size === 0) return;
        if (countNaturalMobs() >= NATURAL_CREATURE_CAP) return;

        const chunkKeys = Array.from(loaded);
        if (chunkKeys.length === 0) return;
        naturalScanCursor %= chunkKeys.length;

        let visited = 0;
        let processed = 0;
        while (visited < chunkKeys.length && processed < NATURAL_CHUNKS_PER_PASS) {
            const chunkKey = chunkKeys[naturalScanCursor];
            naturalScanCursor = (naturalScanCursor + 1) % chunkKeys.length;
            visited++;

            if (processedNaturalChunks.has(chunkKey)) continue;
            const chunk = parseChunkKey(chunkKey);
            if (!chunk) {
                processedNaturalChunks.add(chunkKey);
                continue;
            }

            const result = spawnNaturalPack(chunkKey, chunk.x, chunk.z);
            // -1 means “not ready yet” (too close/far or cap reached), so retry
            // later.  Any non-negative result is a completed deterministic
            // spawn decision for this loaded chunk.
            if (result >= 0) {
                processedNaturalChunks.add(chunkKey);
            }
            processed++;
        }
    }

    function releaseFarNaturalMobs() {
        const loaded = scene?.userData?.loadedTerrainChunks;
        if (!(loaded instanceof Set)) return;

        for (let index = entries.length - 1; index >= 0; index--) {
            const entry = entries[index];
            if (entry.spawnReason !== 'natural') continue;

            const distance = entry.model.position.distanceTo(player.position);
            if (distance < NATURAL_RELEASE_DISTANCE) continue;

            const mobChunkX = Math.floor(entry.model.position.x / CHUNK_SIZE);
            const mobChunkZ = Math.floor(entry.model.position.z / CHUNK_SIZE);
            if (loaded.has(`${mobChunkX},${mobChunkZ}`)) continue;

            removeMobAt(index);
        }
    }

    function update(delta) {
        if (!enabled) return;
        const safeDelta = Math.min(0.05, Math.max(0, Number(delta) || 0));
        elapsed += safeDelta;

        updateNaturalSpawning(safeDelta);
        releaseFarNaturalMobs();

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
                    canOccupy(blockMap, nx, groundY, nz, definition.collisionBox) &&
                    isDryMobSpace(blockMap, nx, groundY, nz)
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
            const lookPitch = THREE.MathUtils.clamp(
                -Math.atan2(vertical, Math.max(1.2, Math.hypot(toPlayer.x, toPlayer.z))),
                -0.45,
                0.45
            );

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
        processedNaturalChunks.clear();
        naturalPopulationByChunk.clear();
        if (scene?.userData?.mobEntities === entries) delete scene.userData.mobEntities;
        if (scene?.userData?.mobSystem === api) delete scene.userData.mobSystem;
    }

    const api = {
        update,
        dispose,
        entries,
        spawn,
        spawnFromEgg,
        supportsSpecies(species) {
            return Boolean(MOB_DEFINITIONS[String(species || '').toLowerCase()]);
        }
    };

    if (scene?.userData) scene.userData.mobSystem = api;
    return api;
}
