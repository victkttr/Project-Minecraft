const WORLD_INDEX_KEY = 'projectMinecraft.worldSaves.v1';
const ACTIVE_WORLD_KEY = 'projectMinecraft.activeWorldId';
const WORLD_KEY_PREFIX = 'projectMinecraft.world.v1.';
const WORLD_RUNTIME_KEY_PREFIX = 'projectMinecraft.worldRuntime.v1.';
const AUXILIARY_WORLD_KEY_PREFIXES = [
    'projectMinecraft.inventory.',
    'projectMinecraft.containers.',
    'projectMinecraft.equipment.',
    'projectMinecraft.progression.v1.'
];
const WORLD_CONFIG_STORAGE_KEY = 'projectMinecraft.worldConfig';
const WORLD_SEED_STORAGE_KEY = 'projectMinecraft.worldSeed';
const WORLD_NAME_STORAGE_KEY = 'projectMinecraft.worldName';
const GAME_MODE_STORAGE_KEY = 'projectMinecraft.gameMode';
const LEGACY_MIGRATION_KEY = 'projectMinecraft.worldSavesMigrated.v1';

function safeParse(value, fallback) {
    try {
        return value ? JSON.parse(value) : fallback;
    }
    catch {
        return fallback;
    }
}

function createId(prefix = 'world') {
    const random = new Uint32Array(2);

    if (globalThis.crypto?.getRandomValues) {
        globalThis.crypto.getRandomValues(random);
    }
    else {
        random[0] = Math.floor(Math.random() * 0xffffffff);
        random[1] = Math.floor(Math.random() * 0xffffffff);
    }

    return `${prefix}-${Date.now().toString(36)}-${Array.from(random)
        .map(value => value.toString(36))
        .join('')}`;
}

function normalizeWorld(world) {
    if (!world || typeof world !== 'object') return null;

    const now = Date.now();

    return {
        id: String(world.id || createId()),
        version: 1,
        worldName: String(world.worldName || 'Novo Mundo').slice(0, 40),
        seed: String(world.seed || 'default'),
        gameMode: world.gameMode === 'creative' ? 'creative' : 'survival',
        worldType: world.worldType === 'superflat' ? 'superflat' : 'normal',
        cheatsEnabled: Boolean(world.cheatsEnabled),
        createdAt: Number(world.createdAt) || now,
        updatedAt: Number(world.updatedAt) || now,
        lastPlayedAt: Number(world.lastPlayedAt) || 0,
        playerState: world.playerState && typeof world.playerState === 'object'
            ? world.playerState
            : null,
        worldEdits: world.worldEdits && typeof world.worldEdits === 'object'
            ? world.worldEdits
            : {},
        environment: world.environment && typeof world.environment === 'object'
            ? world.environment
            : {},
        multiplayer: {
            pvp: world.multiplayer?.pvp !== false
        }
    };
}

function worldStorageKey(id) {
    return `${WORLD_KEY_PREFIX}${id}`;
}

function worldRuntimeStorageKey(id) {
    return `${WORLD_RUNTIME_KEY_PREFIX}${id}`;
}

function readIndex() {
    const index = safeParse(localStorage.getItem(WORLD_INDEX_KEY), []);
    return Array.isArray(index) ? index : [];
}

function writeIndex(index) {
    localStorage.setItem(WORLD_INDEX_KEY, JSON.stringify(index));
}

function toMetadata(world) {
    return {
        id: world.id,
        worldName: world.worldName,
        seed: world.seed,
        gameMode: world.gameMode,
        worldType: world.worldType,
        cheatsEnabled: Boolean(world.cheatsEnabled),
        createdAt: world.createdAt,
        updatedAt: world.updatedAt,
        lastPlayedAt: world.lastPlayedAt
    };
}

function upsertMetadata(world) {
    const index = readIndex().filter(entry => entry?.id !== world.id);
    index.push(toMetadata(world));
    index.sort((a, b) => (b.lastPlayedAt || b.updatedAt || 0) - (a.lastPlayedAt || a.updatedAt || 0));
    writeIndex(index);
}

function syncLegacyConfig(world) {
    if (!world) return;

    const config = {
        worldId: world.id,
        worldName: world.worldName,
        seed: world.seed,
        gameMode: world.gameMode,
        worldType: world.worldType,
        cheatsEnabled: Boolean(world.cheatsEnabled),
        createdAt: world.createdAt
    };

    localStorage.setItem(WORLD_CONFIG_STORAGE_KEY, JSON.stringify(config));
    localStorage.setItem(WORLD_SEED_STORAGE_KEY, world.seed);
    localStorage.setItem(WORLD_NAME_STORAGE_KEY, world.worldName);
    localStorage.setItem(GAME_MODE_STORAGE_KEY, world.gameMode);
}

