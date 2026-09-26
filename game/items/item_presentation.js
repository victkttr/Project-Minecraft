export const ITEM_PRESENTATION = Object.freeze({
    HANDHELD: 'HANDHELD',
    GENERATED: 'GENERATED',
    BLOCK: 'BLOCK',
    SPECIAL: 'SPECIAL'
});

const DEG = Math.PI / 180;
const MODEL_UNIT = 1 / 16;

function p(position, rotation, scale) {
    return Object.freeze({
        position: Object.freeze([...position]),
        rotation: Object.freeze(rotation.map(value => value * DEG)),
        scale: Object.freeze(Array.isArray(scale) ? scale : [scale, scale, scale])
    });
}

// Minecraft item-model display translations are expressed in model pixels.
// Convert them to this project's 1x1 generated-item model while preserving the
// official rotation and scale values verbatim.
function vanilla(translation, rotation, scale) {
    return p(
        translation.map(value => value * MODEL_UNIT),
        rotation,
        scale
    );
}

// Vanilla 1.21.11 / modern Java item model display transforms.
// HANDHELD inherits GENERATED but overrides the third-person transform.
const DISPLAY = Object.freeze({
    HANDHELD: Object.freeze({
        thirdPersonRightHand: vanilla([0, 4.0, 0.5], [0, -90, 55], 0.85),
        thirdPersonLeftHand: vanilla([0, 4.0, 0.5], [0, 90, -55], 0.85),
        firstPersonRightHand: vanilla([1.13, 3.2, 1.13], [0, -90, 25], 0.68),
        firstPersonLeftHand: vanilla([1.13, 3.2, 1.13], [0, 90, -25], 0.68),
        gui: p([0, 0, 0], [0, 0, 0], 1),
        ground: vanilla([0, 2, 0], [0, 0, 0], 0.5)
    }),

    GENERATED: Object.freeze({
        thirdPersonRightHand: vanilla([0, 3, 1], [0, 0, 0], 0.55),
        thirdPersonLeftHand: vanilla([0, 3, 1], [0, 0, 0], 0.55),
        firstPersonRightHand: vanilla([1.13, 3.2, 1.13], [0, -90, 25], 0.68),
        firstPersonLeftHand: vanilla([1.13, 3.2, 1.13], [0, 90, -25], 0.68),
        gui: p([0, 0, 0], [0, 0, 0], 1),
        ground: vanilla([0, 2, 0], [0, 0, 0], 0.5)
    }),

    // Blocks use this project's real cube geometry, so keep the block-specific
    // presentation tuned for the existing arm/camera instead of forcing the
    // flat-item coordinate bridge onto cube models.
    BLOCK: Object.freeze({
        firstPersonRightHand: p([0.00, 0.00, -0.020], [10, -28, 12], 0.46),
        firstPersonLeftHand: p([0.00, 0.00, -0.020], [10, 28, -12], 0.46),
        thirdPersonRightHand: p([0.00, 0.00, -0.015], [5, -20, 12], 0.34),
        thirdPersonLeftHand: p([0.00, 0.00, -0.015], [5, 20, -12], 0.34),
        gui: p([0, 0, 0], [30, 225, 0], 0.625),
        ground: p([0, 0.125, 0], [0, 0, 0], 0.25)
    }),

    SPECIAL: Object.freeze({
        firstPersonRightHand: p([0.00, 0.015, -0.018], [0, 0, 20], 0.72),
        firstPersonLeftHand: p([0.00, 0.015, -0.018], [0, 0, -20], 0.72),
        thirdPersonRightHand: p([0.00, -0.005, -0.016], [0, 0, 45], 0.62),
        thirdPersonLeftHand: p([0.00, -0.005, -0.016], [0, 0, -45], 0.62),
        gui: p([0, 0, 0], [0, 0, 0], 1),
        ground: p([0, 0.125, 0], [0, 0, 0], 0.5)
    })
});

