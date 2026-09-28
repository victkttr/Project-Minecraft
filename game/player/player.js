import * as THREE from 'three';

import {
    moveWithCollision,
    moveVerticallyWithCollision,
    canStand,
    hasGroundAt,
    PLAYER_HEIGHT,
    CROUCH_HEIGHT
} from '../core/collision.js';

import {
    playBlockSound
} from '../audio/sound.js';

import {
    isBlockSolid
} from '../blocks/block_properties.js';

import {
    samplePlayerFluidVolumes,
    updatePlayerFluidVitals
} from '../fluids/fluid_physics.js';

import {
    getBlockCollisionBounds
} from '../blocks/block_models.js';

import {
    WORLD_MIN_Y
} from '../world/biomes.js';

import {
    mitigateArmorDamage
} from './armor_definitions.js';


const WALK_SPEED =
    4;

const RUN_SPEED =
    8;

const CROUCH_SPEED =
    2;

const GRAVITY =
    20;

const JUMP_FORCE =
    8;

const MAX_HEALTH =
    20;

const MAX_HUNGER =
    20;

const HUNGER_EXHAUSTION_THRESHOLD =
    4;

const STARVATION_INTERVAL =
    4;

const REGEN_INTERVAL =
    4;

const FOOD_VALUES = new Map([
    ['apple', [4, 2.4]],
    ['baked_potato', [5, 6]],
    ['beef', [3, 1.8]],
    ['beetroot', [1, 1.2]],
    ['beetroot_soup', [6, 7.2]],
    ['bread', [5, 6]],
    ['carrot', [3, 3.6]],
    ['chicken', [2, 1.2]],
    ['chorus_fruit', [4, 2.4]],
    ['cod', [2, 0.4]],
    ['cooked_beef', [8, 12.8]],
    ['steak', [8, 12.8]],
    ['cooked_chicken', [6, 7.2]],
    ['cooked_cod', [5, 6]],
    ['cooked_mutton', [6, 9.6]],
    ['cooked_porkchop', [8, 12.8]],
    ['cooked_rabbit', [5, 6]],
    ['cooked_salmon', [6, 9.6]],
    ['cookie', [2, 0.4]],
    ['dried_kelp', [1, 0.6]],
    ['enchanted_golden_apple', [4, 9.6]],
    ['glow_berries', [2, 0.4]],
    ['golden_apple', [4, 9.6]],
    ['golden_carrot', [6, 14.4]],
    ['honey_bottle', [6, 1.2]],
    ['melon_slice', [2, 1.2]],
    ['mushroom_stew', [6, 7.2]],
    ['mutton', [2, 1.2]],
    ['poisonous_potato', [2, 1.2]],
    ['porkchop', [3, 1.8]],
    ['potato', [1, 0.6]],
    ['pufferfish', [1, 0.2]],
    ['pumpkin_pie', [8, 4.8]],
    ['rabbit', [3, 1.8]],
    ['rabbit_stew', [10, 12]],
    ['rotten_flesh', [4, 0.8]],
    ['salmon', [2, 0.4]],
    ['spider_eye', [2, 3.2]],
    ['sweet_berries', [2, 0.4]],
    ['suspicious_stew', [6, 7.2]],
    ['tropical_fish', [1, 0.2]]
]);

const SAFE_FALL_DISTANCE =
    3;

// Java Edition: void damage starts 64 blocks below the world's minimum Y.
const VOID_DAMAGE_Y =
    WORLD_MIN_Y - 64;

const VOID_DAMAGE_INTERVAL =
    0.5;

const VOID_DAMAGE_AMOUNT =
    4;

const KNOCKBACK_DECAY =
    7.5;

const WORLD_FLOOR_RECOVERY_Y =
    WORLD_MIN_Y - 8;


const moveDirection =
    new THREE.Vector3();

const glideDirection =
    new THREE.Vector3();

const upAxis =
    new THREE.Vector3(
        0,
        1,
        0
    );

const movement = {

    x:
        0,

    z:
        0

};

