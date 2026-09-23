import {
    isBlockSolid
} from '../blocks/block_properties.js';

import {
    getBlockCollisionBounds
} from '../blocks/block_models.js';

const PLAYER_WIDTH = 0.6;
const PLAYER_HEIGHT = 1.8;
const CROUCH_HEIGHT = 1.2;

const COLLISION_MARGIN = 0.001;
const GROUND_SNAP_DISTANCE = 0.15;

function getBlockKey(x, y, z) {
    return `${x},${y},${z}`;
}

function getWorldBlockBounds(block) {
    const local =
        getBlockCollisionBounds(
            block?.userData?.blockType
        );

    return {
        minX: block.position.x + local.minX,
        maxX: block.position.x + local.maxX,
        minY: block.position.y + local.minY,
        maxY: block.position.y + local.maxY,
        minZ: block.position.z + local.minZ,
        maxZ: block.position.z + local.maxZ
    };
}

function overlaps(minA, maxA, minB, maxB) {
    return maxA > minB + COLLISION_MARGIN &&
        minA < maxB - COLLISION_MARGIN;
}

function forEachSolidBlock(
    blockMap,
    minX,
    maxX,
    minY,
    maxY,
    minZ,
    maxZ,
    callback
) {
    const startX = Math.floor(minX - 0.5) - 1;
    const endX = Math.floor(maxX + 0.5) + 1;
    const startY = Math.floor(minY - 0.5) - 1;
    const endY = Math.floor(maxY + 0.5) + 1;
    const startZ = Math.floor(minZ - 0.5) - 1;
    const endZ = Math.floor(maxZ + 0.5) + 1;

    for (let x = startX; x <= endX; x++) {
        for (let y = startY; y <= endY; y++) {
            for (let z = startZ; z <= endZ; z++) {
                const block =
                    blockMap.get(
                        getBlockKey(x, y, z)
                    );

                if (
                    !block ||
                    !isBlockSolid(
                        block.userData?.blockType
                    )
                ) {
                    continue;
                }

                if (callback(block, getWorldBlockBounds(block)) === false) {
                    return false;
                }
            }
        }
    }

    return true;
}

function resolveHorizontalAxis(
    player,
    blockMap,
    playerHeight,
    axis,
    amount
) {
    if (!amount) return;

    const halfWidth = PLAYER_WIDTH / 2;
    const oldCoordinate = player.position[axis];
    const proposedCoordinate = oldCoordinate + amount;
    const otherAxis = axis === 'x' ? 'z' : 'x';
    const otherCoordinate = player.position[otherAxis];

    const oldMin = oldCoordinate - halfWidth;
    const oldMax = oldCoordinate + halfWidth;
    const proposedMin = proposedCoordinate - halfWidth;
    const proposedMax = proposedCoordinate + halfWidth;
    const otherMin = otherCoordinate - halfWidth;
    const otherMax = otherCoordinate + halfWidth;
    const playerBottom = player.position.y + 0.02;
    const playerTop = player.position.y + playerHeight - 0.02;

    let resolved = proposedCoordinate;

    const sweepMinX = axis === 'x'
        ? Math.min(oldMin, proposedMin)
        : otherMin;
    const sweepMaxX = axis === 'x'
        ? Math.max(oldMax, proposedMax)
        : otherMax;
    const sweepMinZ = axis === 'z'
        ? Math.min(oldMin, proposedMin)
        : otherMin;
    const sweepMaxZ = axis === 'z'
        ? Math.max(oldMax, proposedMax)
        : otherMax;

    forEachSolidBlock(
        blockMap,
        sweepMinX,
        sweepMaxX,
        playerBottom,
        playerTop,
        sweepMinZ,
        sweepMaxZ,
        (_block, bounds) => {
            if (
                !overlaps(
                    playerBottom,
                    playerTop,
                    bounds.minY,
                    bounds.maxY
                )
            ) {
                return;
            }

            const boundsOtherMin =
                otherAxis === 'x'
                    ? bounds.minX
                    : bounds.minZ;
            const boundsOtherMax =
                otherAxis === 'x'
                    ? bounds.maxX
                    : bounds.maxZ;

            if (
                !overlaps(
                    otherMin,
                    otherMax,
                    boundsOtherMin,
                    boundsOtherMax
                )
            ) {
                return;
            }

            const obstacleMin =
                axis === 'x'
                    ? bounds.minX
                    : bounds.minZ;
            const obstacleMax =
                axis === 'x'
                    ? bounds.maxX
                    : bounds.maxZ;

            if (amount > 0) {
                const crossed =
                    obstacleMin >= oldMax - COLLISION_MARGIN &&
                    obstacleMin <= proposedMax + COLLISION_MARGIN;

                const targetOverlap =
                    proposedMax > obstacleMin &&
                    proposedMin < obstacleMax;

                if (crossed || targetOverlap) {
                    resolved = Math.min(
                        resolved,
                        obstacleMin - halfWidth - COLLISION_MARGIN
                    );
                }
            }
            else {
                const crossed =
                    obstacleMax <= oldMin + COLLISION_MARGIN &&
                    obstacleMax >= proposedMin - COLLISION_MARGIN;

                const targetOverlap =
                    proposedMax > obstacleMin &&
                    proposedMin < obstacleMax;

                if (crossed || targetOverlap) {
                    resolved = Math.max(
                        resolved,
                        obstacleMax + halfWidth + COLLISION_MARGIN
                    );
                }
            }
        }
    );

    player.position[axis] = resolved;
}

