import {
    getFluidDefinition,
    getFluidDefinitionForBlockType
} from './fluid_definition.js';

function clampLevel(level, maxLevel = 7) {
    const numeric = Number(level);
    if (!Number.isFinite(numeric)) return 0;
    return Math.max(0, Math.min(maxLevel, Math.floor(numeric)));
}

export function createFluidState(fluid, options = {}) {
    const definition = typeof fluid === 'string'
        ? getFluidDefinition(fluid)
        : fluid;

    if (!definition) return null;

    const source = options.source === true;
    return {
        fluid: definition.id,
        source,
        level: source ? 0 : Math.max(1, clampLevel(options.level ?? 1, definition.maxLevel)),
        falling: source ? false : Boolean(options.falling)
    };
}

export function getFluidStateFromBlock(block) {
    if (!block?.userData) return null;

    const definition = getFluidDefinitionForBlockType(block.userData.blockType);
    if (!definition) return null;

    const stored = block.userData.fluidState;
    if (stored && stored.fluid === definition.id) {
        return createFluidState(definition, stored);
    }

    // Backwards compatibility with the partial V2 water metadata and old saves.
    if (definition.id === 'water') {
        const source = block.userData.waterSource !== false &&
            String(block.userData.blockType).toLowerCase() === definition.stillBlock;
        return createFluidState(definition, {
            source,
            level: block.userData.waterLevel ?? (source ? 0 : 1),
            falling: block.userData.waterFalling
        });
    }

    return createFluidState(definition, {
        source: String(block.userData.blockType).toLowerCase() === definition.stillBlock,
        level: 1,
        falling: false
    });
}

export function applyFluidStateToBlock(block, state) {
    if (!block?.userData || !state) return false;

    const definition = getFluidDefinition(state.fluid);
    if (!definition) return false;

    const normalized = createFluidState(definition, state);
    block.userData.fluidState = normalized;
    block.userData.blockType = normalized.source
        ? definition.stillBlock
        : definition.flowingBlock;

    // Keep the old renderer metadata readable by old code paths/patches.
    if (definition.id === 'water') {
        block.userData.waterSource = normalized.source;
        block.userData.waterLevel = normalized.level;
        block.userData.waterFalling = normalized.falling;
    }

    return true;
}

export function ensureFluidStateOnBlock(block) {
    const state = getFluidStateFromBlock(block);
    if (state) applyFluidStateToBlock(block, state);
    return state;
}

export function fluidStatesEqual(a, b) {
    if (!a || !b) return a === b;
    return a.fluid === b.fluid &&
        a.source === b.source &&
        a.level === b.level &&
        a.falling === b.falling;
}

export function getFluidSurfaceHeight(stateOrBlock) {
    const state = stateOrBlock?.userData
        ? getFluidStateFromBlock(stateOrBlock)
        : stateOrBlock;

    if (!state) return 0;
    if (state.falling) return 1;
    if (state.source) return 8 / 9;

    const definition = getFluidDefinition(state.fluid);
    const maxLevel = definition?.maxLevel ?? 7;
    const level = Math.max(1, Math.min(maxLevel, state.level));
    return Math.max(1 / 9, (8 - level) / 9);
}
