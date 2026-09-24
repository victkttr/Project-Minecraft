import {
    getFluidDefinition,
    getFluidDefinitionForBlockType
} from './fluid_definition.js';
import {
    getFluidStateFromBlock,
    getFluidSurfaceHeight
} from './fluid_state.js';

function key(x, y, z) {
    return `${x},${y},${z}`;
}

export function getFluidAtPoint(blockMap, x, y, z) {
    if (!blockMap) return null;

    const bx = Math.floor(x + 0.5);
    const by = Math.floor(y + 0.5);
    const bz = Math.floor(z + 0.5);
    const block = blockMap.get(key(bx, by, bz));
    if (!block) return null;

    const definition = getFluidDefinitionForBlockType(block.userData?.blockType);
    const state = getFluidStateFromBlock(block);
    if (!definition || !state) return null;

    const bottom = block.position.y - 0.5;
    const surface = bottom + getFluidSurfaceHeight(state);
    if (y < bottom - 0.001 || y > surface + 0.001) return null;

    return {
        block,
        definition,
        state,
        surface,
        depth: Math.max(0, surface - y)
    };
}

function sampleLayer(blockMap, player, y, halfWidth = 0.22) {
    const samples = [
        [0, 0],
        [-halfWidth, -halfWidth],
        [halfWidth, -halfWidth],
        [-halfWidth, halfWidth],
        [halfWidth, halfWidth]
    ];

    let best = null;
    for (const [dx, dz] of samples) {
        const hit = getFluidAtPoint(
            blockMap,
            player.position.x + dx,
            y,
            player.position.z + dz
        );
        if (!hit) continue;
        if (!best || hit.depth > best.depth) best = hit;
    }
    return best;
}

export function samplePlayerFluidVolumes(player, blockMap) {
    const baseY = player.position.y;
    const eyeHeight = Number(player.userData?.eyeHeight) || 1.6;

    const feet = sampleLayer(blockMap, player, baseY + 0.08);
    const body = sampleLayer(blockMap, player, baseY + 0.88);
    const eyes = sampleLayer(blockMap, player, baseY + eyeHeight);

    const dominant = eyes || body || feet || null;
    const water = [feet, body, eyes].find(hit => hit?.definition?.id === 'water') || null;
    const lava = [feet, body, eyes].find(hit => hit?.definition?.id === 'lava') || null;

    return {
        feet,
        body,
        eyes,
        dominant,
        water,
        lava,
        feetInWater: feet?.definition?.id === 'water',
        bodyInWater: body?.definition?.id === 'water',
        eyesInWater: eyes?.definition?.id === 'water',
        feetInLava: feet?.definition?.id === 'lava',
        bodyInLava: body?.definition?.id === 'lava',
        eyesInLava: eyes?.definition?.id === 'lava'
    };
}

export function updatePlayerFluidVitals(player, sample, delta, applyDamage) {
    const dt = Math.max(0, Number(delta) || 0);
    const underwater = Boolean(sample?.eyesInWater);
    const inLava = Boolean(sample?.lava);

    player.userData.maxOxygen ??= 300;
    player.userData.oxygen ??= player.userData.maxOxygen;
    player.userData.drownDamageTimer ??= 0;
    player.userData.lavaDamageTimer ??= 0;
    player.userData.isOnFire ??= false;

    if (underwater && player.userData.gameMode !== 'creative') {
        player.userData.oxygen = Math.max(0, player.userData.oxygen - dt * 20);
        if (player.userData.oxygen <= 0) {
            player.userData.drownDamageTimer += dt;
            if (player.userData.drownDamageTimer >= 1) {
                player.userData.drownDamageTimer %= 1;
                applyDamage?.(player, 2, 'drowning');
            }
        }
    }
    else {
        player.userData.oxygen = Math.min(
            player.userData.maxOxygen,
            player.userData.oxygen + dt * 80
        );
        player.userData.drownDamageTimer = 0;
    }

    if (inLava && player.userData.gameMode !== 'creative') {
        const definition = getFluidDefinition('lava');
        player.userData.isOnFire = true;
        player.userData.lavaDamageTimer += dt;
        if (player.userData.lavaDamageTimer >= definition.damageInterval) {
            player.userData.lavaDamageTimer %= definition.damageInterval;
            applyDamage?.(player, definition.damage, 'lava');
        }
    }
    else {
        player.userData.lavaDamageTimer = 0;
        player.userData.isOnFire = false;
    }
}