export function listWorldSaves() {
    return readIndex()
        .map(entry => getWorldSave(entry.id) || entry)
        .filter(Boolean)
        .sort((a, b) => (b.lastPlayedAt || b.updatedAt || 0) - (a.lastPlayedAt || a.updatedAt || 0));
}

export function getWorldSave(id) {
    if (!id) return null;

    const stored = normalizeWorld(
        safeParse(localStorage.getItem(worldStorageKey(id)), null)
    );
    if (!stored) return null;

    const runtime = safeParse(
        localStorage.getItem(worldRuntimeStorageKey(id)),
        null
    );

    if (!runtime || typeof runtime !== 'object') {
        return stored;
    }

    // Runtime saves intentionally contain only lightweight state. World edits
    // remain in the canonical save until the world is actually modified.
    return normalizeWorld({
        ...stored,
        lastPlayedAt: Number(runtime.lastPlayedAt) || stored.lastPlayedAt,
        playerState: runtime.playerState || stored.playerState,
        environment: runtime.environment && typeof runtime.environment === 'object'
            ? { ...stored.environment, ...runtime.environment }
            : stored.environment
    });
}

export function getActiveWorldId() {
    const params = new URLSearchParams(globalThis.location?.search || '');
    return params.get('world') || localStorage.getItem(ACTIVE_WORLD_KEY) || null;
}

export function getActiveWorld() {
    return getWorldSave(getActiveWorldId());
}

export function setActiveWorld(id) {
    const world = getWorldSave(id);
    if (!world) return null;

    localStorage.setItem(ACTIVE_WORLD_KEY, world.id);
    syncLegacyConfig(world);
    return world;
}

export function createWorldSave(configuration = {}) {
    const now = Date.now();
    const world = normalizeWorld({
        id: createId(),
        worldName: configuration.worldName,
        seed: configuration.seed,
        gameMode: configuration.gameMode,
        worldType: configuration.worldType,
        cheatsEnabled: configuration.cheatsEnabled,
        createdAt: now,
        updatedAt: now,
        lastPlayedAt: now,
        worldEdits: {},
        environment: {},
        multiplayer: { pvp: true }
    });

    localStorage.setItem(worldStorageKey(world.id), JSON.stringify(world));
    upsertMetadata(world);
    setActiveWorld(world.id);
    return world;
}

export function updateWorldSave(id, patch = {}) {
    const current = getWorldSave(id);
    if (!current) return null;

    const next = normalizeWorld({
        ...current,
        ...patch,
        id: current.id,
        updatedAt: Date.now(),
        multiplayer: {
            ...current.multiplayer,
            ...(patch.multiplayer || {})
        }
    });

    localStorage.setItem(worldStorageKey(id), JSON.stringify(next));
    localStorage.removeItem(worldRuntimeStorageKey(id));
    upsertMetadata(next);

    if (getActiveWorldId() === id) {
        syncLegacyConfig(next);
    }

    return next;
}

export function touchWorld(id) {
    return updateWorldSave(id, { lastPlayedAt: Date.now() });
}

export function deleteWorldSave(id) {
    if (!id) return false;

    localStorage.removeItem(worldStorageKey(id));
    localStorage.removeItem(worldRuntimeStorageKey(id));

    for (const prefix of AUXILIARY_WORLD_KEY_PREFIXES) {
        localStorage.removeItem(`${prefix}${id}`);
    }

    writeIndex(readIndex().filter(entry => entry?.id !== id));

    if (localStorage.getItem(ACTIVE_WORLD_KEY) === id) {
        localStorage.removeItem(ACTIVE_WORLD_KEY);
        localStorage.removeItem(WORLD_CONFIG_STORAGE_KEY);
        localStorage.removeItem(WORLD_SEED_STORAGE_KEY);
        localStorage.removeItem(WORLD_NAME_STORAGE_KEY);
        localStorage.removeItem(GAME_MODE_STORAGE_KEY);
    }

    return true;
}

export function serializeWorldEdits(scene) {
    const source = scene?.userData?.worldEditsByChunk;
    const output = {};

    if (!(source instanceof Map)) return output;

    for (const [chunkKey, edits] of source.entries()) {
        if (!(edits instanceof Map) || edits.size === 0) continue;
        output[chunkKey] = Array.from(edits.entries());
    }

    return output;
}

