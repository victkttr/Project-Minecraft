import {
    addRuntimeBlock,
    getBlockKey,
    rebuildAffectedBlockChunksForPositions,
    removeRuntimeBlock
} from '../world/world_generator.js';
import { isBlockSolid } from '../blocks/block_properties.js';
import { WORLD_MIN_Y } from '../world/biomes.js';
import {
    getFluidDefinitionForBlockType,
    isFluidBlockType
} from './fluid_definition.js';
import {
    applyFluidStateToBlock,
    createFluidState,
    ensureFluidStateOnBlock,
    fluidStatesEqual,
    getFluidStateFromBlock
} from './fluid_state.js';

const HORIZONTAL = Object.freeze([
    [1, 0, 0],
    [-1, 0, 0],
    [0, 0, 1],
    [0, 0, -1]
]);

const NEIGHBORS = Object.freeze([
    ...HORIZONTAL,
    [0, 1, 0],
    [0, -1, 0]
]);

function parseKey(value) {
    const [x, y, z] = String(value).split(',').map(Number);
    return { x, y, z };
}

function blockAt(blockMap, x, y, z) {
    return blockMap.get(getBlockKey(x, y, z)) || null;
}

function isReplaceable(block) {
    return !block || isFluidBlockType(block.userData?.blockType);
}