export function respawnPlayer(
    player
) {

    const spawnPoint =
        player.userData
            .spawnPoint;

    if (
        spawnPoint?.isVector3
    ) {

        player.position.copy(
            spawnPoint
        );

    }

    player.userData.health =
        Number(
            player.userData.maxHealth
        ) ||
        MAX_HEALTH;

    player.userData.hunger =
        Number(player.userData.maxHunger) || MAX_HUNGER;
    player.userData.saturation = 5;
    player.userData.hungerExhaustion = 0;
    player.userData.regenTimer = 0;
    player.userData.starvationTimer = 0;

    player.userData.velocityY =
        0;

    player.userData.isGrounded =
        false;

    player.userData.wasGrounded =
        false;

    player.userData.fallPeakY =
        player.position.y;

    player.userData.voidDamageTimer =
        0;

    player.userData.oxygen =
        Number(player.userData.maxOxygen) || 300;
    player.userData.drownDamageTimer = 0;
    player.userData.lavaDamageTimer = 0;
    player.userData.isOnFire = false;
    player.userData.isInWater = false;
    player.userData.isUnderwater = false;
    player.userData.isSwimming = false;
    player.userData.isInLava = false;
    player.userData.isDead = false;
    player.userData.isGliding = false;
    player.userData.elytraBoostTimer = 0;
    player.userData.knockbackX = 0;
    player.userData.knockbackZ = 0;
    player.userData.lastSafePosition = player.position.clone();

    window.dispatchEvent(
        new CustomEvent(
            'project-minecraft-player-respawn',
            {
                detail: {
                    health:
                        player.userData.health
                }
            }
        )
    );

}

function killPlayer(
    player,
    cause = 'generic',
    details = {}
) {
    if (!player || player.userData.isDead) {
        return true;
    }

    player.userData.isDead = true;
    player.userData.health = 0;
    player.userData.velocityY = 0;
    player.userData.knockbackX = 0;
    player.userData.knockbackZ = 0;
    player.userData.isMoving = false;
    player.userData.isSprinting = false;

    window.dispatchEvent(
        new CustomEvent(
            'project-minecraft-player-death',
            {
                detail: {
                    cause,
                    ...details
                }
            }
        )
    );

    return true;
}

export function applyPlayerKnockback(
    player,
    direction,
    strength = 0.6
) {
    if (
        !player ||
        player.userData.gameMode === 'creative' ||
        player.userData.isDead
    ) {
        return false;
    }

    const dx = Number(direction?.x) || 0;
    const dz = Number(direction?.z) || 0;
    const length = Math.hypot(dx, dz);

    if (length <= 0.0001) {
        return false;
    }

    const safeStrength =
        Math.max(
            0,
            Number(strength) || 0
        );

    player.userData.knockbackX =
        (Number(player.userData.knockbackX) || 0) +
        (dx / length) * safeStrength * 5.2;

    player.userData.knockbackZ =
        (Number(player.userData.knockbackZ) || 0) +
        (dz / length) * safeStrength * 5.2;

    player.userData.velocityY =
        Math.max(
            Number(player.userData.velocityY) || 0,
            2.2 + safeStrength * 1.25
        );

    player.userData.isGrounded = false;
    player.userData.wasGrounded = false;

    return true;
}

export function applyPlayerDamage(
    player,
    amount,
    cause = 'generic',
    details = {}
) {

    if (
        !player ||
        player.userData.gameMode === 'creative'
    ) {
        return false;
    }

    const rawDamage = Math.max(0, Number(amount) || 0);
    const armorProtectedCauses = new Set([
        'generic', 'pvp', 'mob', 'projectile', 'explosion', 'fire', 'lava'
    ]);
    const mitigatedDamage = !details?.bypassArmor && armorProtectedCauses.has(String(cause || 'generic'))
        ? mitigateArmorDamage(rawDamage, {
            points: Number(player.userData.armorPoints) || 0,
            toughness: Number(player.userData.armorToughness) || 0
        })
        : rawDamage;
    const damage = Math.max(0, Math.ceil(mitigatedDamage));

    if (damage <= 0) {
        return false;
    }

    const maxHealth =
        Number(
            player.userData.maxHealth
        ) ||
        MAX_HEALTH;

    const currentHealth =
        Number.isFinite(
            Number(
                player.userData.health
            )
        )
            ? Number(
                player.userData.health
            )
            : maxHealth;

    player.userData.health =
        Math.max(
            0,
            currentHealth - damage
        );

    window.dispatchEvent(
        new CustomEvent(
            'project-minecraft-player-damage',
            {
                detail: {
                    cause,
                    damage,
                    rawDamage,
                    absorbedDamage: Math.max(0, rawDamage - mitigatedDamage),
                    health:
                        player.userData.health,
                    maxHealth,
                    ...details
                }
            }
        )
    );

    if (
        player.userData.health <=
        0
    ) {
        return killPlayer(
            player,
            cause,
            {
                ...details,
                damage,
                rawDamage
            }
        );
    }

    return false;

}

