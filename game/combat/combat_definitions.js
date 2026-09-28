const MATERIAL_DAMAGE = Object.freeze({
    wooden: 4,
    golden: 4,
    stone: 5,
    copper: 5.5,
    iron: 6,
    diamond: 7,
    netherite: 8
});

export const COMBAT_ATTACKS = Object.freeze({
    combatSlash1: Object.freeze({
        id: 'combatSlash1', label: 'Corte de abertura', duration: 0.46,
        hitStart: 0.20, hitEnd: 0.34, queueStart: 0.28, queueEnd: 0.44,
        damageMultiplier: 1.0, reach: 3.05, arc: 0.92, knockback: 0.42
    }),
    combatSlash2: Object.freeze({
        id: 'combatSlash2', label: 'Corte reverso', duration: 0.44,
        hitStart: 0.17, hitEnd: 0.31, queueStart: 0.25, queueEnd: 0.42,
        damageMultiplier: 1.08, reach: 3.08, arc: 0.96, knockback: 0.46
    }),
    combatSlash3: Object.freeze({
        id: 'combatSlash3', label: 'Finalizador vertical', duration: 0.60,
        hitStart: 0.25, hitEnd: 0.39, queueStart: 0.43, queueEnd: 0.56,
        damageMultiplier: 1.36, reach: 3.16, arc: 0.76, knockback: 0.88
    }),
    combatThrust: Object.freeze({
        id: 'combatThrust', label: 'Estocada', duration: 0.52,
        hitStart: 0.21, hitEnd: 0.36, queueStart: 0.34, queueEnd: 0.48,
        damageMultiplier: 1.18, reach: 3.55, arc: 0.46, knockback: 0.62
    }),
    combatHeavy: Object.freeze({
        id: 'combatHeavy', label: 'Golpe pesado', duration: 0.74,
        hitStart: 0.34, hitEnd: 0.48, queueStart: 0.56, queueEnd: 0.69,
        damageMultiplier: 1.62, reach: 3.12, arc: 0.82, knockback: 1.14
    }),
    combatAir: Object.freeze({
        id: 'combatAir', label: 'Corte aéreo', duration: 0.58,
        hitStart: 0.20, hitEnd: 0.38, queueStart: 0.39, queueEnd: 0.54,
        damageMultiplier: 1.24, reach: 3.22, arc: 0.88, knockback: 0.72
    }),
    combatAxe1: Object.freeze({
        id: 'combatAxe1', label: 'Talho de machado', duration: 0.58,
        hitStart: 0.25, hitEnd: 0.39, queueStart: 0.40, queueEnd: 0.54,
        damageMultiplier: 1.15, reach: 3.0, arc: 0.86, knockback: 0.72
    }),
    combatAxe2: Object.freeze({
        id: 'combatAxe2', label: 'Retorno de machado', duration: 0.62,
        hitStart: 0.27, hitEnd: 0.42, queueStart: 0.44, queueEnd: 0.58,
        damageMultiplier: 1.32, reach: 3.02, arc: 0.82, knockback: 0.84
    }),
    combatMace: Object.freeze({
        id: 'combatMace', label: 'Esmagamento', duration: 0.78,
        hitStart: 0.36, hitEnd: 0.52, queueStart: 0.58, queueEnd: 0.72,
        damageMultiplier: 1.75, reach: 2.95, arc: 0.72, knockback: 1.35
    })
});

const PROFILES = Object.freeze({
    hand: Object.freeze({
        id: 'hand', combo: ['combatSlash1'], sprint: 'combatSlash1', crouch: 'combatSlash1', air: 'combatSlash1', recovery: 0.12
    }),
    sword: Object.freeze({
        id: 'sword', combo: ['combatSlash1', 'combatSlash2', 'combatSlash3'], sprint: 'combatThrust', crouch: 'combatHeavy', air: 'combatAir', recovery: 0.07
    }),
    axe: Object.freeze({
        id: 'axe', combo: ['combatAxe1', 'combatAxe2'], sprint: 'combatAxe1', crouch: 'combatHeavy', air: 'combatAir', recovery: 0.11
    }),
    mace: Object.freeze({
        id: 'mace', combo: ['combatMace'], sprint: 'combatMace', crouch: 'combatMace', air: 'combatMace', recovery: 0.15
    }),
    trident: Object.freeze({
        id: 'trident', combo: ['combatThrust', 'combatSlash2'], sprint: 'combatThrust', crouch: 'combatHeavy', air: 'combatAir', recovery: 0.09
    })
});

function materialFromItem(id) {
    for (const material of Object.keys(MATERIAL_DAMAGE)) {
        if (id.startsWith(`${material}_`)) return material;
    }
    return null;
}

export function getWeaponProfile(itemId, { allowFallback = false } = {}) {
    const id = String(itemId || '').toLowerCase();
    let type = null;
    if (id.endsWith('_sword')) type = 'sword';
    else if (id.endsWith('_axe')) type = 'axe';
    else if (id === 'mace') type = 'mace';
    else if (id === 'trident') type = 'trident';
    if (!type) {
        if (!allowFallback) return null;
        return {
            ...PROFILES.hand,
            itemId: id,
            baseDamage: 1,
            material: null
        };
    }

    const profile = PROFILES[type];
    const material = materialFromItem(id);
    let baseDamage = MATERIAL_DAMAGE[material] || 5;
    if (type === 'axe') baseDamage += 1.4;
    if (type === 'mace') baseDamage = 7.5;
    if (type === 'trident') baseDamage = 7;

    return {
        ...profile,
        itemId: id,
        baseDamage,
        material
    };
}

export function isMeleeWeapon(itemId) {
    return Boolean(getWeaponProfile(itemId));
}

export function getCombatAttack(id) {
    return COMBAT_ATTACKS[String(id || '')] || null;
}

export function chooseCombatAttack(profile, context = {}, comboIndex = 0) {
    if (!profile) return null;
    if (!context.grounded) return profile.air;
    if (context.crouching) return profile.crouch;
    if (context.sprinting && context.moving) return profile.sprint;
    const combo = profile.combo || [];
    return combo[Math.max(0, comboIndex) % Math.max(1, combo.length)] || combo[0] || null;
}

export function computeAttackDamage(itemId, attackId) {
    const profile = getWeaponProfile(itemId, { allowFallback: true });
    const attack = getCombatAttack(attackId);
    if (!profile || !attack) return 0;
    return Math.max(1, Math.round(profile.baseDamage * attack.damageMultiplier));
}

export function isCombatAnimation(id) {
    return Boolean(getCombatAttack(id));
}