const SPECIAL_DISPLAY_BY_ITEM = Object.freeze({
    // bow.json vanilla display values
    bow: Object.freeze({
        thirdPersonRightHand: vanilla([-1, -2, 2.5], [-80, 260, -40], 0.9),
        thirdPersonLeftHand: vanilla([-1, -2, 2.5], [-80, -280, 40], 0.9),
        firstPersonRightHand: vanilla([1.13, 3.2, 1.13], [0, -90, 25], 0.68),
        firstPersonLeftHand: vanilla([1.13, 3.2, 1.13], [0, 90, -25], 0.68)
    }),

    // crossbow.json vanilla display values
    crossbow: Object.freeze({
        thirdPersonRightHand: vanilla([2, 0.1, -3], [-90, 0, -60], 0.9),
        thirdPersonLeftHand: vanilla([2, 0.1, -3], [-90, 0, 30], 0.9),
        firstPersonRightHand: vanilla([1.13, 3.2, 1.13], [-90, 0, -55], 0.68),
        firstPersonLeftHand: vanilla([1.13, 3.2, 1.13], [-90, 0, 35], 0.68)
    }),

    // These special cases still use this project's dedicated geometry/poses.
    shield: Object.freeze({
        firstPersonRightHand: p([-0.05, 0.18, -0.045], [0, -18, 8], 0.64),
        firstPersonLeftHand: p([0.05, 0.18, -0.045], [0, 18, -8], 0.64),
        thirdPersonRightHand: p([0.00, 0.10, -0.025], [0, -12, 8], 0.48),
        thirdPersonLeftHand: p([0.00, 0.10, -0.025], [0, 12, -8], 0.48)
    }),
    trident: Object.freeze({
        firstPersonRightHand: p([0.00, 0.00, -0.018], [0, 0, 25], 0.88),
        firstPersonLeftHand: p([0.00, 0.00, -0.018], [0, 0, -25], 0.88),
        thirdPersonRightHand: p([0.00, -0.01, -0.018], [0, 0, 55], 0.76),
        thirdPersonLeftHand: p([0.00, -0.01, -0.018], [0, 0, -55], 0.76)
    })
});

const SPECIAL_IDS = new Set([
    'bow',
    'crossbow',
    'shield',
    'fishing_rod',
    'trident',
    'torch',
    'soul_torch',
    'redstone_torch'
]);

export function classifyItemPresentation(id, { hasBlock = false, hasItemIcon = false } = {}) {
    const itemId = String(id || '').toLowerCase();
    if (!itemId) return ITEM_PRESENTATION.GENERATED;

    if (SPECIAL_IDS.has(itemId) || /(?:^|_)torch$/.test(itemId)) {
        return ITEM_PRESENTATION.SPECIAL;
    }

    if (
        itemId === 'mace' ||
        itemId.endsWith('_sword') ||
        /_(?:pickaxe|axe|shovel|hoe|spear)$/.test(itemId)
    ) {
        return ITEM_PRESENTATION.HANDHELD;
    }

    if (hasBlock && !hasItemIcon) {
        return ITEM_PRESENTATION.BLOCK;
    }

    return ITEM_PRESENTATION.GENERATED;
}

export function getItemDisplayTransform(category, context = 'firstPersonRightHand', itemId = '') {
    const id = String(itemId || '').toLowerCase();
    const special = category === ITEM_PRESENTATION.SPECIAL
        ? SPECIAL_DISPLAY_BY_ITEM[id]
        : null;
    if (special?.[context]) return special[context];

    const family = DISPLAY[category] || DISPLAY.GENERATED;
    return family[context] || family.firstPersonRightHand;
}

export function applyItemDisplayTransform(object, transform) {
    if (!object || !transform) return;
    object.position.set(...transform.position);
    object.rotation.set(...transform.rotation, 'XYZ');
    object.scale.set(...transform.scale);
}