export function tryFeedPlayer(
    player,
    itemType,
    consumeItem
) {
    if (!player || player.userData.gameMode === 'creative') return false;

    const food = FOOD_VALUES.get(String(itemType || '').toLowerCase());
    if (!food) return false;

    const maxHunger = Math.max(1, Number(player.userData.maxHunger) || MAX_HUNGER);
    const currentHunger = Number.isFinite(Number(player.userData.hunger))
        ? Number(player.userData.hunger)
        : maxHunger;

    if (currentHunger >= maxHunger) return false;
    if (typeof consumeItem !== 'function' || !consumeItem()) return false;

    const [nutrition, saturationGain] = food;
    const nextHunger = Math.min(maxHunger, currentHunger + nutrition);
    const currentSaturation = Number.isFinite(Number(player.userData.saturation))
        ? Number(player.userData.saturation)
        : 0;

    player.userData.hunger = nextHunger;
    player.userData.saturation = Math.min(
        nextHunger,
        Math.max(0, currentSaturation + saturationGain)
    );

    window.dispatchEvent(new CustomEvent('project-minecraft-player-eat', {
        detail: {
            itemType,
            hunger: nextHunger,
            maxHunger,
            nutrition
        }
    }));

    return true;
}

function addHungerExhaustion(player, amount) {
    if (!player || player.userData.gameMode === 'creative') return;

    let exhaustion = Math.max(0, Number(player.userData.hungerExhaustion) || 0);
    exhaustion += Math.max(0, Number(amount) || 0);

    while (exhaustion >= HUNGER_EXHAUSTION_THRESHOLD) {
        exhaustion -= HUNGER_EXHAUSTION_THRESHOLD;

        const saturation = Math.max(0, Number(player.userData.saturation) || 0);
        if (saturation > 0) {
            player.userData.saturation = Math.max(0, saturation - 1);
            continue;
        }

        const hunger = Math.max(0, Number(player.userData.hunger) || 0);
        player.userData.hunger = Math.max(0, hunger - 1);
    }

    player.userData.hungerExhaustion = exhaustion;
}

function updateSurvivalVitals(
    player,
    delta,
    horizontalDistance,
    sprinting,
    jumped
) {
    const maxHunger = Math.max(1, Number(player.userData.maxHunger) || MAX_HUNGER);

    if (player.userData.gameMode === 'creative') {
        player.userData.hunger = maxHunger;
        player.userData.saturation = Math.min(maxHunger, 5);
        player.userData.hungerExhaustion = 0;
        player.userData.regenTimer = 0;
        player.userData.starvationTimer = 0;
        return false;
    }

    if (!Number.isFinite(Number(player.userData.hunger))) {
        player.userData.hunger = maxHunger;
    }
    if (!Number.isFinite(Number(player.userData.saturation))) {
        player.userData.saturation = Math.min(maxHunger, 5);
    }

    const distance = Math.max(0, Number(horizontalDistance) || 0);
    if (distance > 0) {
        addHungerExhaustion(
            player,
            distance * (sprinting ? 0.03 : 0.006)
        );
    }
    if (jumped) {
        addHungerExhaustion(player, sprinting ? 0.18 : 0.08);
    }

    const hunger = Math.max(0, Number(player.userData.hunger) || 0);
    const maxHealth = Math.max(1, Number(player.userData.maxHealth) || MAX_HEALTH);
    const health = Math.max(0, Number(player.userData.health) || 0);

    if (hunger >= 18 && health < maxHealth) {
        player.userData.regenTimer = (Number(player.userData.regenTimer) || 0) + delta;
        if (player.userData.regenTimer >= REGEN_INTERVAL) {
            player.userData.regenTimer -= REGEN_INTERVAL;
            player.userData.health = Math.min(maxHealth, health + 1);
            addHungerExhaustion(player, 1.5);
        }
    }
    else {
        player.userData.regenTimer = 0;
    }

    if (hunger <= 0) {
        player.userData.starvationTimer = (Number(player.userData.starvationTimer) || 0) + delta;
        if (player.userData.starvationTimer >= STARVATION_INTERVAL) {
            player.userData.starvationTimer -= STARVATION_INTERVAL;
            return applyPlayerDamage(
                player,
                1,
                'starvation',
                { bypassArmor: true }
            );
        }
    }
    else {
        player.userData.starvationTimer = 0;
    }

    return false;
}

function applyFallDamage(
    player,
    fallDistance
) {

    if (
        player.userData.gameMode ===
            'creative' ||
        fallDistance <=
            SAFE_FALL_DISTANCE
    ) {

        return false;

    }

    const damage =
        Math.max(
            0,
            Math.floor(
                fallDistance -
                SAFE_FALL_DISTANCE
            )
        );

    if (damage <= 0) {
        return false;
    }

    return applyPlayerDamage(
        player,
        damage,
        'fall',
        {
            bypassArmor: true,
            fallDistance
        }
    );

}