export function createFluidSimulator({
    scene,
    blocks,
    maxUpdatesPerFrame = 96,
    maxAdoptionsPerFrame = 160,
    onMutation = null
} = {}) {
    const blockMap = scene?.userData?.blockMap;
    if (!scene || !blocks || !blockMap) {
        throw new Error('FluidSimulator requires scene, blocks and scene.userData.blockMap.');
    }

    const queue = [];
    const scheduled = new Map();
    const changedPositions = [];
    let time = 0;
    let adoptionCursor = 0;
    let sequence = 0;

    function schedule(x, y, z, delay = 0) {
        const key = getBlockKey(x, y, z);
        const due = time + Math.max(0, Number(delay) || 0);
        const previous = scheduled.get(key);
        if (previous && previous.due <= due) return;

        const token = ++sequence;
        scheduled.set(key, { due, token });
        queue.push({ key, due, token });
    }

    function scheduleAround(x, y, z, delay = 0) {
        schedule(x, y, z, delay);
        for (const [dx, dy, dz] of NEIGHBORS) {
            schedule(x + dx, y + dy, z + dz, delay);
        }
    }

    function markChanged(x, y, z, mutation = null) {
        changedPositions.push({ x, y, z });
        if (mutation) onMutation?.(mutation);
        scene.userData.requestLocalLightRefresh?.();
        scene.userData.requestShadowUpdate?.();
    }

    function setFluidAt(x, y, z, definition, state, { persistent = false } = {}) {
        if (y < WORLD_MIN_Y) return false;
        const key = getBlockKey(x, y, z);
        let block = blockMap.get(key) || null;
        const normalized = createFluidState(definition, state);
        if (!normalized) return false;

        if (block && isFluidBlockType(block.userData?.blockType)) {
            const currentDefinition = getFluidDefinitionForBlockType(block.userData.blockType);
            if (currentDefinition?.id !== definition.id) return false;

            const current = getFluidStateFromBlock(block);
            if (fluidStatesEqual(current, normalized)) return false;
            applyFluidStateToBlock(block, normalized);
        }
        else {
            if (block || !isReplaceable(block)) return false;
            block = addRuntimeBlock(
                scene,
                blocks,
                normalized.source ? definition.stillBlock : definition.flowingBlock,
                x,
                y,
                z,
                { rememberEdit: persistent }
            );
            if (!block) return false;
            applyFluidStateToBlock(block, normalized);
        }

        block.userData.fluidDynamic = true;
        block.userData.fluidNeedsInitialTick = false;
        markChanged(x, y, z, {
            type: 'fluid',
            x, y, z,
            blockType: block.userData.blockType,
            fluidState: { ...normalized }
        });
        scheduleAround(x, y, z, definition.tickRate);
        return true;
    }

    function removeFluidAt(x, y, z, { persistent = false } = {}) {
        const block = blockAt(blockMap, x, y, z);
        if (!block || !isFluidBlockType(block.userData?.blockType)) return false;

        if (!removeRuntimeBlock(scene, blocks, block, { rememberEdit: persistent })) {
            return false;
        }
        markChanged(x, y, z, { type: 'fluid-remove', x, y, z });
        scheduleAround(x, y, z, 0);
        return true;
    }

    function replaceFluidWithSolid(x, y, z, blockType) {
        const target = blockAt(blockMap, x, y, z);
        if (target && isFluidBlockType(target.userData?.blockType)) {
            removeRuntimeBlock(scene, blocks, target, { rememberEdit: false });
        }
        else if (target) {
            return false;
        }

        const block = addRuntimeBlock(
            scene,
            blocks,
            blockType,
            x,
            y,
            z,
            { rememberEdit: true }
        );
        if (!block) return false;

        markChanged(x, y, z, { type: 'fluid-reaction', x, y, z, blockType });
        scheduleAround(x, y, z, 0);
        return true;
    }

    function reactWithOppositeFluid(definition, movingState, x, y, z, direction) {
        const target = blockAt(blockMap, x, y, z);
        if (!target) return false;

        const targetDefinition = getFluidDefinitionForBlockType(target.userData?.blockType);
        if (!targetDefinition || targetDefinition.id === definition.id) return false;

        const targetState = getFluidStateFromBlock(target);
        let result = 'cobblestone';

        if (definition.id === 'water' && targetDefinition.id === 'lava') {
            result = targetState?.source ? 'obsidian' : 'cobblestone';
        }
        else if (definition.id === 'lava' && targetDefinition.id === 'water') {
            // Horizontal water contact is handled on the existing lava cell
            // (source -> obsidian, flow -> cobblestone), making the reaction
            // independent of which queued cell ticks first. Downward lava into
            // water is the vanilla stone-generator case.
            if (direction !== 'down') return false;
            result = 'stone';
        }
        else {
            return false;
        }

        return replaceFluidWithSolid(x, y, z, result);
    }

    function canFlowInto(definition, x, y, z) {
        const target = blockAt(blockMap, x, y, z);
        if (!target) return true;
        const targetDefinition = getFluidDefinitionForBlockType(target.userData?.blockType);
        return Boolean(targetDefinition && targetDefinition.id === definition.id);
    }

    function findDesiredState(x, y, z, definition, currentState) {
        if (currentState?.source) return currentState;

        const above = blockAt(blockMap, x, y + 1, z);
        const aboveDefinition = getFluidDefinitionForBlockType(above?.userData?.blockType);
        if (aboveDefinition?.id === definition.id) {
            const aboveState = getFluidStateFromBlock(above);
            return createFluidState(definition, {
                source: false,
                level: Math.max(1, aboveState?.level || 1),
                falling: true
            });
        }

        let best = Infinity;
        for (const [dx, , dz] of HORIZONTAL) {
            const neighbor = blockAt(blockMap, x + dx, y, z + dz);
            const neighborDefinition = getFluidDefinitionForBlockType(neighbor?.userData?.blockType);
            if (neighborDefinition?.id !== definition.id) continue;
            const neighborState = getFluidStateFromBlock(neighbor);
            if (!neighborState) continue;
            const level = neighborState.source ? 0 : neighborState.level;
            best = Math.min(best, level);
        }

        if (!Number.isFinite(best)) return null;
        const nextLevel = best + definition.horizontalLevelCost;
        if (nextLevel > definition.maxLevel) return null;

        return createFluidState(definition, {
            source: false,
            level: nextLevel,
            falling: false
        });
    }

    function preferredHorizontalDirections(x, y, z, definition) {
        const downhill = [];
        const normal = [];

        for (const [dx, , dz] of HORIZONTAL) {
            const nx = x + dx;
            const nz = z + dz;
            const target = blockAt(blockMap, nx, y, nz);
            const targetDefinition = getFluidDefinitionForBlockType(target?.userData?.blockType);

            if (target && !targetDefinition) continue;
            if (targetDefinition && targetDefinition.id !== definition.id) {
                normal.push([dx, 0, dz]);
                continue;
            }

            const below = blockAt(blockMap, nx, y - 1, nz);
            if (!below || !isBlockSolid(below.userData?.blockType)) {
                downhill.push([dx, 0, dz]);
            }
            else {
                normal.push([dx, 0, dz]);
            }
        }

        return downhill.length ? downhill : normal;
    }

    function propagateFrom(x, y, z, definition, state) {
        const belowY = y - 1;
        const below = blockAt(blockMap, x, belowY, z);
        const belowDefinition = getFluidDefinitionForBlockType(below?.userData?.blockType);

        if (belowDefinition && belowDefinition.id !== definition.id) {
            if (reactWithOppositeFluid(definition, state, x, belowY, z, 'down')) return;
        }
        else if (!below || belowDefinition?.id === definition.id) {
            const desiredBelow = createFluidState(definition, {
                source: false,
                level: Math.max(1, state.level || 1),
                falling: true
            });
            const existingBelow = below ? getFluidStateFromBlock(below) : null;
            const shouldReplace = !existingBelow ||
                (!existingBelow.source && (
                    !existingBelow.falling ||
                    desiredBelow.level < existingBelow.level
                ));

            if (shouldReplace && canFlowInto(definition, x, belowY, z)) {
                if (setFluidAt(x, belowY, z, definition, desiredBelow)) return;
            }
            // Falling column cells do not fan out in mid-air. A source or
            // horizontal flow may spread once the column below is already
            // established/full, which also supports multi-layer pools.
            if (!below || state.falling) return;
        }

        const nextLevel = (state.source ? 0 : state.level) + definition.horizontalLevelCost;
        if (nextLevel > definition.maxLevel) return;

        for (const [dx, , dz] of preferredHorizontalDirections(x, y, z, definition)) {
            const nx = x + dx;
            const nz = z + dz;
            const target = blockAt(blockMap, nx, y, nz);
            const targetDefinition = getFluidDefinitionForBlockType(target?.userData?.blockType);

            if (targetDefinition && targetDefinition.id !== definition.id) {
                reactWithOppositeFluid(definition, state, nx, y, nz, 'side');
                continue;
            }
            if (target && !targetDefinition) continue;

            const desired = createFluidState(definition, {
                source: false,
                level: nextLevel,
                falling: false
            });
            const existing = target ? getFluidStateFromBlock(target) : null;
            if (existing?.source) continue;
            if (existing && existing.level <= desired.level && !existing.falling) continue;
            setFluidAt(nx, y, nz, definition, desired);
        }
    }

    function updateCell(x, y, z) {
        const block = blockAt(blockMap, x, y, z);
        if (!block) return;

        const definition = getFluidDefinitionForBlockType(block.userData?.blockType);
        if (!definition) return;

        const currentState = ensureFluidStateOnBlock(block);
        if (!currentState) return;

        if (definition.id === 'lava') {
            const waterContacts = [
                ...HORIZONTAL,
                [0, 1, 0]
            ];
            const touchingWater = waterContacts.some(([dx, dy, dz]) => {
                const neighbor = blockAt(blockMap, x + dx, y + dy, z + dz);
                return getFluidDefinitionForBlockType(neighbor?.userData?.blockType)?.id === 'water';
            });

            if (touchingWater) {
                replaceFluidWithSolid(
                    x, y, z,
                    currentState.source ? 'obsidian' : 'cobblestone'
                );
                return;
            }
        }

        if (!currentState.source) {
            const desired = findDesiredState(x, y, z, definition, currentState);
            if (!desired) {
                removeFluidAt(x, y, z);
                return;
            }
            if (!fluidStatesEqual(currentState, desired)) {
                applyFluidStateToBlock(block, desired);
                markChanged(x, y, z, {
                    type: 'fluid', x, y, z,
                    blockType: block.userData.blockType,
                    fluidState: { ...desired }
                });
                // A weakening/draining flow must wake its dependants. Without
                // this, neighboring cells can keep stale levels after a source
                // disappears and form a self-supporting ghost pool.
                scheduleAround(x, y, z, definition.tickRate);
            }
        }

        const state = getFluidStateFromBlock(block);
        if (state) propagateFrom(x, y, z, definition, state);
    }

    function adoptLoadedBlocks() {
        if (!blocks.length) return;
        const limit = Math.min(maxAdoptionsPerFrame, blocks.length);

        for (let i = 0; i < limit; i++) {
            if (adoptionCursor >= blocks.length) adoptionCursor = 0;
            const block = blocks[adoptionCursor++];
            if (!block || !isFluidBlockType(block.userData?.blockType)) continue;
            ensureFluidStateOnBlock(block);

            if (block.userData.fluidNeedsInitialTick) {
                block.userData.fluidNeedsInitialTick = false;
                scheduleAround(block.position.x, block.position.y, block.position.z, 0);
            }
        }
    }

    function processQueue() {
        let processed = 0;
        let scanned = 0;
        const scanLimit = queue.length;

        while (queue.length && processed < maxUpdatesPerFrame && scanned < scanLimit) {
            const entry = queue.shift();
            scanned++;
            const current = scheduled.get(entry.key);
            if (!current || current.token !== entry.token) continue;

            if (entry.due > time) {
                queue.push(entry);
                continue;
            }

            scheduled.delete(entry.key);
            const { x, y, z } = parseKey(entry.key);
            updateCell(x, y, z);
            processed++;
        }
    }

    function flushRendering() {
        if (!changedPositions.length) return;
        const deduped = new Map();
        for (const position of changedPositions.splice(0)) {
            deduped.set(getBlockKey(position.x, position.y, position.z), position);
        }
        rebuildAffectedBlockChunksForPositions(scene, [...deduped.values()]);
    }

    function notifyBlockChanged(x, y, z, details = {}) {
        const block = blockAt(blockMap, x, y, z);
        if (block && isFluidBlockType(block.userData?.blockType)) {
            ensureFluidStateOnBlock(block);
            block.userData.fluidDynamic = true;
            block.userData.fluidNeedsInitialTick = false;
        }
        scheduleAround(x, y, z, 0);
        void details;
    }

    function update(delta) {
        time += Math.max(0, Math.min(Number(delta) || 0, 0.1));
        adoptLoadedBlocks();
        processQueue();
        flushRendering();
    }

    const api = {
        update,
        notifyBlockChanged,
        scheduleAround,
        get pendingUpdates() {
            return scheduled.size;
        },
        dispose() {
            queue.length = 0;
            scheduled.clear();
            changedPositions.length = 0;
        }
    };

    scene.userData.fluidSimulator = api;
    return api;
}
