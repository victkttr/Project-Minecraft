const SLOT_ORDER = Object.freeze(['head', 'chest', 'legs', 'feet']);

const MATERIALS = Object.freeze({
    leather: Object.freeze({ texture: 'leather', armor: { head: 1, chest: 3, legs: 2, feet: 1 }, toughness: 0, metalness: 0.0 }),
    chainmail: Object.freeze({ texture: 'chainmail', armor: { head: 2, chest: 5, legs: 4, feet: 1 }, toughness: 0, metalness: 0.18 }),
    golden: Object.freeze({ texture: 'gold', armor: { head: 2, chest: 5, legs: 3, feet: 1 }, toughness: 0, metalness: 0.38 }),
    iron: Object.freeze({ texture: 'iron', armor: { head: 2, chest: 6, legs: 5, feet: 2 }, toughness: 0, metalness: 0.28 }),
    copper: Object.freeze({ texture: 'copper', armor: { head: 2, chest: 5, legs: 4, feet: 2 }, toughness: 0, metalness: 0.24 }),
    diamond: Object.freeze({ texture: 'diamond', armor: { head: 3, chest: 8, legs: 6, feet: 3 }, toughness: 2, metalness: 0.12 }),
    netherite: Object.freeze({ texture: 'netherite', armor: { head: 3, chest: 8, legs: 6, feet: 3 }, toughness: 3, metalness: 0.48 }),
    turtle: Object.freeze({ texture: 'turtle_scute', armor: { head: 2, chest: 0, legs: 0, feet: 0 }, toughness: 0, metalness: 0.02 })
});

const SLOT_SUFFIX = Object.freeze({
    head: '_helmet',
    chest: '_chestplate',
    legs: '_leggings',
    feet: '_boots'
});

function normalizeItemId(itemId) {
    return String(itemId || '').trim().toLowerCase();
}

function detectSlot(id) {
    if (id === 'turtle_helmet' || id.endsWith('_helmet')) return 'head';
    if (id === 'elytra' || id.endsWith('_chestplate')) return 'chest';
    if (id.endsWith('_leggings')) return 'legs';
    if (id.endsWith('_boots')) return 'feet';
    return null;
}

function detectMaterial(id) {
    if (id === 'turtle_helmet') return 'turtle';
    for (const material of Object.keys(MATERIALS)) {
        if (material === 'turtle') continue;
        if (id.startsWith(`${material}_`)) return material;
    }
    return null;
}

export function getArmorDefinition(itemId) {
    const id = normalizeItemId(itemId);

    if (id === 'elytra') {
        return Object.freeze({
            id,
            slot: 'chest',
            materialId: 'elytra',
            texture: null,
            armor: 0,
            toughness: 0,
            metalness: 0,
            leather: false,
            glider: true
        });
    }

    const slot = detectSlot(id);
    const materialId = detectMaterial(id);
    if (!slot || !materialId) return null;

    const material = MATERIALS[materialId];
    if (!material) return null;

    return Object.freeze({
        id,
        slot,
        materialId,
        texture: material.texture,
        armor: Number(material.armor?.[slot]) || 0,
        toughness: Number(material.toughness) || 0,
        metalness: Number(material.metalness) || 0,
        leather: materialId === 'leather'
    });
}

export function getArmorSlotIndex(slotName) {
    return SLOT_ORDER.indexOf(String(slotName || '').toLowerCase());
}

export function getArmorSlotName(index) {
    return SLOT_ORDER[index] || null;
}

export function getArmorSlotForItem(itemId) {
    return getArmorDefinition(itemId)?.slot || null;
}

export function isArmorItem(itemId) {
    return Boolean(getArmorDefinition(itemId));
}

export function canEquipArmorInSlot(itemId, slotNameOrIndex) {
    const definition = getArmorDefinition(itemId);
    if (!definition) return false;
    const slot = Number.isInteger(slotNameOrIndex)
        ? getArmorSlotName(slotNameOrIndex)
        : String(slotNameOrIndex || '').toLowerCase();
    return definition.slot === slot;
}

export function normalizeEquipment(equipment) {
    const result = { head: null, chest: null, legs: null, feet: null };

    if (Array.isArray(equipment)) {
        SLOT_ORDER.forEach((slot, index) => {
            const value = equipment[index];
            const type = typeof value === 'string' ? value : value?.type;
            if (canEquipArmorInSlot(type, slot)) result[slot] = String(type);
        });
        return result;
    }

    if (!equipment || typeof equipment !== 'object') return result;

    for (const slot of SLOT_ORDER) {
        const value = equipment[slot];
        const type = typeof value === 'string' ? value : value?.type;
        if (canEquipArmorInSlot(type, slot)) result[slot] = String(type);
    }
    return result;
}

export function equipmentArrayToObject(slots) {
    const result = { head: null, chest: null, legs: null, feet: null };
    SLOT_ORDER.forEach((slot, index) => {
        const type = typeof slots?.[index] === 'string' ? slots[index] : slots?.[index]?.type;
        if (canEquipArmorInSlot(type, slot)) result[slot] = String(type);
    });
    return result;
}

export function getArmorStats(equipment) {
    const normalized = normalizeEquipment(equipment);
    let points = 0;
    let toughness = 0;

    for (const slot of SLOT_ORDER) {
        const definition = getArmorDefinition(normalized[slot]);
        if (!definition) continue;
        points += definition.armor;
        toughness += definition.toughness;
    }

    return {
        points,
        toughness,
        reduction: Math.min(0.8, points / 25)
    };
}

export function mitigateArmorDamage(amount, equipmentOrStats) {
    const damage = Math.max(0, Number(amount) || 0);
    if (damage <= 0) return 0;

    const stats = equipmentOrStats && Number.isFinite(equipmentOrStats.points)
        ? equipmentOrStats
        : getArmorStats(equipmentOrStats);

    const armor = Math.max(0, Number(stats.points) || 0);
    const toughness = Math.max(0, Number(stats.toughness) || 0);

    // Minecraft-inspired armor curve: larger hits punch through a little more,
    // while toughness keeps high-tier armor useful against heavy attacks.
    const effectiveArmor = Math.min(
        20,
        Math.max(armor / 5, armor - damage / (2 + toughness / 4))
    );
    const reduced = damage * (1 - effectiveArmor / 25);
    return Math.max(0, reduced);
}

export const ARMOR_SLOT_ORDER = SLOT_ORDER;
export const ARMOR_SLOT_SUFFIX = SLOT_SUFFIX;