function applyVoidDamage(
    player,
    delta
) {

    if (
        player.position.y >=
        VOID_DAMAGE_Y
    ) {

        player.userData.voidDamageTimer =
            0;

        return false;

    }

    let timer =
        Number(
            player.userData.voidDamageTimer
        ) || 0;

    timer +=
        Math.max(
            0,
            Number(delta) || 0
        );

    while (
        timer >=
        VOID_DAMAGE_INTERVAL
    ) {

        timer -=
            VOID_DAMAGE_INTERVAL;

        const died =
            applyPlayerDamage(
                player,
                VOID_DAMAGE_AMOUNT,
                'void',
                {
                    bypassArmor: true,
                    y: player.position.y,
                    voidY: VOID_DAMAGE_Y
                }
            );

        if (died) {
            player.userData.voidDamageTimer = 0;
            return true;
        }

    }

    player.userData.voidDamageTimer =
        timer;

    return false;

}

function readControlFlag(
    value
) {

    if (
        typeof value ===
        'function'
    ) {

        try {

            return Boolean(
                value()
            );

        }
        catch {

            return false;

        }

    }

    return Boolean(
        value
    );

}

function getSprintRequested(
    keys
) {

    return Boolean(

        readControlFlag(
            keys?.isSprinting
        ) ||

        keys?.sprint ||

        keys?.['control'] ||

        keys?.['ctrl']

    );

}

function getCrouchRequested(
    keys
) {

    return Boolean(

        readControlFlag(
            keys?.isCrouching
        ) ||

        keys?.crouch ||

        keys?.['c']

    );

}

function getLookPitch(
    keys,
    camera
) {

    if (
        typeof keys
            ?.getLookPitch ===
        'function'
    ) {

        const value =
            Number(
                keys.getLookPitch()
            );

        if (
            Number.isFinite(
                value
            )
        ) {

            return value;

        }

    }

    const stored =
        Number(
            keys?.lookPitch
        );

    if (
        Number.isFinite(
            stored
        )
    ) {

        return stored;

    }

    return (
        Number(
            camera
                ?.rotation
                ?.x
        ) ||
        0
    );

}

function updateEyeHeight(
    player,
    crouching,
    swimming,
    delta
) {

    const target =
        swimming
            ? player.userData
                .swimEyeHeight

            : crouching
                ? player.userData
                    .crouchEyeHeight

                : player.userData
                    .normalEyeHeight;

    const current =
        Number(
            player.userData
                .eyeHeight
        );

    const safeCurrent =
        Number.isFinite(
            current
        )
            ? current
            : target;

    player.userData
        .eyeHeight =
        THREE.MathUtils.lerp(

            safeCurrent,

            target,

            1 -
            Math.exp(
                -12 *
                delta
            )

        );

}

function applyPlayerFluidFlags(
    player,
    sample,
    moving = false
) {
    const feetInWater = Boolean(sample?.feetInWater);
    const bodyInWater = Boolean(sample?.bodyInWater);
    const eyesInWater = Boolean(sample?.eyesInWater);
    const feetInLava = Boolean(sample?.feetInLava);
    const bodyInLava = Boolean(sample?.bodyInLava);
    const eyesInLava = Boolean(sample?.eyesInLava);

    player.userData.feetInWater = feetInWater;
    player.userData.bodyInWater = bodyInWater;
    player.userData.eyesInWater = eyesInWater;
    player.userData.feetInLava = feetInLava;
    player.userData.bodyInLava = bodyInLava;
    player.userData.eyesInLava = eyesInLava;

    player.userData.isInWater = feetInWater || bodyInWater || eyesInWater;
    player.userData.isUnderwater = eyesInWater;
    player.userData.isSwimming = bodyInWater && Boolean(moving);
    player.userData.isInLava = feetInLava || bodyInLava || eyesInLava;

    const submergedLayers =
        Number(feetInWater) +
        Number(bodyInWater) +
        Number(eyesInWater);

    player.userData.waterSubmergedAmount = submergedLayers / 3;
}