export function moveWithCollision(
    player,
    movement,
    blockMap,
    playerHeight = PLAYER_HEIGHT
) {
    resolveHorizontalAxis(
        player,
        blockMap,
        playerHeight,
        'x',
        Number(movement?.x) || 0
    );

    resolveHorizontalAxis(
        player,
        blockMap,
        playerHeight,
        'z',
        Number(movement?.z) || 0
    );
}

/**
 * Sweeps the player's feet/head through the whole vertical segment for this
 * frame. This prevents high fall speeds from tunnelling through a block when
 * the final frame position has already passed below its top surface.
 */
export function moveVerticallyWithCollision(
    player,
    movementY,
    blockMap,
    playerHeight = PLAYER_HEIGHT
) {
    const amount = Number(movementY) || 0;
    const oldY = player.position.y;

    if (!amount) {
        return {
            y: oldY,
            collided: false,
            grounded: false,
            ceiling: false
        };
    }

    const targetY = oldY + amount;
    const halfWidth = PLAYER_WIDTH / 2;
    const playerMinX = player.position.x - halfWidth;
    const playerMaxX = player.position.x + halfWidth;
    const playerMinZ = player.position.z - halfWidth;
    const playerMaxZ = player.position.z + halfWidth;

    let resolvedY = targetY;
    let collided = false;
    let grounded = false;
    let ceiling = false;

    if (amount < 0) {
        let highestFloor = -Infinity;

        forEachSolidBlock(
            blockMap,
            playerMinX,
            playerMaxX,
            targetY,
            oldY,
            playerMinZ,
            playerMaxZ,
            (_block, bounds) => {
                if (
                    !overlaps(playerMinX, playerMaxX, bounds.minX, bounds.maxX) ||
                    !overlaps(playerMinZ, playerMaxZ, bounds.minZ, bounds.maxZ)
                ) {
                    return;
                }

                const top = bounds.maxY;

                if (
                    top <= oldY + COLLISION_MARGIN &&
                    top >= targetY - COLLISION_MARGIN
                ) {
                    highestFloor = Math.max(highestFloor, top);
                }
            }
        );

        if (highestFloor !== -Infinity) {
            resolvedY = highestFloor;
            collided = true;
            grounded = true;
        }
    }
    else {
        const oldTop = oldY + playerHeight;
        const targetTop = targetY + playerHeight;
        let lowestCeiling = Infinity;

        forEachSolidBlock(
            blockMap,
            playerMinX,
            playerMaxX,
            oldTop,
            targetTop,
            playerMinZ,
            playerMaxZ,
            (_block, bounds) => {
                if (
                    !overlaps(playerMinX, playerMaxX, bounds.minX, bounds.maxX) ||
                    !overlaps(playerMinZ, playerMaxZ, bounds.minZ, bounds.maxZ)
                ) {
                    return;
                }

                const bottom = bounds.minY;

                if (
                    bottom >= oldTop - COLLISION_MARGIN &&
                    bottom <= targetTop + COLLISION_MARGIN
                ) {
                    lowestCeiling = Math.min(lowestCeiling, bottom);
                }
            }
        );

        if (lowestCeiling !== Infinity) {
            resolvedY =
                lowestCeiling -
                playerHeight -
                COLLISION_MARGIN;
            collided = true;
            ceiling = true;
        }
    }

    player.position.y = resolvedY;

    return {
        y: resolvedY,
        collided,
        grounded,
        ceiling
    };
}

