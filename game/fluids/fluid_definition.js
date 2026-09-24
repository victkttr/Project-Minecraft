export const FLUID_IDS = Object.freeze({
    WATER: 'water',
    LAVA: 'lava'
});

const DEFINITIONS = Object.freeze({
    water: Object.freeze({
        id: 'water',
        stillBlock: 'water_still',
        flowingBlock: 'water_flow',
        maxLevel: 7,
        horizontalLevelCost: 1,
        tickRate: 0.18,
        renderTopBlock: 'water_still',
        renderSideBlock: 'water_flow',
        density: 1,
        horizontalSpeed: 2.35,
        gravityScale: 0.18,
        drag: 3.4,
        buoyancy: 2.4,
        riseAcceleration: 16,
        sinkAcceleration: 5.5,
        damage: 0,
        damageInterval: 0
    }),
    lava: Object.freeze({
        id: 'lava',
        stillBlock: 'lava_still',
        flowingBlock: 'lava_flow',
        maxLevel: 7,
        horizontalLevelCost: 2,
        tickRate: 0.72,
        renderTopBlock: 'lava_still',
        renderSideBlock: 'lava_flow',
        density: 1.25,
        horizontalSpeed: 1.25,
        gravityScale: 0.12,
        drag: 5.25,
        buoyancy: 1.2,
        riseAcceleration: 8,
        sinkAcceleration: 3,
        damage: 4,
        damageInterval: 0.5
    })
});

const BY_BLOCK = new Map();
for (const definition of Object.values(DEFINITIONS)) {
    BY_BLOCK.set(definition.stillBlock, definition);
    BY_BLOCK.set(definition.flowingBlock, definition);
}

export function getFluidDefinition(id) {
    return DEFINITIONS[String(id || '').toLowerCase()] || null;
}

export function getFluidDefinitionForBlockType(blockType) {
    return BY_BLOCK.get(String(blockType || '').toLowerCase()) || null;
}

export function isFluidBlockType(blockType) {
    return Boolean(getFluidDefinitionForBlockType(blockType));
}

export function isSameFluidType(a, b) {
    const first = getFluidDefinitionForBlockType(a);
    const second = getFluidDefinitionForBlockType(b);
    return Boolean(first && second && first.id === second.id);
}

export function getAllFluidDefinitions() {
    return Object.values(DEFINITIONS);
}
