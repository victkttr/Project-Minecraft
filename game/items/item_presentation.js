export const ITEM_PRESENTATION = Object.freeze({
    HANDHELD: 'HANDHELD',
    GENERATED: 'GENERATED',
    BLOCK: 'BLOCK',
    SPECIAL: 'SPECIAL'
});

const DEG = Math.PI / 180;

function p(position, rotation, scale) {
    return Object.freeze({
        position: Object.freeze([...position]),
        rotation: Object.freeze(rotation.map(value => value * DEG)),
        scale: Object.freeze(Array.isArray(scale) ? scale : [scale, scale, scale])
    });
}

// These transforms operate on a grip-centred item model.  The geometry builder
// in held_item.js moves the actual handle/grip point to the local origin first.
// That is the important difference from the old implementation: display
// transforms now move a hand-attached pivot, not the centre of a 16x16 sprite.
// The Z angles retain the characteristic vanilla handheld presentation while
// avoiding the raw Mojang Y rotations that would turn a Three.js XY sprite
// edge-on to this project's camera/arm basis.
const DISPLAY = Object.freeze({
    HANDHELD: Object.freeze({
        firstPersonRightHand: p([0.00, 0.01, -0.015], [0, 0, 25], 0.82),
        firstPersonLeftHand: p([0.00, 0.01, -0.015], [0, 0, -25], 0.82),
        thirdPersonRightHand: p([0.00, -0.01, -0.018], [0, 0, 55], 0.72),
        thirdPersonLeftHand: p([0.00, -0.01, -0.018], [0, 0, -55], 0.72),
        gui: p([0, 0, 0], [0, 0, 0], 1),
        ground: p([0, 0.125, 0], [0, 0, 0], 0.5)
    }),
    GENERATED: Object.freeze({
        firstPersonRightHand: p([0.015, 0.205, -0.010], [0, 0, 8], 0.50),
        firstPersonLeftHand: p([-0.015, 0.205, -0.010], [0, 0, -8], 0.50),
        thirdPersonRightHand: p([0.00, 0.125, -0.012], [0, 0, 18], 0.38),
        thirdPersonLeftHand: p([0.00, 0.125, -0.012], [0, 0, -18], 0.38),
        gui: p([0, 0, 0], [0, 0, 0], 1),
        ground: p([0, 0.125, 0], [0, 0, 0], 0.5)
    }),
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
    bow: Object.freeze({
        firstPersonRightHand: p([0.00, 0.12, -0.018], [0, 0, 18], 0.68),
        firstPersonLeftHand: p([0.00, 0.12, -0.018], [0, 0, -18], 0.68),
        thirdPersonRightHand: p([0.00, 0.07, -0.016], [0, 0, -20], 0.54),
        thirdPersonLeftHand: p([0.00, 0.07, -0.016], [0, 0, 20], 0.54)
    }),
    crossbow: Object.freeze({
        firstPersonRightHand: p([0.00, 0.11, -0.020], [0, 0, 5], 0.62),
        firstPersonLeftHand: p([0.00, 0.11, -0.020], [0, 0, -5], 0.62),
        thirdPersonRightHand: p([0.00, 0.08, -0.018], [0, 0, 8], 0.50),
        thirdPersonLeftHand: p([0.00, 0.08, -0.018], [0, 0, -8], 0.50)
    }),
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
