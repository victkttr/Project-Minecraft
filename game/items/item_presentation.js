export const ITEM_PRESENTATION = Object.freeze({
    HANDHELD: 'HANDHELD',
    GENERATED: 'GENERATED',
    BLOCK: 'BLOCK',
    SPECIAL: 'SPECIAL'
});

const DEG = Math.PI / 180;

function t(position, rotation, scale) {
    return Object.freeze({
        position: Object.freeze(position.map(value => value / 16)),
        rotation: Object.freeze(rotation.map(value => value * DEG)),
        scale: Object.freeze(Array.isArray(scale) ? scale : [scale, scale, scale])
    });
}

// Display transforms are kept per presentation context, but the values below
// are expressed in this project's player-rig units rather than copied raw from
// Minecraft JSON. Vanilla JSON transforms assume Mojang's item-renderer basis;
// applying those rotations directly to a Three.js XY plane turns the item
// edge-on to the camera. These transforms preserve the vanilla *presentation*
// (wrist attachment, diagonal handheld tools, smaller block items) after the
// coordinate-system conversion used by this renderer.
function p(position, rotation, scale) {
    return Object.freeze({
        position: Object.freeze([...position]),
        rotation: Object.freeze(rotation.map(value => value * DEG)),
        scale: Object.freeze(Array.isArray(scale) ? scale : [scale, scale, scale])
    });
}

const VANILLA_DISPLAY = Object.freeze({
    HANDHELD: Object.freeze({
        firstPersonRightHand: p([0.16, 0.175, 0.025], [-3, -9, -17], 0.68),
        firstPersonLeftHand: p([-0.16, 0.175, 0.025], [-3, 9, 17], 0.68),
        thirdPersonRightHand: p([0.13, 0.155, -0.005], [1, -7, -6], 0.56),
        thirdPersonLeftHand: p([-0.13, 0.155, -0.005], [1, 7, 6], 0.56),
        gui: p([0, 0, 0], [0, 0, 0], 1),
        ground: p([0, 0.125, 0], [0, 0, 0], 0.5)
    }),
    GENERATED: Object.freeze({
        firstPersonRightHand: p([0.05, 0.175, 0.010], [0, -6, -7], 0.48),
        firstPersonLeftHand: p([-0.05, 0.175, 0.010], [0, 6, 7], 0.48),
        thirdPersonRightHand: p([0.04, 0.165, -0.005], [0, -5, -7], 0.36),
        thirdPersonLeftHand: p([-0.04, 0.165, -0.005], [0, 5, 7], 0.36),
        gui: p([0, 0, 0], [0, 0, 0], 1),
        ground: p([0, 0.125, 0], [0, 0, 0], 0.5)
    }),
    BLOCK: Object.freeze({
        firstPersonRightHand: p([0.00, 0.010, 0.015], [9, -32, 10], 0.40),
        firstPersonLeftHand: p([0.00, 0.010, 0.015], [9, 32, -10], 0.40),
        thirdPersonRightHand: p([0.00, 0.010, -0.010], [5, -20, 6], 0.29),
        thirdPersonLeftHand: p([0.00, 0.010, -0.010], [5, 20, -6], 0.29),
        gui: p([0, 0, 0], [30, 225, 0], 0.625),
        ground: p([0, 0.125, 0], [0, 0, 0], 0.25)
    }),
    SPECIAL: Object.freeze({
        firstPersonRightHand: p([0.09, 0.255, 0.015], [-2, -7, -22], 0.62),
        firstPersonLeftHand: p([-0.09, 0.255, 0.015], [-2, 7, 22], 0.62),
        thirdPersonRightHand: p([0.06, 0.215, 0.000], [0, -5, -16], 0.46),
        thirdPersonLeftHand: p([-0.06, 0.215, 0.000], [0, 5, 16], 0.46),
        gui: p([0, 0, 0], [0, 0, 0], 1),
        ground: p([0, 0.125, 0], [0, 0, 0], 0.5)
    })
});

const SPECIAL_DISPLAY_BY_ITEM = Object.freeze({
    bow: Object.freeze({
        thirdPersonRightHand: t([-1, -2, 2.5], [-80, 260, -40], 0.90),
        thirdPersonLeftHand: t([-1, -2, 2.5], [-80, -280, 40], 0.90),
        firstPersonRightHand: t([1.13, 3.2, 1.13], [0, -90, 25], 0.68),
        firstPersonLeftHand: t([1.13, 3.2, 1.13], [0, 90, -25], 0.68)
    }),
    crossbow: Object.freeze({
        thirdPersonRightHand: t([2, 0.1, -3], [-90, 0, -60], 0.90),
        thirdPersonLeftHand: t([2, 0.1, -3], [-90, 0, 30], 0.90),
        firstPersonRightHand: t([1.13, 3.2, 1.13], [-90, 0, -55], 0.68),
        firstPersonLeftHand: t([1.13, 3.2, 1.13], [-90, 0, 35], 0.68)
    }),
    shield: Object.freeze({
        thirdPersonRightHand: t([10, 6, -4], [0, 90, 0], 1),
        thirdPersonLeftHand: t([10, 6, 12], [0, 90, 0], 1),
        firstPersonRightHand: t([-10, 2, -10], [0, 180, 5], 1.25),
        firstPersonLeftHand: t([10, 0, -10], [0, 180, 5], 1.25),
        gui: t([2, 3, 0], [15, -25, -5], 0.65),
        ground: t([2, 4, 2], [0, 0, 0], 0.25)
    }),
    trident: Object.freeze({
        thirdPersonRightHand: t([11, 17, -2], [0, 60, 0], 1),
        thirdPersonLeftHand: t([3, 17, 12], [0, 60, 0], 1),
        firstPersonRightHand: t([-3, 17, 1], [0, -90, 25], 1),
        firstPersonLeftHand: t([13, 17, 1], [0, 90, -25], 1),
        gui: t([2, 3, 0], [15, -25, -5], 0.65),
        ground: t([4, 4, 2], [0, 0, 0], 0.25)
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

    if (itemId.endsWith('_sword') || /_(?:pickaxe|axe|shovel|hoe)$/.test(itemId)) {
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

    const family = VANILLA_DISPLAY[category] || VANILLA_DISPLAY.GENERATED;
    return family[context] || family.firstPersonRightHand;
}

export function applyItemDisplayTransform(object, transform) {
    if (!object || !transform) return;
    object.position.set(...transform.position);
    object.rotation.set(...transform.rotation, 'XYZ');
    object.scale.set(...transform.scale);
}
