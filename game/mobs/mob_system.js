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
import { playSound } from '../audio/sound.js';
import { applyPlayerDamage } from '../player/player.js';
import { MOB_DEFINITIONS } from './mob_definitions.js';
import {
    createMobModel,
    disposeMobModel,
    updateMobModelAnimation
} from './mob_model.js';

const NATURAL_CREATURE_CAP = 52;
const NATURAL_CHUNKS_PER_PASS = 8;
const NATURAL_SPAWN_PASS_SECONDS = 0.48;
const NATURAL_MIN_PLAYER_DISTANCE = 26;
const NATURAL_MAX_PLAYER_DISTANCE = 92;
const NATURAL_RELEASE_DISTANCE = 124;
const NATURAL_CHUNK_SPAWN_CHANCE = 0.76;
const NATURAL_MAX_PER_ORIGIN_CHUNK = 5;
const NATURAL_RETRY_EMPTY_SECONDS = 14;
const NATURAL_RETRY_POPULATED_SECONDS = 34;

const HOSTILE_CREATURE_CAP = 10;
const HOSTILE_CHUNKS_PER_PASS = 3;
const HOSTILE_SPAWN_PASS_SECONDS = 2.1;
const HOSTILE_MIN_PLAYER_DISTANCE = 22;
const HOSTILE_MAX_PLAYER_DISTANCE = 78;
const HOSTILE_RELEASE_DISTANCE = 124;
const HOSTILE_CHUNK_SPAWN_CHANCE = 0.18;
const HOSTILE_MAX_PER_ORIGIN_CHUNK = 3;
const HOSTILE_RETRY_EMPTY_SECONDS = 11;
const HOSTILE_RETRY_POPULATED_SECONDS = 28;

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
    dark_forest: COMMON_PASSIVE_POOL,
    mountains: COLD_PASSIVE_POOL,

    taiga: COLD_PASSIVE_POOL,
    old_growth_taiga: COLD_PASSIVE_POOL,
    snowy_taiga: COLD_PASSIVE_POOL,
    snowy_plains: COLD_PASSIVE_POOL,

    jungle: CHICKEN_HEAVY_POOL,
    sparse_jungle: CHICKEN_HEAVY_POOL,
    swamp: CHICKEN_HEAVY_POOL,
    mangrove_swamp: CHICKEN_HEAVY_POOL
});

const NATURAL_BIOME_DENSITY = Object.freeze({
    plains: 1.00,
    sunflower_plains: 1.08,
    meadow: 1.12,
    flower_forest: 1.08,
    forest: 0.90,
    birch_forest: 0.92,
    cherry_grove: 0.92,
    dark_forest: 0.68,
    savanna: 0.86,
    windswept_hills: 0.72,
    mountains: 0.66,
    taiga: 0.80,
    old_growth_taiga: 0.76,
    snowy_taiga: 0.68,
    snowy_plains: 0.62,
    jungle: 0.82,
    sparse_jungle: 0.88,
    swamp: 0.58,
    mangrove_swamp: 0.52
});

const HOSTILE_POOL = Object.freeze([
    Object.freeze({ species: 'zombie', weight: 1 })
]);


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