function getGroundBlockType(
    player,
    blockMap
) {

    const halfWidth =
        0.3;

    const playerLeft =
        player.position.x -
        halfWidth;

    const playerRight =
        player.position.x +
        halfWidth;

    const playerFront =
        player.position.z -
        halfWidth;

    const playerBack =
        player.position.z +
        halfWidth;

    const centerX =
        Math.floor(
            player.position.x
        );

    const centerZ =
        Math.floor(
            player.position.z
        );

    const currentY =
        Math.floor(
            player.position.y
        );

    let highestGround =
        -Infinity;

    let groundBlock =
        null;

    for (
        let x =
            centerX -
            1;

        x <=
            centerX +
            1;

        x++
    ) {

        for (
            let z =
                centerZ -
                1;

            z <=
                centerZ +
                1;

            z++
        ) {

            for (
                let y =
                    currentY -
                    2;

                y <=
                    currentY +
                    1;

                y++
            ) {

                const block =
                    blockMap.get(
                        `${x},${y},${z}`
                    );

                if (
                    !block ||
                    !isBlockSolid(
                        block
                            .userData
                            ?.blockType
                    )
                ) {

                    continue;

                }

                const blockLeft =
                    block.position.x -
                    0.5;

                const blockRight =
                    block.position.x +
                    0.5;

                const blockFront =
                    block.position.z -
                    0.5;

                const blockBack =
                    block.position.z +
                    0.5;

                const insideX =
                    playerRight >
                        blockLeft &&
                    playerLeft <
                        blockRight;

                const insideZ =
                    playerBack >
                        blockFront &&
                    playerFront <
                        blockBack;

                if (
                    !insideX ||
                    !insideZ
                ) {

                    continue;

                }

                const collisionBounds =
                    getBlockCollisionBounds(
                        block.userData
                            ?.blockType
                    );

                const blockTop =
                    block.position.y +
                    collisionBounds.maxY;

                if (
                    blockTop <=
                        player.position.y +
                        0.15 &&
                    blockTop >
                        highestGround
                ) {

                    highestGround =
                        blockTop;

                    groundBlock =
                        block;

                }

            }

        }

    }

    return (
        groundBlock
            ?.userData
            ?.blockType ||
        'grass_block'
    );

}

export function createPlayer(
    camera
) {

    const player =
        new THREE.Object3D();

    camera.position.set(
        0,
        1.6,
        0
    );

    player.add(
        camera
    );

    player.position.set(
        0,
        5,
        5
    );

    player.userData
        .velocityY =
        0;

    player.userData
        .maxHealth =
        MAX_HEALTH;

    player.userData
        .health =
        MAX_HEALTH;

    player.userData.maxHunger = MAX_HUNGER;
    player.userData.hunger = MAX_HUNGER;
    player.userData.saturation = 5;
    player.userData.hungerExhaustion = 0;
    player.userData.regenTimer = 0;
    player.userData.starvationTimer = 0;

    player.userData
        .fallPeakY =
        player.position.y;

    player.userData
        .voidDamageTimer =
        0;

    player.userData.isDead = false;
    player.userData.knockbackX = 0;
    player.userData.knockbackZ = 0;
    player.userData.lastSafePosition = player.position.clone();

    player.userData
        .isGrounded =
        true;

    player.userData
        .wasGrounded =
        true;

    player.userData
        .isCrouching =
        false;

    player.userData
        .isMoving =
        false;

    player.userData
        .isSprinting =
        false;

    player.userData
        .creativeFlying =
        false;

    player.userData
        .isInWater =
        false;

    player.userData
        .isUnderwater =
        false;

    player.userData
        .isSwimming =
        false;

    player.userData
        .waterSubmergedAmount =
        0;

    player.userData
        .normalEyeHeight =
        1.6;

    player.userData
        .crouchEyeHeight =
        1.25;

    player.userData
        .swimEyeHeight =
        0.40;

    player.userData
        .eyeHeight =
        1.6;

    player.userData
        .stepTimer =
        0;

    player.userData
        .waterSwimTimer =
        0;

    player.userData
        .waterVelocity =
        new THREE.Vector3();

    player.userData.feetInWater = false;
    player.userData.bodyInWater = false;
    player.userData.eyesInWater = false;
    player.userData.feetInLava = false;
    player.userData.bodyInLava = false;
    player.userData.eyesInLava = false;
    player.userData.isInLava = false;
    player.userData.maxOxygen = 300;
    player.userData.oxygen = 300;
    player.userData.drownDamageTimer = 0;
    player.userData.lavaDamageTimer = 0;
    player.userData.isOnFire = false;

    return player;

}

