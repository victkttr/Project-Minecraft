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
    getBlockCollisionBounds
} from '../blocks/block_models.js';

import {
    WORLD_MIN_Y
} from '../world/biomes.js';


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

const SAFE_FALL_DISTANCE =
    3;

// Java Edition: void damage starts 64 blocks below the world's minimum Y.
const VOID_DAMAGE_Y =
    WORLD_MIN_Y - 64;

const VOID_DAMAGE_INTERVAL =
    0.5;

const VOID_DAMAGE_AMOUNT =
    4;


const moveDirection =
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

function respawnPlayer(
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

    const damage =
        Math.max(
            0,
            Math.floor(
                Number(amount) || 0
            )
        );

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
        respawnPlayer(player);
        return true;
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
            currentHealth -
                damage
        );

    window.dispatchEvent(
        new CustomEvent(
            'project-minecraft-player-damage',
            {
                detail: {
                    cause:
                        'fall',
                    damage,
                    fallDistance,
                    health:
                        player.userData.health,
                    maxHealth
                }
            }
        )
    );

    if (
        player.userData.health <=
        0
    ) {

        respawnPlayer(
            player
        );

        return true;

    }

    return false;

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

    const maxHealth =
        Number(
            player.userData.maxHealth
        ) ||
        MAX_HEALTH;

    let health =
        Number.isFinite(
            Number(
                player.userData.health
            )
        )
            ? Number(
                player.userData.health
            )
            : maxHealth;

    while (
        timer >=
        VOID_DAMAGE_INTERVAL
    ) {

        timer -=
            VOID_DAMAGE_INTERVAL;

        health =
            Math.max(
                0,
                health -
                    VOID_DAMAGE_AMOUNT
            );

        player.userData.health =
            health;

        window.dispatchEvent(
            new CustomEvent(
                'project-minecraft-player-damage',
                {
                    detail: {
                        cause:
                            'void',
                        damage:
                            VOID_DAMAGE_AMOUNT,
                        health,
                        maxHealth,
                        y:
                            player.position.y,
                        voidY:
                            VOID_DAMAGE_Y
                    }
                }
            )
        );

        if (health <= 0) {

            player.userData.voidDamageTimer =
                0;

            respawnPlayer(
                player
            );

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

    player.userData
        .fallPeakY =
        player.position.y;

    player.userData
        .voidDamageTimer =
        0;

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
        !blockMap
    ) {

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
        player.userData.isInWater = false;
        player.userData.isUnderwater = false;
        player.userData.isSwimming = false;
        player.userData.waterSubmergedAmount = 0;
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
        !crouchRequested;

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

    updateEyeHeight(
        player,
        crouching,
        false,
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

    let movementX =
        moveDirection.x * speed * dt;

    let movementZ =
        moveDirection.z * speed * dt;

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
        !crouching
    ) {

        velocityY = JUMP_FORCE;
        grounded = false;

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

    velocityY -=
        GRAVITY * dt;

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
        grounded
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

    if (grounded) {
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
        hasMoveInput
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
    player.userData.isMoving = hasMoveInput;
    player.userData.isSprinting = sprinting;
    player.userData.isInWater = false;
    player.userData.isUnderwater = false;
    player.userData.isSwimming = false;
    player.userData.waterSubmergedAmount = 0;

}