function canHostileNaturallyStand(blockMap, x, y, z, definition) {
    const ground = getGroundBlockType(blockMap, x, y, z);
    return (
        isBlockSolid(ground) &&
        !isBlockLiquid(ground) &&
        ground !== 'leaves' &&
        !String(ground || '').endsWith('_leaves') &&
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

function wrapAngle(angle) {
    let value = angle;
    while (value > Math.PI) value -= Math.PI * 2;
    while (value < -Math.PI) value += Math.PI * 2;
    return value;
}

function dampAngle(current, target, response, delta) {
    const alpha = 1 - Math.exp(-Math.max(0, response) * Math.max(0, delta));
    return current + wrapAngle(target - current) * alpha;
}

function hasLineOfSight(blockMap, from, to) {
    if (!(blockMap instanceof Map)) return false;

    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const dz = to.z - from.z;
    const distance = Math.hypot(dx, dy, dz);
    if (distance <= 0.001) return true;

    const stepLength = 0.42;
    const steps = Math.min(72, Math.max(2, Math.ceil(distance / stepLength)));

    // Skip the first/last sample so the mob's own occupied cell and the
    // player's occupied cell do not count as occluders.
    for (let index = 1; index < steps; index++) {
        const t = index / steps;
        const x = from.x + dx * t;
        const y = from.y + dy * t;
        const z = from.z + dz * t;
        const type = getBlockType(blockMap, Math.round(x), Math.round(y), Math.round(z));
        const id = String(type || '');
        const visuallyThin = (
            id.endsWith('_leaves') ||
            id.includes('glass') ||
            id.includes('pane') ||
            id === 'tall_grass' ||
            id === 'short_grass'
        );
        if (isBlockSolid(type) && !visuallyThin) return false;
    }

    return true;
}

export function createMobSystem({ scene, player, enabled = true } = {}) {
    const entries = [];
    const naturalChunkNextAttempt = new Map();
    const naturalChunkAttemptSerial = new Map();
    const naturalPopulationByChunk = new Map();
    const hostileChunkNextAttempt = new Map();
    const hostileChunkAttemptSerial = new Map();
    const hostilePopulationByChunk = new Map();
    let elapsed = 0;
    let spawnSerial = 0;
    let naturalSpawnTimer = 0;
    let hostileSpawnTimer = 0;
    let naturalScanCursor = 0;
    let hostileScanCursor = 0;

    function playMobSound(entry, soundName, {
        volume = 1,
        pitch = 1
    } = {}) {
        if (!entry?.species || !soundName) return null;
        return playSound(
            'mobs',
            `${entry.species}.${soundName}`,
            { volume, pitch }
        );
    }

    function alertNearbyHostiles(source, radius, memorySeconds) {
        const radiusSq = Math.max(0, radius) ** 2;
        for (const other of entries) {
            if (
                other === source ||
                other.dead ||
                other.spawnFamily !== 'hostile'
            ) {
                continue;
            }

            const dx = other.model.position.x - source.model.position.x;
            const dz = other.model.position.z - source.model.position.z;
            if (dx * dx + dz * dz > radiusSq) continue;

            other.aggroUntil = Math.max(
                other.aggroUntil || 0,
                elapsed + Math.max(1, memorySeconds * 0.72)
            );
            other.lastSeenX = player.position.x;
            other.lastSeenY = player.position.y;
            other.lastSeenZ = player.position.z;
        }
    }

    function getHostileSeparation(entry, radius = 1.25) {
        let x = 0;
        let z = 0;
        const radiusSq = radius * radius;

        for (const other of entries) {
            if (
                other === entry ||
                other.dead ||
                other.spawnFamily !== 'hostile'
            ) {
                continue;
            }

            const dx = entry.model.position.x - other.model.position.x;
            const dz = entry.model.position.z - other.model.position.z;
            const distSq = dx * dx + dz * dz;
            if (distSq <= 0.0001 || distSq >= radiusSq) continue;

            const distance = Math.sqrt(distSq);
            const strength = (1 - distance / radius) / Math.max(0.2, distance);
            x += dx * strength;
            z += dz * strength;
        }

        return { x, z };
    }

    function findSteeredMove(entry, desiredHeading, stepDistance, targetX, targetZ, blockMap) {
        const probeDistance = Math.max(stepDistance, 0.42);

        const evaluate = offset => {
            const heading = desiredHeading + offset;
            const probeX = entry.model.position.x - Math.sin(heading) * probeDistance;
            const probeZ = entry.model.position.z - Math.cos(heading) * probeDistance;
            const probeY = findGround(blockMap, probeX, probeZ, entry.model.position.y + 0.65);

            if (
                probeY == null ||
                Math.abs(probeY - entry.model.position.y) > 1.05 ||
                !canOccupy(blockMap, probeX, probeY, probeZ, entry.definition.collisionBox) ||
                !isDryMobSpace(blockMap, probeX, probeY, probeZ)
            ) {
                return null;
            }

            const nx = entry.model.position.x - Math.sin(heading) * stepDistance;
            const nz = entry.model.position.z - Math.cos(heading) * stepDistance;
            const groundY = findGround(blockMap, nx, nz, entry.model.position.y + 0.65);
            if (
                groundY == null ||
                Math.abs(groundY - entry.model.position.y) > 1.05 ||
                !canOccupy(blockMap, nx, groundY, nz, entry.definition.collisionBox) ||
                !isDryMobSpace(blockMap, nx, groundY, nz)
            ) {
                return null;
            }

            const targetDistance = Math.hypot(targetX - probeX, targetZ - probeZ);
            const turnCost = Math.abs(offset) * 0.34;
            const heightCost = Math.abs(probeY - entry.model.position.y) * 0.18;
            return {
                x: nx,
                y: groundY,
                z: nz,
                heading,
                score: targetDistance + turnCost + heightCost
            };
        };

        // Open terrain is the common case. Avoid probing every side path
        // unless the route directly ahead is actually obstructed.
        const direct = evaluate(0);
        if (direct) return direct;

        const sign = entry.avoidanceSign || 1;
        const offsets = [
            sign * 0.42,
            -sign * 0.42,
            sign * 0.78,
            -sign * 0.78,
            sign * 1.16,
            -sign * 1.16
        ];

        let best = null;
        for (const offset of offsets) {
            const candidate = evaluate(offset);
            if (candidate && (!best || candidate.score < best.score)) {
                best = candidate;
            }
        }

        return best;
    }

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
            // Let a depleted habitat recover after a short delay instead of
            // permanently marking the chunk as empty for the whole session.
            naturalChunkNextAttempt.set(
                chunkKey,
                Math.min(
                    naturalChunkNextAttempt.get(chunkKey) ?? Infinity,
                    elapsed + 8
                )
            );
        }
    }

    function trackHostileEntry(entry, chunkKey) {
        if (!entry || !chunkKey) return;
        entry.hostileChunkKey = chunkKey;
        hostilePopulationByChunk.set(
            chunkKey,
            (hostilePopulationByChunk.get(chunkKey) || 0) + 1
        );
    }

    function releaseHostileEntry(entry) {
        const chunkKey = entry?.hostileChunkKey;
        if (!chunkKey) return;

        const next = Math.max(0, (hostilePopulationByChunk.get(chunkKey) || 0) - 1);
        if (next > 0) {
            hostilePopulationByChunk.set(chunkKey, next);
        }
        else {
            hostilePopulationByChunk.delete(chunkKey);
            hostileChunkNextAttempt.set(
                chunkKey,
                Math.min(
                    hostileChunkNextAttempt.get(chunkKey) ?? Infinity,
                    elapsed + 7
                )
            );
        }
    }

    function addMob(species, position, {
        heading = 0,
        snapToGround = true,
        entityId = null,
        spawnReason = 'command',
        naturalChunkKey = null,
        hostileChunkKey = null,
        spawnFamily = null,
        textureVariantIndex = null
    } = {}) {
        if (!enabled) return null;

        const definition = MOB_DEFINITIONS[String(species || '').toLowerCase()];
        const blockMap = scene?.userData?.blockMap;
        if (!definition || !(blockMap instanceof Map) || blockMap.size === 0) return null;

        const variants = Array.isArray(definition.textureVariants) && definition.textureVariants.length
            ? definition.textureVariants
            : [definition.texture];
        const resolvedVariantIndex = Number.isInteger(textureVariantIndex)
            ? THREE.MathUtils.euclideanModulo(textureVariantIndex, variants.length)
            : Math.floor(random2D(Math.round(position?.x || 0) + spawnSerial, Math.round(position?.z || 0) - spawnSerial, 94301) * variants.length);
        const texture = variants[resolvedVariantIndex] || definition.texture;

        const model = createMobModel(definition.id, { texture });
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
            spawnFamily: spawnFamily || (definition.behavior?.type === 'hostile' ? 'hostile' : 'passive'),
            naturalChunkKey: null,
            hostileChunkKey: null,
            homeX: x,
            homeZ: z,
            idleLookYaw: 0,
            nextLookAt: elapsed + 1.2 + ((serial * 0.47) % 2.4),
            grazingUntil: 0,
            health: Number(definition.maxHealth) || 10,
            maxHealth: Number(definition.maxHealth) || 10,
            hurtTimer: 0,
            dead: false,
            deathTimer: 0,
            nextGrazeAt: elapsed + 7 + ((serial * 1.73) % 11),
            nextAttackAt: elapsed + 0.9 + ((serial * 0.61) % 1.2),
            attackState: 'idle',
            attackStartedAt: 0,
            attackImpactAt: 0,
            attackDamageAt: 0,
            attackStrikeEndAt: 0,
            attackEndAt: 0,
            attackDamageApplied: false,
            nextAmbientSoundAt: elapsed + 5 + ((serial * 2.13) % 8),
            aggroUntil: 0,
            nextSenseAt: elapsed + ((serial * 0.13) % 0.28),
            canSeeTarget: false,
            lastSeenX: x,
            lastSeenY: y,
            lastSeenZ: z,
            desiredHeading: model.rotation.y,
            moveSpeedCurrent: 0,
            avoidanceSign: serial % 2 === 0 ? 1 : -1,
            blockedTime: 0,
            textureVariantIndex: resolvedVariantIndex
        };

        entries.push(entry);
        if (spawnReason === 'natural' && naturalChunkKey) {
            trackNaturalEntry(entry, naturalChunkKey);
        }
        if (spawnReason === 'natural' && hostileChunkKey) {
            trackHostileEntry(entry, hostileChunkKey);
        }
        scene.userData.mobEntities = entries;
        return entry;
    }

    function removeMobAt(index) {
        const entry = entries[index];
        if (!entry) return;
        releaseNaturalEntry(entry);
        releaseHostileEntry(entry);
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


    function damageEntity(idOrEntry, amount, {
        direction = null,
        knockback = 0,
        source = 'generic'
    } = {}) {
        const entry = typeof idOrEntry === 'object'
            ? idOrEntry
            : entries.find(candidate => candidate.id === idOrEntry);
        if (!entry || entry.dead) return false;

        const damage = Math.max(0, Number(amount) || 0);
        if (damage <= 0) return false;

        entry.health = Math.max(0, (Number(entry.health) || entry.maxHealth || 1) - damage);
        entry.hurtTimer = 0.16;
        entry.model.userData.health = entry.health;
        entry.model.userData.maxHealth = entry.maxHealth;
        entry.model.userData.lastDamageSource = source;

        if (entry.health <= 0) {
            playMobSound(entry, 'death', { volume: 0.72 });
        }
        else {
            playMobSound(entry, 'hurt', { volume: 0.58 });
        }

        const force = Math.max(0, Number(knockback) || 0);
        if (direction && force > 0) {
            const dx = Number(direction.x) || 0;
            const dz = Number(direction.z) || 0;
            const length = Math.hypot(dx, dz) || 1;
            const nx = entry.model.position.x + (dx / length) * force;
            const nz = entry.model.position.z + (dz / length) * force;
            const blockMap = scene?.userData?.blockMap;
            if (blockMap instanceof Map) {
                const groundY = findGround(blockMap, nx, nz, entry.model.position.y + 0.8);
                if (
                    groundY != null &&
                    Math.abs(groundY - entry.model.position.y) <= 1.2 &&
                    canOccupy(blockMap, nx, groundY, nz, entry.definition.collisionBox)
                ) {
                    entry.model.position.set(nx, groundY, nz);
                }
            }
        }

        if (entry.health <= 0) {
            entry.dead = true;
            entry.deathTimer = 0;
            entry.walking = false;
            entry.model.userData.mobState = 'dead';
        }

        return true;
    }

    function countNaturalMobs() {
        let count = 0;
        for (const entry of entries) {
            if (entry.spawnReason === 'natural' && entry.spawnFamily === 'passive') count++;
        }
        return count;
    }

    function countHostileMobs() {
        let count = 0;
        for (const entry of entries) {
            if (entry.spawnReason === 'natural' && entry.spawnFamily === 'hostile') count++;
        }
        return count;
    }

    function spawnNaturalPack(chunkKey, chunkX, chunkZ, attemptSerial = 0) {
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

        if ((naturalPopulationByChunk.get(chunkKey) || 0) >= NATURAL_MAX_PER_ORIGIN_CHUNK) {
            return 0;
        }

        const biomeDensity = NATURAL_BIOME_DENSITY[centerProfile.biome?.id] || 0.72;
        const habitatPatch = 0.78 + random2D(
            Math.floor(chunkX / 2),
            Math.floor(chunkZ / 2),
            93991
        ) * 0.44;
        const seedX = chunkX * 131 + attemptSerial * 17;
        const seedZ = chunkZ * 137 - attemptSerial * 19;
        const spawnRoll = random2D(seedX, seedZ, 94001);
        if (spawnRoll > Math.min(0.94, NATURAL_CHUNK_SPAWN_CHANCE * biomeDensity * habitatPatch)) {
            return 0;
        }

        const species = chooseWeightedSpecies(
            pool,
            random2D(seedX, seedZ, 94017)
        );
        const definition = MOB_DEFINITIONS[species];
        if (!definition) return 0;

        const remainingCap = NATURAL_CREATURE_CAP - countNaturalMobs();
        if (remainingCap <= 0) return -1;

        const requestedPack = 2 + Math.floor(random2D(seedX, seedZ, 94031) * 3);
        const packSize = Math.min(requestedPack, remainingCap);
        const anchorX = chunkX * CHUNK_SIZE + 3 + Math.floor(random2D(seedX, seedZ, 94047) * (CHUNK_SIZE - 6));
        const anchorZ = chunkZ * CHUNK_SIZE + 3 + Math.floor(random2D(seedX, seedZ, 94061) * (CHUNK_SIZE - 6));
        let spawned = 0;

        for (let index = 0; index < packSize; index++) {
            const angle = random2D(seedX * 31 + index, seedZ * 37 - index, 94079) * Math.PI * 2;
            const radius = index === 0
                ? 0
                : 1.5 + random2D(seedX * 41 - index, seedZ * 43 + index, 94091) * 4.2;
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

            let nearbyNatural = 0;
            for (const other of entries) {
                if (other.spawnReason !== 'natural') continue;
                const dx = other.model.position.x - x;
                const dz = other.model.position.z - z;
                if (dx * dx + dz * dz < 7.5 * 7.5) nearbyNatural++;
                if (nearbyNatural >= 5) break;
            }
            if (nearbyNatural >= 5) continue;

            const heading = random2D(seedX * 53 + index, seedZ * 59 - index, 94103) * Math.PI * 2;
            const entry = addMob(species, { x, y: groundY, z }, {
                heading,
                snapToGround: false,
                entityId: `natural-${chunkX}-${chunkZ}-${attemptSerial}-${species}-${index}`,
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

        // Scale the passive population with the amount of countryside that is
        // actually loaded.  This keeps short render distances lively without
        // letting large render distances turn into hundreds of meshes.
        const populationTarget = Math.min(
            NATURAL_CREATURE_CAP,
            Math.max(18, Math.floor(loaded.size * 0.52))
        );
        if (countNaturalMobs() >= populationTarget) return;

        const chunkKeys = Array.from(loaded);
        if (chunkKeys.length === 0) return;
        naturalScanCursor %= chunkKeys.length;

        // Drop cooldown records for terrain that has been gone for a while so
        // long exploration sessions do not grow an unbounded map.
        if (naturalChunkNextAttempt.size > Math.max(160, loaded.size * 5)) {
            for (const key of naturalChunkNextAttempt.keys()) {
                if (!loaded.has(key)) {
                    naturalChunkNextAttempt.delete(key);
                    naturalChunkAttemptSerial.delete(key);
                }
                if (naturalChunkNextAttempt.size <= loaded.size * 3) break;
            }
        }

        let visited = 0;
        let processed = 0;
        while (
            visited < chunkKeys.length &&
            processed < NATURAL_CHUNKS_PER_PASS &&
            countNaturalMobs() < populationTarget
        ) {
            const chunkKey = chunkKeys[naturalScanCursor];
            naturalScanCursor = (naturalScanCursor + 1) % chunkKeys.length;
            visited++;

            const nextAttempt = naturalChunkNextAttempt.get(chunkKey) || 0;
            if (elapsed < nextAttempt) continue;

            const chunk = parseChunkKey(chunkKey);
            if (!chunk) {
                naturalChunkNextAttempt.set(chunkKey, elapsed + 60);
                continue;
            }

            const attemptSerial = (naturalChunkAttemptSerial.get(chunkKey) || 0) + 1;
            naturalChunkAttemptSerial.set(chunkKey, attemptSerial);
            const result = spawnNaturalPack(chunkKey, chunk.x, chunk.z, attemptSerial);
            const jitter = random2D(chunk.x + attemptSerial, chunk.z - attemptSerial, 94201);

            if (result < 0) {
                // Too close/far from the player or currently at cap: revisit
                // soon because the player's exploration ring is moving.
                naturalChunkNextAttempt.set(chunkKey, elapsed + 2.5 + jitter * 3.5);
            }
            else if (result > 0) {
                naturalChunkNextAttempt.set(
                    chunkKey,
                    elapsed + NATURAL_RETRY_POPULATED_SECONDS + jitter * 24
                );
            }
            else {
                // Empty spawn rolls are not permanent.  Retrying later is what
                // prevents long animal-free stretches while still leaving
                // believable quiet pockets in the landscape.
                naturalChunkNextAttempt.set(
                    chunkKey,
                    elapsed + NATURAL_RETRY_EMPTY_SECONDS + jitter * 18
                );
            }

            processed++;
        }
    }

    function spawnHostilePack(chunkKey, chunkX, chunkZ, attemptSerial = 0) {
        const blockMap = scene?.userData?.blockMap;
        if (!(blockMap instanceof Map)) return 0;

        const center = getChunkCenter(chunkX, chunkZ);
        const centerDistance = Math.hypot(
            center.x - player.position.x,
            center.z - player.position.z
        );

        if (
            centerDistance < HOSTILE_MIN_PLAYER_DISTANCE ||
            centerDistance > HOSTILE_MAX_PLAYER_DISTANCE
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

        if ((hostilePopulationByChunk.get(chunkKey) || 0) >= HOSTILE_MAX_PER_ORIGIN_CHUNK) {
            return 0;
        }

        const seedX = chunkX * 197 + attemptSerial * 29;
        const seedZ = chunkZ * 211 - attemptSerial * 31;
        const spawnRoll = random2D(seedX, seedZ, 94401);
        const biomeDensity = NATURAL_BIOME_DENSITY[centerProfile.biome?.id] || 0.8;
        if (spawnRoll > Math.min(0.42, HOSTILE_CHUNK_SPAWN_CHANCE * biomeDensity)) {
            return 0;
        }

        const species = chooseWeightedSpecies(
            HOSTILE_POOL,
            random2D(seedX, seedZ, 94417)
        );
        const definition = MOB_DEFINITIONS[species];
        if (!definition) return 0;

        const remainingCap = HOSTILE_CREATURE_CAP - countHostileMobs();
        if (remainingCap <= 0) return -1;

        const behavior = definition.behavior || {};
        const minGroup = Math.max(1, Number(behavior.groupSizeMin) || 1);
        const maxGroup = Math.max(minGroup, Number(behavior.groupSizeMax) || minGroup);
        const requestedPack = minGroup + Math.floor(random2D(seedX, seedZ, 94431) * (maxGroup - minGroup + 1));
        const packSize = Math.min(requestedPack, remainingCap);
        const anchorX = chunkX * CHUNK_SIZE + 3 + Math.floor(random2D(seedX, seedZ, 94447) * (CHUNK_SIZE - 6));
        const anchorZ = chunkZ * CHUNK_SIZE + 3 + Math.floor(random2D(seedX, seedZ, 94461) * (CHUNK_SIZE - 6));
        let spawned = 0;

        for (let index = 0; index < packSize; index++) {
            const angle = random2D(seedX * 13 + index, seedZ * 17 - index, 94479) * Math.PI * 2;
            const radius = index === 0
                ? 0
                : 1.8 + random2D(seedX * 19 - index, seedZ * 23 + index, 94491) * 4.6;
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

            const distanceToPlayer = Math.hypot(
                x - player.position.x,
                z - player.position.z
            );
            if (distanceToPlayer < HOSTILE_MIN_PLAYER_DISTANCE) continue;

            const profile = getTerrainInfo(scene, x, z);
            if (
                !profile ||
                profile.isOcean ||
                profile.isRiver ||
                profile.hasSurfaceWater
            ) {
                continue;
            }

            const groundY = findGround(blockMap, x, z, profile.height + 1.5);
            if (
                groundY == null ||
                !canHostileNaturallyStand(blockMap, x, groundY, z, definition)
            ) {
                continue;
            }

            let nearbyHostiles = 0;
            for (const other of entries) {
                if (other.spawnFamily !== 'hostile') continue;
                const dx = other.model.position.x - x;
                const dz = other.model.position.z - z;
                if (dx * dx + dz * dz < 10 * 10) nearbyHostiles++;
                if (nearbyHostiles >= 4) break;
            }
            if (nearbyHostiles >= 4) continue;

            const heading = random2D(seedX * 29 + index, seedZ * 31 - index, 94503) * Math.PI * 2;
            const entry = addMob(species, { x, y: groundY, z }, {
                heading,
                snapToGround: false,
                entityId: `hostile-${chunkX}-${chunkZ}-${attemptSerial}-${species}-${index}`,
                spawnReason: 'natural',
                hostileChunkKey: chunkKey,
                spawnFamily: 'hostile'
            });
            if (entry) spawned++;
        }

        return spawned;
    }

    function updateHostileSpawning(delta) {
        hostileSpawnTimer -= delta;
        if (hostileSpawnTimer > 0) return;
        hostileSpawnTimer = HOSTILE_SPAWN_PASS_SECONDS;

        const loaded = scene?.userData?.loadedTerrainChunks;
        if (!(loaded instanceof Set) || loaded.size === 0) return;

        const populationTarget = Math.min(
            HOSTILE_CREATURE_CAP,
            Math.max(4, Math.floor(loaded.size * 0.12))
        );
        if (countHostileMobs() >= populationTarget) return;

        const chunkKeys = Array.from(loaded);
        if (chunkKeys.length === 0) return;
        hostileScanCursor %= chunkKeys.length;

        if (hostileChunkNextAttempt.size > Math.max(96, loaded.size * 4)) {
            for (const key of hostileChunkNextAttempt.keys()) {
                if (!loaded.has(key)) {
                    hostileChunkNextAttempt.delete(key);
                    hostileChunkAttemptSerial.delete(key);
                }
                if (hostileChunkNextAttempt.size <= loaded.size * 3) break;
            }
        }

        let visited = 0;
        let processed = 0;
        while (
            visited < chunkKeys.length &&
            processed < HOSTILE_CHUNKS_PER_PASS &&
            countHostileMobs() < populationTarget
        ) {
            const chunkKey = chunkKeys[hostileScanCursor];
            hostileScanCursor = (hostileScanCursor + 1) % chunkKeys.length;
            visited++;

            const nextAttempt = hostileChunkNextAttempt.get(chunkKey) || 0;
            if (elapsed < nextAttempt) continue;

            const chunk = parseChunkKey(chunkKey);
            if (!chunk) {
                hostileChunkNextAttempt.set(chunkKey, elapsed + 45);
                continue;
            }

            const attemptSerial = (hostileChunkAttemptSerial.get(chunkKey) || 0) + 1;
            hostileChunkAttemptSerial.set(chunkKey, attemptSerial);
            const result = spawnHostilePack(chunkKey, chunk.x, chunk.z, attemptSerial);
            const jitter = random2D(chunk.x + attemptSerial, chunk.z - attemptSerial, 94521);

            if (result < 0) {
                hostileChunkNextAttempt.set(chunkKey, elapsed + 2.2 + jitter * 3);
            }
            else if (result > 0) {
                hostileChunkNextAttempt.set(
                    chunkKey,
                    elapsed + HOSTILE_RETRY_POPULATED_SECONDS + jitter * 18
                );
            }
            else {
                hostileChunkNextAttempt.set(
                    chunkKey,
                    elapsed + HOSTILE_RETRY_EMPTY_SECONDS + jitter * 12
                );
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
            if (!entry.naturalChunkKey && !entry.hostileChunkKey) continue;

            const distance = entry.model.position.distanceTo(player.position);
            const releaseDistance = entry.spawnFamily === 'hostile'
                ? HOSTILE_RELEASE_DISTANCE
                : NATURAL_RELEASE_DISTANCE;
            if (distance < releaseDistance) continue;

            const mobChunkX = Math.floor(entry.model.position.x / CHUNK_SIZE);
            const mobChunkZ = Math.floor(entry.model.position.z / CHUNK_SIZE);
            if (loaded.has(`${mobChunkX},${mobChunkZ}`)) continue;

            removeMobAt(index);
        }
    }

    function updateHostileEntry(entry, safeDelta, blockMap) {
        const { model, definition } = entry;
        const behavior = definition.behavior || {};
        const canTargetPlayer = player?.userData?.gameMode !== 'creative';
        const detectionRange = Math.max(2, Number(behavior.detectionRange) || 18);
        const hearingRange = Math.max(0, Number(behavior.hearingRange) || 0);
        const leashRange = Math.max(detectionRange, Number(behavior.leashRange) || 34);
        const memorySeconds = Math.max(1, Number(behavior.targetMemorySeconds) || 5);
        const attackRange = Math.max(1, Number(behavior.attackRange) || 1.6);
        const attackInterval = Math.max(0.5, Number(behavior.attackInterval) || 3);
        const attackWindup = Math.max(0.12, Number(behavior.attackWindup) || 0.34);
        const attackRecover = Math.max(0.18, Number(behavior.attackRecover) || 0.46);
        const groupAlertRange = Math.max(0, Number(behavior.groupAlertRange) || 0);

        let distanceToPlayer = model.position.distanceTo(player.position);

        if (
            distanceToPlayer <= 28 &&
            elapsed >= (entry.nextAmbientSoundAt || 0)
        ) {
            const proximity = THREE.MathUtils.clamp(1 - (distanceToPlayer / 30), 0.15, 1);
            playMobSound(
                entry,
                'ambient',
                {
                    volume: 0.46 * proximity,
                    pitch: 0.94 + ((entry.phase % 1) * 0.12)
                }
            );
            entry.nextAmbientSoundAt = elapsed + 9 + ((entry.phase * 4.17) % 9);
        }

        if (canTargetPlayer && elapsed >= (entry.nextSenseAt || 0)) {
            const wasAggro = (entry.aggroUntil || 0) > elapsed;
            const eyeFrom = {
                x: model.position.x,
                y: model.position.y + (definition.eyeHeight || 1.5),
                z: model.position.z
            };
            const eyeTo = {
                x: player.position.x,
                y: player.position.y + 1.45,
                z: player.position.z
            };

            entry.canSeeTarget = (
                distanceToPlayer <= detectionRange &&
                hasLineOfSight(blockMap, eyeFrom, eyeTo)
            );

            const heardTarget = hearingRange > 0 && distanceToPlayer <= hearingRange;
            if (entry.canSeeTarget || heardTarget) {
                entry.aggroUntil = elapsed + memorySeconds;
                entry.lastSeenX = player.position.x;
                entry.lastSeenY = player.position.y;
                entry.lastSeenZ = player.position.z;

                if (
                    !wasAggro &&
                    groupAlertRange > 0 &&
                    elapsed >= (entry.nextGroupAlertAt || 0)
                ) {
                    alertNearbyHostiles(entry, groupAlertRange, memorySeconds);
                    entry.nextGroupAlertAt = elapsed + 2.5;
                }
            }

            entry.nextSenseAt = elapsed + 0.18 + ((entry.phase * 0.071) % 0.12);
        }

        if (!canTargetPlayer || distanceToPlayer > leashRange) {
            entry.aggroUntil = 0;
            entry.canSeeTarget = false;
        }

        const chasingPlayer = (
            canTargetPlayer &&
            (entry.aggroUntil || 0) > elapsed &&
            distanceToPlayer <= leashRange
        );

        if (!chasingPlayer && elapsed >= (entry.nextLookAt || 0)) {
            entry.idleLookYaw = Math.sin(entry.phase * 2.17 + elapsed) * 0.34;
            entry.nextLookAt = elapsed + 1.6 + ((entry.phase * 1.91) % 2.8);
        }

        if (chasingPlayer && entry.canSeeTarget) {
            entry.lastSeenX = player.position.x;
            entry.lastSeenY = player.position.y;
            entry.lastSeenZ = player.position.z;
        }

        const targetX = chasingPlayer ? entry.lastSeenX : entry.homeX;
        const targetZ = chasingPlayer ? entry.lastSeenZ : entry.homeZ;
        let desiredX = targetX - model.position.x;
        let desiredZ = targetZ - model.position.z;

        if (chasingPlayer) {
            const separation = getHostileSeparation(entry, 1.35);
            desiredX += separation.x * 0.95;
            desiredZ += separation.z * 0.95;
        }

        const targetPlanarDistance = Math.hypot(desiredX, desiredZ);
        if (targetPlanarDistance > 0.001) {
            entry.desiredHeading = Math.atan2(-desiredX, -desiredZ);
        }

        if (!chasingPlayer && elapsed >= entry.nextTurnAt) {
            const homeDx = entry.homeX - model.position.x;
            const homeDz = entry.homeZ - model.position.z;
            const homeDistance = Math.hypot(homeDx, homeDz);

            if (homeDistance > 11) {
                entry.desiredHeading = Math.atan2(-homeDx, -homeDz);
            }
            else {
                entry.desiredHeading = wrapAngle(
                    (entry.desiredHeading || entry.heading) +
                    Math.sin(entry.phase + elapsed * 0.61) * 1.15
                );
            }
            entry.nextTurnAt = elapsed + 2.2 + ((entry.phase * 1.17) % 2.5);
        }

        const headingToPlayer = Math.atan2(
            -(player.position.x - model.position.x),
            -(player.position.z - model.position.z)
        );

        if (
            chasingPlayer &&
            entry.attackState === 'idle' &&
            distanceToPlayer <= attackRange &&
            elapsed >= (entry.nextAttackAt || 0)
        ) {
            entry.attackState = 'windup';
            entry.attackStartedAt = elapsed;
            entry.attackImpactAt = elapsed + attackWindup;
            entry.attackDamageAt = entry.attackImpactAt + 0.08;
            entry.attackStrikeEndAt = entry.attackImpactAt + 0.14;
            entry.attackEndAt = entry.attackStrikeEndAt + attackRecover;
            entry.attackDamageApplied = false;
            entry.nextAttackAt = elapsed + attackInterval;
            entry.desiredHeading = headingToPlayer;
        }

        if (entry.attackState !== 'idle') {
            entry.desiredHeading = headingToPlayer;

            if (
                entry.attackState === 'windup' &&
                elapsed >= entry.attackImpactAt
            ) {
                entry.attackState = 'strike';
            }

            if (
                entry.attackState === 'strike' &&
                !entry.attackDamageApplied &&
                elapsed >= entry.attackDamageAt
            ) {
                const impactDistance = model.position.distanceTo(player.position);
                const facingError = Math.abs(wrapAngle(headingToPlayer - model.rotation.y));
                const impactHasLine = hasLineOfSight(
                    blockMap,
                    {
                        x: model.position.x,
                        y: model.position.y + (definition.eyeHeight || 1.5),
                        z: model.position.z
                    },
                    {
                        x: player.position.x,
                        y: player.position.y + 1.25,
                        z: player.position.z
                    }
                );

                if (
                    canTargetPlayer &&
                    impactDistance <= attackRange + 0.34 &&
                    facingError <= 1.0 &&
                    impactHasLine
                ) {
                    playMobSound(entry, 'attack', { volume: 0.64 });
                    applyPlayerDamage(
                        player,
                        Math.max(1, Number(behavior.attackDamage) || 3),
                        'mob',
                        { mob: entry.species, attackerId: entry.id }
                    );
                }

                entry.attackDamageApplied = true;
            }

            if (
                entry.attackState === 'strike' &&
                elapsed >= entry.attackStrikeEndAt
            ) {
                entry.attackState = 'recover';
            }

            if (
                entry.attackState === 'recover' &&
                elapsed >= entry.attackEndAt
            ) {
                entry.attackState = 'idle';
                entry.attackDamageApplied = false;
            }
        }

        const attacking = entry.attackState !== 'idle';
        const shouldChaseMove = chasingPlayer && !attacking && distanceToPlayer > attackRange * 0.88;
        const shouldWander = (
            !chasingPlayer &&
            !attacking &&
            model.position.distanceTo(player.position) < 72 &&
            Math.sin(elapsed * 0.43 + entry.phase) > -0.18
        );
        const shouldWalk = shouldChaseMove || shouldWander;
        entry.walking = shouldWalk;

        const baseSpeed = definition.moveSpeed || 0.6;
        const desiredSpeed = shouldChaseMove
            ? baseSpeed * (distanceToPlayer > 8 ? 1.08 : 0.94)
            : (shouldWander ? baseSpeed * 0.48 : 0);
        const speedResponse = desiredSpeed > entry.moveSpeedCurrent ? 4.4 : 6.8;
        const speedAlpha = 1 - Math.exp(-speedResponse * safeDelta);
        entry.moveSpeedCurrent += (desiredSpeed - entry.moveSpeedCurrent) * speedAlpha;

        entry.heading = dampAngle(
            entry.heading,
            entry.desiredHeading || entry.heading,
            chasingPlayer ? 6.6 : 2.5,
            safeDelta
        );

        let actualSpeed = 0;
        if (entry.moveSpeedCurrent > 0.02) {
            const movementTargetX = chasingPlayer
                ? targetX
                : model.position.x - Math.sin(entry.heading) * 5;
            const movementTargetZ = chasingPlayer
                ? targetZ
                : model.position.z - Math.cos(entry.heading) * 5;
            const move = findSteeredMove(
                entry,
                entry.heading,
                entry.moveSpeedCurrent * safeDelta,
                movementTargetX,
                movementTargetZ,
                blockMap
            );

            if (move) {
                model.position.set(move.x, move.y, move.z);
                entry.heading = dampAngle(entry.heading, move.heading, 10, safeDelta);
                entry.blockedTime = Math.max(0, (entry.blockedTime || 0) - safeDelta * 2);
                actualSpeed = entry.moveSpeedCurrent;
            }
            else {
                entry.blockedTime = (entry.blockedTime || 0) + safeDelta;
                entry.moveSpeedCurrent *= Math.exp(-8 * safeDelta);

                if (entry.blockedTime > 0.42) {
                    entry.avoidanceSign *= -1;
                    entry.desiredHeading = wrapAngle(
                        entry.desiredHeading + entry.avoidanceSign * 0.92
                    );
                    entry.blockedTime = 0;
                }
            }
        }

        model.rotation.y = dampAngle(
            model.rotation.y,
            entry.heading,
            attacking ? 11.5 : 7.8,
            safeDelta
        );

        distanceToPlayer = model.position.distanceTo(player.position);
        const toPlayer = new THREE.Vector3().subVectors(player.position, model.position);
        const localTargetYaw = THREE.MathUtils.clamp(
            Math.atan2(-toPlayer.x, -toPlayer.z) - model.rotation.y,
            -0.72,
            0.72
        );
        const vertical = (player.position.y + 1.45) - (model.position.y + definition.eyeHeight);
        const lookPitch = THREE.MathUtils.clamp(
            -Math.atan2(vertical, Math.max(1.2, Math.hypot(toPlayer.x, toPlayer.z))),
            -0.45,
            0.45
        );

        let attackProgress = 0;
        if (entry.attackState === 'windup') {
            attackProgress = THREE.MathUtils.clamp(
                (elapsed - entry.attackStartedAt) / attackWindup,
                0,
                1
            );
        }
        else if (entry.attackState === 'strike') {
            attackProgress = THREE.MathUtils.clamp(
                (elapsed - entry.attackImpactAt) / Math.max(0.01, entry.attackStrikeEndAt - entry.attackImpactAt),
                0,
                1
            );
        }
        else if (entry.attackState === 'recover') {
            attackProgress = THREE.MathUtils.clamp(
                (elapsed - entry.attackStrikeEndAt) / attackRecover,
                0,
                1
            );
        }

        updateMobModelAnimation(model, {
            delta: safeDelta,
            time: elapsed + entry.phase,
            walking: entry.walking && actualSpeed > 0,
            speed: actualSpeed,
            headYaw: chasingPlayer ? localTargetYaw : entry.idleLookYaw,
            headPitch: chasingPlayer ? lookPitch : 0,
            grazing: false,
            aggressive: chasingPlayer,
            attackState: entry.attackState,
            attackProgress
        });
    }

    function update(delta) {
        if (!enabled) return;
        const safeDelta = Math.min(0.05, Math.max(0, Number(delta) || 0));
        elapsed += safeDelta;

        updateNaturalSpawning(safeDelta);
        updateHostileSpawning(safeDelta);
        releaseFarNaturalMobs();

        const blockMap = scene?.userData?.blockMap;
        if (!(blockMap instanceof Map)) return;

        for (let index = entries.length - 1; index >= 0; index--) {
            const entry = entries[index];
            if (!entry.dead) continue;
            entry.deathTimer += safeDelta;
            entry.model.rotation.z = Math.min(Math.PI * 0.48, entry.deathTimer * 5.2);
            entry.model.position.y -= safeDelta * 0.08;
            if (entry.deathTimer >= 0.34) removeMobAt(index);
        }

        for (const entry of entries) {
            if (entry.dead) continue;
            const { model, definition } = entry;
            if (entry.hurtTimer > 0) {
                entry.hurtTimer = Math.max(0, entry.hurtTimer - safeDelta);
                model.rotation.z = Math.sin(entry.hurtTimer * 92) * 0.045;
            }
            else if (Math.abs(model.rotation.z) > 0.0001) {
                model.rotation.z = 0;
            }

            if (definition.behavior?.type === 'hostile') {
                updateHostileEntry(entry, safeDelta, blockMap);
                continue;
            }

            const behavior = definition.behavior || null;
            const isHostile = behavior?.type === 'hostile';
            const canTargetPlayer = player?.userData?.gameMode !== 'creative';
            let distanceToPlayer = model.position.distanceTo(player.position);

            if (
                isHostile &&
                distanceToPlayer <= 28 &&
                elapsed >= (entry.nextAmbientSoundAt || 0)
            ) {
                const proximity = THREE.MathUtils.clamp(1 - (distanceToPlayer / 30), 0.15, 1);
                playMobSound(
                    entry,
                    'ambient',
                    {
                        volume: 0.46 * proximity,
                        pitch: 0.94 + ((entry.phase % 1) * 0.12)
                    }
                );
                entry.nextAmbientSoundAt = elapsed + 9 + ((entry.phase * 4.17) % 9);
            }

            if (isHostile && canTargetPlayer && distanceToPlayer <= (behavior.detectionRange || 18)) {
                entry.aggroUntil = Math.max(entry.aggroUntil || 0, elapsed + 4.5);
            }

            if (elapsed >= entry.nextTurnAt) {
                if (isHostile && canTargetPlayer && entry.aggroUntil > elapsed && distanceToPlayer <= (behavior.leashRange || 34)) {
                    const targetDx = player.position.x - model.position.x;
                    const targetDz = player.position.z - model.position.z;
                    const chaseHeading = Math.atan2(-targetDx, -targetDz);
                    entry.heading = THREE.MathUtils.lerp(entry.heading, chaseHeading, 0.72);
                    entry.nextTurnAt = elapsed + 0.22;
                }
                else {
                    const homeDx = entry.homeX - model.position.x;
                    const homeDz = entry.homeZ - model.position.z;
                    const homeDistance = Math.hypot(homeDx, homeDz);

                    if (homeDistance > 13) {
                        const homeHeading = Math.atan2(-homeDx, -homeDz);
                        entry.heading = THREE.MathUtils.lerp(entry.heading, homeHeading, 0.72);
                    }
                    else {
                        entry.heading += Math.sin(entry.phase + elapsed * 0.53) * 1.15;
                    }
                    entry.nextTurnAt = elapsed + 2.8 + (entry.phase % 2.2);
                }
            }

            if (elapsed >= entry.nextLookAt) {
                entry.idleLookYaw = (Math.sin(entry.phase * 2.17 + elapsed) * 0.34);
                entry.nextLookAt = elapsed + 1.6 + ((entry.phase * 1.91) % 2.8);
            }

            if (
                entry.species === 'sheep' &&
                elapsed >= entry.nextGrazeAt &&
                distanceToPlayer > 4.5
            ) {
                entry.grazingUntil = elapsed + 2.1 + ((entry.phase * 0.73) % 1.2);
                entry.nextGrazeAt = elapsed + 12 + ((entry.phase * 2.31) % 13);
            }

            const grazing = !isHostile && entry.species === 'sheep' && elapsed < entry.grazingUntil;
            const chasingPlayer = isHostile && canTargetPlayer && entry.aggroUntil > elapsed && distanceToPlayer <= (behavior.leashRange || 34);
            const attackRange = Math.max(1, Number(behavior?.attackRange) || 1.6);
            const shouldWalk = chasingPlayer
                ? distanceToPlayer > attackRange * 0.92
                : (!grazing && distanceToPlayer < 72 && Math.sin(elapsed * 0.51 + entry.phase) > -0.48);
            entry.walking = shouldWalk;

            let actualSpeed = 0;
            if (shouldWalk) {
                const speed = (definition.moveSpeed || 0.7) * (chasingPlayer ? 1.02 : 1);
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
            else if (chasingPlayer) {
                model.rotation.y = entry.heading;
            }

            distanceToPlayer = model.position.distanceTo(player.position);

            if (
                isHostile &&
                canTargetPlayer &&
                distanceToPlayer <= attackRange + 0.08 &&
                elapsed >= (entry.nextAttackAt || 0)
            ) {
                playMobSound(entry, 'attack', { volume: 0.64 });
                applyPlayerDamage(
                    player,
                    Math.max(1, Number(behavior.attackDamage) || 3),
                    'mob',
                    { mob: entry.species, attackerId: entry.id }
                );
                entry.nextAttackAt = elapsed + Math.max(0.4, Number(behavior.attackInterval) || 3);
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
                headYaw: (chasingPlayer || distanceToPlayer < 10) ? localTargetYaw : entry.idleLookYaw,
                headPitch: (chasingPlayer || distanceToPlayer < 10) ? lookPitch : 0,
                grazing
            });
        }
    }

    function dispose() {
        for (const entry of entries) disposeMobModel(entry.model);
        entries.length = 0;
        naturalChunkNextAttempt.clear();
        naturalChunkAttemptSerial.clear();
        naturalPopulationByChunk.clear();
        hostileChunkNextAttempt.clear();
        hostileChunkAttemptSerial.clear();
        hostilePopulationByChunk.clear();
        if (scene?.userData?.mobEntities === entries) delete scene.userData.mobEntities;
        if (scene?.userData?.mobSystem === api) delete scene.userData.mobSystem;
    }

    const api = {
        update,
        dispose,
        entries,
        spawn,
        spawnFromEgg,
        damageEntity,
        getEntity(id) {
            return entries.find(entry => entry.id === id) || null;
        },
        supportsSpecies(species) {
            return Boolean(MOB_DEFINITIONS[String(species || '').toLowerCase()]);
        }
    };

    if (scene?.userData) scene.userData.mobSystem = api;
    return api;
}