export function deserializeWorldEdits(serialized) {
    const output = new Map();

    if (!serialized || typeof serialized !== 'object') return output;

    for (const [chunkKey, entries] of Object.entries(serialized)) {
        if (!Array.isArray(entries)) continue;
        output.set(chunkKey, new Map(entries));
    }

    return output;
}

export function capturePlayerState(player) {
    if (!player) return null;

    return {
        position: {
            x: Number(player.position.x) || 0,
            y: Number(player.position.y) || 0,
            z: Number(player.position.z) || 0
        },
        rotation: {
            x: Number(player.rotation.x) || 0,
            y: Number(player.rotation.y) || 0,
            z: Number(player.rotation.z) || 0
        },
        vitals: {
            health: Number(player.userData.health),
            hunger: Number(player.userData.hunger),
            saturation: Number(player.userData.saturation)
        }
    };
}

export function restorePlayerState(player, state) {
    if (!player || !state?.position) return false;

    const { x, y, z } = state.position;
    if (![x, y, z].every(Number.isFinite)) return false;

    player.position.set(x, y, z);

    if (state.rotation) {
        // O corpo do jogador permanece sempre em pe. Pitch e roll pertencem
        // a camera/cabeca, nunca ao Object3D raiz do player. Restaurar x/z de
        // saves antigos podia inclinar toda a hierarquia, inclusive a camera.
        player.rotation.set(
            0,
            Number(state.rotation.y) || 0,
            0
        );
    }

    const vitals = state.vitals;
    if (vitals && typeof vitals === 'object') {
        const maxHealth = Math.max(1, Number(player.userData.maxHealth) || 20);
        const maxHunger = Math.max(1, Number(player.userData.maxHunger) || 20);
        if (typeof vitals.health === 'number' && Number.isFinite(vitals.health)) {
            player.userData.health = Math.min(maxHealth, Math.max(0, vitals.health));
        }
        if (typeof vitals.hunger === 'number' && Number.isFinite(vitals.hunger)) {
            player.userData.hunger = Math.min(maxHunger, Math.max(0, vitals.hunger));
        }
        if (typeof vitals.saturation === 'number' && Number.isFinite(vitals.saturation)) {
            player.userData.saturation = Math.min(
                player.userData.hunger,
                Math.max(0, vitals.saturation)
            );
        }
    }

    return true;
}

export function saveRuntimeWorld({
    worldId,
    scene,
    player,
    environment = {},
    includeWorldEdits = true
} = {}) {
    const id = worldId || getActiveWorldId();
    if (!id) return null;

    const runtimeState = {
        lastPlayedAt: Date.now(),
        playerState: capturePlayerState(player),
        environment
    };

    if (includeWorldEdits) {
        return updateWorldSave(id, {
            ...runtimeState,
            worldEdits: serializeWorldEdits(scene)
        });
    }

    const lightweight = {
        ...runtimeState,
        environment: { ...environment }
    };

    localStorage.setItem(
        worldRuntimeStorageKey(id),
        JSON.stringify(lightweight)
    );

    // Keep the world list fresh without reading/parsing the potentially large
    // canonical world payload on every autosave tick.
    const index = readIndex();
    const metadata = index.find(entry => entry?.id === id);
    if (metadata) {
        metadata.lastPlayedAt = lightweight.lastPlayedAt;
        index.sort((a, b) =>
            (b.lastPlayedAt || b.updatedAt || 0) -
            (a.lastPlayedAt || a.updatedAt || 0)
        );
        writeIndex(index);
    }

    return lightweight;
}

export function importLegacyWorldIfNeeded() {
    if (localStorage.getItem(LEGACY_MIGRATION_KEY) === '1') return null;
    if (readIndex().length > 0) {
        localStorage.setItem(LEGACY_MIGRATION_KEY, '1');
        return null;
    }

    const legacy = safeParse(localStorage.getItem(WORLD_CONFIG_STORAGE_KEY), null);
    localStorage.setItem(LEGACY_MIGRATION_KEY, '1');

    if (!legacy?.seed) return null;

    return createWorldSave({
        worldName: legacy.worldName || localStorage.getItem(WORLD_NAME_STORAGE_KEY) || 'Mundo legado',
        seed: legacy.seed,
        gameMode: legacy.gameMode || localStorage.getItem(GAME_MODE_STORAGE_KEY),
        worldType: legacy.worldType,
        cheatsEnabled: legacy.cheatsEnabled
    });
}