export function updatePlayer(
    player,
    camera,
    keys,
    delta,
    paused,
    blocks,
    blockMap
) {

    void blocks;

    if (
        paused ||
        !blockMap ||
        player.userData.isDead
    ) {

        return;

    }

    if (
        player.position.y <
        WORLD_FLOOR_RECOVERY_Y
    ) {
        const fallback =
            player.userData.lastSafePosition?.isVector3
                ? player.userData.lastSafePosition
                : player.userData.spawnPoint;

        if (fallback?.isVector3) {
            player.position.copy(fallback);
            player.position.y += 0.08;
            player.userData.velocityY = 0;
            player.userData.knockbackX = 0;
            player.userData.knockbackZ = 0;
            player.userData.fallPeakY = player.position.y;
            player.userData.isGrounded = false;
            player.userData.wasGrounded = false;

            window.dispatchEvent(
                new CustomEvent(
                    'project-minecraft-world-floor-recovery'
                )
            );
        }

        return;
    }

    const dt =
        Math.min(
            Math.max(
                Number(delta) || 0,
                0
            ),
            0.05
        );

    const movementStartX = player.position.x;
    const movementStartZ = player.position.z;
    let jumpedThisFrame = false;

    let velocityY =
        Number(
            player.userData.velocityY
        ) || 0;

    let grounded =
        Boolean(
            player.userData.isGrounded
        );

    let crouching =
        Boolean(
            player.userData.isCrouching
        );

    const wasGrounded =
        Boolean(
            player.userData.wasGrounded
        );

    const crouchRequested =
        getCrouchRequested(keys);

    const sprintRequested =
        getSprintRequested(keys);

    const jumping =
        Boolean(keys?.[' ']);

    const creative =
        player.userData.gameMode ===
        'creative';

    if (creative) {
        player.userData.hunger = Number(player.userData.maxHunger) || MAX_HUNGER;
        player.userData.saturation = 5;
        player.userData.hungerExhaustion = 0;
        player.userData.regenTimer = 0;
        player.userData.starvationTimer = 0;
    }

    if (
        creative &&
        keys?.toggleFlight
    ) {

        player.userData.creativeFlying =
            !Boolean(
                player.userData.creativeFlying
            );

        keys.toggleFlight =
            false;

        velocityY =
            0;

        grounded =
            false;

    }
    else if (
        keys?.toggleFlight
    ) {

        keys.toggleFlight =
            false;

    }

    if (!creative) {
        player.userData.creativeFlying = false;
    }

    let forward = 0;
    let strafe = 0;

    if (keys['w']) forward += 1;
    if (keys['s']) forward -= 1;
    if (keys['d']) strafe += 1;
    if (keys['a']) strafe -= 1;

    moveDirection.set(
        strafe,
        0,
        -forward
    );

    const hasMoveInput =
        moveDirection.lengthSq() >
        0.0001;

    if (
        moveDirection.lengthSq() >
        1
    ) {

        moveDirection.normalize();

    }

    moveDirection.applyAxisAngle(
        upAxis,
        player.rotation.y
    );

    const fluidBefore =
        samplePlayerFluidVolumes(
            player,
            blockMap
        );

    const activeFluidBefore =
        fluidBefore.body ||
        fluidBefore.feet ||
        fluidBefore.eyes ||
        null;

    const inFluidBefore =
        Boolean(activeFluidBefore);

    const hasElytra =
        player.userData.equipment?.chest === 'elytra';

    let gliding =
        Boolean(player.userData.isGliding);

    if (
        !creative &&
        hasElytra &&
        !grounded &&
        !inFluidBefore &&
        jumping &&
        velocityY < -0.15
    ) {
        gliding = true;
    }

    if (
        creative ||
        !hasElytra ||
        grounded ||
        inFluidBefore
    ) {
        gliding = false;
    }

    player.userData.isGliding = gliding;

    if (
        creative &&
        player.userData.creativeFlying
    ) {

        const creativeSpeed =
            sprintRequested
                ? 12
                : 8;

        movement.x =
            moveDirection.x *
            creativeSpeed *
            dt;

        movement.z =
            moveDirection.z *
            creativeSpeed *
            dt;

        moveWithCollision(
            player,
            movement,
            blockMap,
            PLAYER_HEIGHT
        );

        let vertical = 0;

        if (jumping) {
            vertical += creativeSpeed * dt;
        }

        if (crouchRequested) {
            vertical -= creativeSpeed * dt;
        }

        if (vertical !== 0) {
            moveVerticallyWithCollision(
                player,
                vertical,
                blockMap,
                PLAYER_HEIGHT
            );
        }

        player.userData.velocityY = 0;
        player.userData.isGrounded = false;
        player.userData.wasGrounded = false;
        player.userData.isCrouching = false;
        player.userData.isMoving = hasMoveInput || vertical !== 0;
        player.userData.isSprinting = sprintRequested && forward > 0;
        const fluidAfterFlight =
            samplePlayerFluidVolumes(
                player,
                blockMap
            );

        applyPlayerFluidFlags(
            player,
            fluidAfterFlight,
            hasMoveInput || vertical !== 0
        );

        updatePlayerFluidVitals(
            player,
            fluidAfterFlight,
            dt,
            applyPlayerDamage
        );

        player.userData.fallPeakY = player.position.y;

        updateEyeHeight(
            player,
            false,
            false,
            dt
        );

        if (
            applyVoidDamage(
                player,
                dt
            )
        ) {
            return;
        }

        return;

    }

    let sprinting =
        sprintRequested &&
        forward > 0 &&
        !crouchRequested &&
        !inFluidBefore &&
        !gliding;

    if (
        crouching &&
        !crouchRequested
    ) {

        if (
            canStand(
                player,
                blockMap,
                PLAYER_HEIGHT
            )
        ) {

            crouching = false;

        }

    }
    else if (crouchRequested) {
        crouching = true;
    }

    if (crouching) {
        sprinting = false;
    }

    const swimmingBefore =
        Boolean(
            fluidBefore.bodyInWater &&
            (hasMoveInput || jumping)
        );

    if (inFluidBefore) {
        crouching = false;
        sprinting = false;
        gliding = false;
        player.userData.isGliding = false;
    }

    if (gliding) {
        crouching = false;
        sprinting = false;
    }

    updateEyeHeight(
        player,
        crouching,
        swimmingBefore || gliding,
        dt
    );

    const collisionHeight =
        crouching
            ? CROUCH_HEIGHT
            : PLAYER_HEIGHT;

    let speed = WALK_SPEED;

    if (crouching) {
        speed = CROUCH_SPEED;
    }
    else if (sprinting) {
        speed = RUN_SPEED;
    }

    if (activeFluidBefore?.definition) {
        speed = Math.min(
            speed,
            activeFluidBefore.definition.horizontalSpeed
        );
    }

    let movementX =
        moveDirection.x * speed * dt;

    let movementZ =
        moveDirection.z * speed * dt;

    if (gliding) {
        camera.getWorldDirection(glideDirection);

        const horizontalLength =
            Math.hypot(
                glideDirection.x,
                glideDirection.z
            ) || 1;

        const boostTimer =
            Math.max(
                0,
                Number(player.userData.elytraBoostTimer) || 0
            );

        const glideSpeed =
            8.6 +
            Math.min(1.6, boostTimer) * 6.2;

        movementX =
            (glideDirection.x / horizontalLength) *
            glideSpeed *
            dt;

        movementZ =
            (glideDirection.z / horizontalLength) *
            glideSpeed *
            dt;

        // Keep a little steering authority while gliding without allowing
        // ground-like strafing in mid-air.
        movementX += moveDirection.x * 1.35 * dt;
        movementZ += moveDirection.z * 1.35 * dt;
    }

    const knockbackX =
        Number(player.userData.knockbackX) || 0;

    const knockbackZ =
        Number(player.userData.knockbackZ) || 0;

    movementX += knockbackX * dt;
    movementZ += knockbackZ * dt;

    const knockbackDamping =
        Math.exp(
            -KNOCKBACK_DECAY * dt
        );

    player.userData.knockbackX =
        Math.abs(knockbackX) < 0.035
            ? 0
            : knockbackX * knockbackDamping;

    player.userData.knockbackZ =
        Math.abs(knockbackZ) < 0.035
            ? 0
            : knockbackZ * knockbackDamping;

    if (
        crouching &&
        grounded &&
        (
            movementX !== 0 ||
            movementZ !== 0
        )
    ) {

        const hasGround =
            hasGroundAt(
                player,
                blockMap,
                player.position.x + movementX,
                player.position.z + movementZ
            );

        if (!hasGround) {
            movementX = 0;
            movementZ = 0;
        }

    }

    movement.x = movementX;
    movement.z = movementZ;

    moveWithCollision(
        player,
        movement,
        blockMap,
        collisionHeight
    );

    if (
        jumping &&
        grounded &&
        !crouching &&
        !inFluidBefore &&
        !gliding
    ) {

        velocityY = JUMP_FORCE;
        grounded = false;
        jumpedThisFrame = true;

        playBlockSound(
            getGroundBlockType(
                player,
                blockMap
            ),
            'step',
            {
                volume: 0.45,
                pitch: 1.08
            }
        );

    }

    const oldY =
        player.position.y;

    if (activeFluidBefore?.definition) {
        const fluid = activeFluidBefore.definition;

        velocityY -=
            GRAVITY *
            fluid.gravityScale *
            dt;

        velocityY +=
            fluid.buoyancy *
            dt;

        if (jumping) {
            velocityY +=
                fluid.riseAcceleration *
                dt;
        }

        if (crouchRequested) {
            velocityY -=
                fluid.sinkAcceleration *
                dt;
        }

        velocityY *=
            Math.exp(
                -fluid.drag * dt
            );
    }
    else if (gliding) {
        camera.getWorldDirection(glideDirection);

        const boostTimer =
            Math.max(
                0,
                Number(player.userData.elytraBoostTimer) || 0
            );

        const targetVertical =
            THREE.MathUtils.clamp(
                -1.55 + glideDirection.y * 3.6,
                -5.2,
                1.35
            );

        velocityY +=
            (targetVertical - velocityY) *
            (1 - Math.exp(-2.7 * dt));

        if (boostTimer > 0) {
            velocityY +=
                glideDirection.y *
                4.2 *
                dt;

            player.userData.elytraBoostTimer =
                Math.max(
                    0,
                    boostTimer - dt
                );
        }

        // Elytra flight should never accumulate normal fall damage.
        player.userData.fallPeakY =
            player.position.y;
    }
    else {
        velocityY -=
            GRAVITY * dt;

        player.userData.elytraBoostTimer =
            Math.max(
                0,
                (Number(player.userData.elytraBoostTimer) || 0) - dt
            );
    }

    const verticalCollision =
        moveVerticallyWithCollision(
            player,
            velocityY * dt,
            blockMap,
            collisionHeight
        );

    if (
        verticalCollision.ceiling &&
        velocityY > 0
    ) {
        velocityY = 0;
    }

    grounded =
        verticalCollision.grounded;

    if (grounded && gliding) {
        gliding = false;
        player.userData.isGliding = false;
        player.userData.elytraBoostTimer = 0;
    }

    if (
        grounded &&
        velocityY < 0
    ) {
        velocityY = 0;
    }

    if (!grounded) {

        const previousPeak =
            Number(
                player.userData.fallPeakY
            );

        const startingPeak =
            Number.isFinite(previousPeak) &&
            !wasGrounded
                ? previousPeak
                : oldY;

        player.userData.fallPeakY =
            Math.max(
                startingPeak,
                oldY,
                player.position.y
            );

    }

    if (
        !wasGrounded &&
        grounded &&
        !inFluidBefore &&
        !gliding
    ) {

        const fallPeakY =
            Number(
                player.userData.fallPeakY
            );

        const fallDistance =
            Number.isFinite(fallPeakY)
                ? Math.max(
                    0,
                    fallPeakY -
                        player.position.y
                )
                : 0;

        player.userData.fallPeakY =
            player.position.y;

        if (
            applyFallDamage(
                player,
                fallDistance
            )
        ) {

            return;

        }

        playBlockSound(
            getGroundBlockType(
                player,
                blockMap
            ),
            'step',
            {
                volume: 0.85,
                pitch: 0.9
            }
        );

    }

    if (grounded || inFluidBefore) {
        player.userData.fallPeakY =
            player.position.y;
    }

    if (
        applyVoidDamage(
            player,
            dt
        )
    ) {
        return;
    }

    if (
        grounded &&
        hasMoveInput &&
        !inFluidBefore
    ) {

        const stepInterval =
            crouching
                ? 0.55
                : sprinting
                    ? 0.28
                    : 0.42;

        player.userData.stepTimer -= dt;

        if (
            player.userData.stepTimer <=
            0
        ) {

            playBlockSound(
                getGroundBlockType(
                    player,
                    blockMap
                ),
                'step',
                {
                    volume:
                        crouching
                            ? 0.45
                            : 0.7
                }
            );

            player.userData.stepTimer =
                stepInterval;

        }

    }
    else {
        player.userData.stepTimer = 0;
    }

    player.userData.velocityY = velocityY;
    player.userData.isGrounded = grounded;
    player.userData.wasGrounded = grounded;
    player.userData.isCrouching = crouching;
    player.userData.isMoving =
        gliding ||
        hasMoveInput ||
        Math.hypot(
            Number(player.userData.knockbackX) || 0,
            Number(player.userData.knockbackZ) || 0
        ) > 0.05;
    player.userData.isSprinting = sprinting;

    if (
        grounded &&
        player.position.y > WORLD_MIN_Y + 1
    ) {
        if (!player.userData.lastSafePosition?.isVector3) {
            player.userData.lastSafePosition = new THREE.Vector3();
        }
        player.userData.lastSafePosition.copy(player.position);
    }

    const horizontalDistance = Math.hypot(
        player.position.x - movementStartX,
        player.position.z - movementStartZ
    );

    if (
        updateSurvivalVitals(
            player,
            dt,
            horizontalDistance,
            sprinting,
            jumpedThisFrame
        )
    ) {
        return;
    }

    const fluidAfter =
        samplePlayerFluidVolumes(
            player,
            blockMap
        );

    applyPlayerFluidFlags(
        player,
        fluidAfter,
        hasMoveInput || jumping
    );

    updatePlayerFluidVitals(
        player,
        fluidAfter,
        dt,
        applyPlayerDamage
    );

}