export function checkCeilingCollision(
    player,
    blockMap,
    oldY,
    newY,
    playerHeight
) {
    if (newY <= oldY) return null;

    const halfWidth = PLAYER_WIDTH / 2;
    const playerMinX = player.position.x - halfWidth;
    const playerMaxX = player.position.x + halfWidth;
    const playerMinZ = player.position.z - halfWidth;
    const playerMaxZ = player.position.z + halfWidth;
    const oldTop = oldY + playerHeight;
    const newTop = newY + playerHeight;
    let closestCeiling = Infinity;

    forEachSolidBlock(
        blockMap,
        playerMinX,
        playerMaxX,
        oldTop,
        newTop,
        playerMinZ,
        playerMaxZ,
        (_block, bounds) => {
            if (
                !overlaps(playerMinX, playerMaxX, bounds.minX, bounds.maxX) ||
                !overlaps(playerMinZ, playerMaxZ, bounds.minZ, bounds.maxZ)
            ) {
                return;
            }

            if (
                bounds.minY >= oldTop - COLLISION_MARGIN &&
                bounds.minY <= newTop + COLLISION_MARGIN
            ) {
                closestCeiling = Math.min(
                    closestCeiling,
                    bounds.minY
                );
            }
        }
    );

    return closestCeiling === Infinity
        ? null
        : closestCeiling;
}

export function canStand(
    player,
    blockMap
) {
    const halfWidth = PLAYER_WIDTH / 2;
    const playerMinX = player.position.x - halfWidth;
    const playerMaxX = player.position.x + halfWidth;
    const playerMinZ = player.position.z - halfWidth;
    const playerMaxZ = player.position.z + halfWidth;
    const playerBottom = player.position.y + COLLISION_MARGIN;
    const standingTop = player.position.y + PLAYER_HEIGHT - COLLISION_MARGIN;
    let clear = true;

    forEachSolidBlock(
        blockMap,
        playerMinX,
        playerMaxX,
        playerBottom,
        standingTop,
        playerMinZ,
        playerMaxZ,
        (_block, bounds) => {
            if (
                overlaps(playerMinX, playerMaxX, bounds.minX, bounds.maxX) &&
                overlaps(playerMinZ, playerMaxZ, bounds.minZ, bounds.maxZ) &&
                overlaps(playerBottom, standingTop, bounds.minY, bounds.maxY)
            ) {
                clear = false;
                return false;
            }
        }
    );

    return clear;
}

export function hasGroundAt(
    player,
    blockMap,
    x,
    z
) {
    const halfWidth = PLAYER_WIDTH / 2;
    const playerMinX = x - halfWidth;
    const playerMaxX = x + halfWidth;
    const playerMinZ = z - halfWidth;
    const playerMaxZ = z + halfWidth;
    const feetY = player.position.y;
    let found = false;

    forEachSolidBlock(
        blockMap,
        playerMinX,
        playerMaxX,
        feetY - GROUND_SNAP_DISTANCE - 1,
        feetY + GROUND_SNAP_DISTANCE + 1,
        playerMinZ,
        playerMaxZ,
        (_block, bounds) => {
            if (
                overlaps(playerMinX, playerMaxX, bounds.minX, bounds.maxX) &&
                overlaps(playerMinZ, playerMaxZ, bounds.minZ, bounds.maxZ) &&
                Math.abs(bounds.maxY - feetY) <= GROUND_SNAP_DISTANCE
            ) {
                found = true;
                return false;
            }
        }
    );

    return found;
}

export function getGroundHeight(
    player,
    blockMap
) {
    const halfWidth = PLAYER_WIDTH / 2;
    const playerMinX = player.position.x - halfWidth;
    const playerMaxX = player.position.x + halfWidth;
    const playerMinZ = player.position.z - halfWidth;
    const playerMaxZ = player.position.z + halfWidth;
    const feetY = player.position.y;
    let highestGround = -Infinity;

    forEachSolidBlock(
        blockMap,
        playerMinX,
        playerMaxX,
        feetY - 2,
        feetY + 1,
        playerMinZ,
        playerMaxZ,
        (_block, bounds) => {
            if (
                !overlaps(playerMinX, playerMaxX, bounds.minX, bounds.maxX) ||
                !overlaps(playerMinZ, playerMaxZ, bounds.minZ, bounds.maxZ)
            ) {
                return;
            }

            if (
                bounds.maxY <= feetY + 0.6
            ) {
                highestGround = Math.max(
                    highestGround,
                    bounds.maxY
                );
            }
        }
    );

    return highestGround;
}

export {
    PLAYER_WIDTH,
    PLAYER_HEIGHT,
    CROUCH_HEIGHT
};
