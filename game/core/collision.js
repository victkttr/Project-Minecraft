import {
    isBlockSolid
} from '../blocks/block_properties.js';

const PLAYER_WIDTH = 0.6;
const PLAYER_HEIGHT = 1.8;
const CROUCH_HEIGHT = 1.2;

const COLLISION_MARGIN = 0.01;

function getBlockKey(
    x,
    y,
    z
) {
    return `${x},${y},${z}`;
}

function checkHorizontalCollision(
    player,
    blockMap,
    playerHeight
) {
    const halfWidth =
        PLAYER_WIDTH / 2;

    const playerLeft =
        player.position.x -
        halfWidth;

    const playerRight =
        player.position.x +
        halfWidth;

    const playerBottom =
        player.position.y +
        0.05;

    const playerTop =
        player.position.y +
        playerHeight -
        0.05;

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

    const centerY =
        Math.floor(
            player.position.y
        );

    const centerZ =
        Math.floor(
            player.position.z
        );

    for (
        let x = centerX - 1;
        x <= centerX + 1;
        x++
    ) {
        for (
            let y = centerY - 2;
            y <= centerY + 3;
            y++
        ) {
            for (
                let z = centerZ - 1;
                z <= centerZ + 1;
                z++
            ) {
                const block =
                    blockMap.get(
                        getBlockKey(
                            x,
                            y,
                            z
                        )
                    );

                if (
                    !block ||
                    !isBlockSolid(
                        block.userData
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

                const blockBottom =
                    block.position.y -
                    0.5;

                const blockTop =
                    block.position.y +
                    0.5;

                const blockFront =
                    block.position.z -
                    0.5;

                const blockBack =
                    block.position.z +
                    0.5;

                if (
                    blockTop <=
                        playerBottom ||
                    blockBottom >=
                        playerTop
                ) {
                    continue;
                }

                if (
                    playerRight >
                        blockLeft &&
                    playerLeft <
                        blockRight &&
                    playerBack >
                        blockFront &&
                    playerFront <
                        blockBack
                ) {
                    return block;
                }
            }
        }
    }

    return null;
}

export function moveWithCollision(
    player,
    movement,
    blockMap,
    playerHeight = PLAYER_HEIGHT
) {
    player.position.x +=
        movement.x;

    let collision =
        checkHorizontalCollision(
            player,
            blockMap,
            playerHeight
        );

    if (collision) {
        if (
            movement.x >
            0
        ) {
            const blockLeft =
                collision.position.x -
                0.5;

            player.position.x =
                blockLeft -
                PLAYER_WIDTH /
                    2 -
                COLLISION_MARGIN;
        }

        if (
            movement.x <
            0
        ) {
            const blockRight =
                collision.position.x +
                0.5;

            player.position.x =
                blockRight +
                PLAYER_WIDTH /
                    2 +
                COLLISION_MARGIN;
        }
    }

    player.position.z +=
        movement.z;

    collision =
        checkHorizontalCollision(
            player,
            blockMap,
            playerHeight
        );

    if (collision) {
        if (
            movement.z >
            0
        ) {
            const blockFront =
                collision.position.z -
                0.5;

            player.position.z =
                blockFront -
                PLAYER_WIDTH /
                    2 -
                COLLISION_MARGIN;
        }

        if (
            movement.z <
            0
        ) {
            const blockBack =
                collision.position.z +
                0.5;

            player.position.z =
                blockBack +
                PLAYER_WIDTH /
                    2 +
                COLLISION_MARGIN;
        }
    }
}

export function checkCeilingCollision(
    player,
    blockMap,
    oldY,
    newY,
    playerHeight
) {
    if (
        newY <=
        oldY
    ) {
        return null;
    }

    const halfWidth =
        PLAYER_WIDTH /
        2;

    const oldTop =
        oldY +
        playerHeight;

    const newTop =
        newY +
        playerHeight;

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

    const centerY =
        Math.floor(
            newTop
        );

    const centerZ =
        Math.floor(
            player.position.z
        );

    let closestCeiling =
        Infinity;

    for (
        let x = centerX - 1;
        x <= centerX + 1;
        x++
    ) {
        for (
            let y = centerY - 1;
            y <= centerY + 2;
            y++
        ) {
            for (
                let z = centerZ - 1;
                z <= centerZ + 1;
                z++
            ) {
                const block =
                    blockMap.get(
                        getBlockKey(
                            x,
                            y,
                            z
                        )
                    );

                if (
                    !block ||
                    !isBlockSolid(
                        block.userData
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

                const overlapsX =
                    playerRight >
                        blockLeft &&
                    playerLeft <
                        blockRight;

                const overlapsZ =
                    playerBack >
                        blockFront &&
                    playerFront <
                        blockBack;

                if (
                    !overlapsX ||
                    !overlapsZ
                ) {
                    continue;
                }

                const blockBottom =
                    block.position.y -
                    0.5;

                if (
                    blockBottom >=
                        oldTop -
                            0.001 &&
                    blockBottom <=
                        newTop +
                            0.001
                ) {
                    closestCeiling =
                        Math.min(
                            closestCeiling,
                            blockBottom
                        );
                }
            }
        }
    }

    return (
        closestCeiling !==
        Infinity
    )
        ? closestCeiling
        : null;
}

export function canStand(
    player,
    blockMap
) {
    const halfWidth =
        PLAYER_WIDTH /
        2;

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

    const standingTop =
        player.position.y +
        PLAYER_HEIGHT;

    const centerX =
        Math.floor(
            player.position.x
        );

    const centerY =
        Math.floor(
            standingTop
        );

    const centerZ =
        Math.floor(
            player.position.z
        );

    for (
        let x = centerX - 1;
        x <= centerX + 1;
        x++
    ) {
        for (
            let y = centerY - 1;
            y <= centerY + 1;
            y++
        ) {
            for (
                let z = centerZ - 1;
                z <= centerZ + 1;
                z++
            ) {
                const block =
                    blockMap.get(
                        getBlockKey(
                            x,
                            y,
                            z
                        )
                    );

                if (
                    !block ||
                    !isBlockSolid(
                        block.userData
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

                const blockBottom =
                    block.position.y -
                    0.5;

                const blockTop =
                    block.position.y +
                    0.5;

                const blockFront =
                    block.position.z -
                    0.5;

                const blockBack =
                    block.position.z +
                    0.5;

                const overlapsX =
                    playerRight >
                        blockLeft &&
                    playerLeft <
                        blockRight;

                const overlapsZ =
                    playerBack >
                        blockFront &&
                    playerFront <
                        blockBack;

                if (
                    !overlapsX ||
                    !overlapsZ
                ) {
                    continue;
                }

                const overlapsY =
                    player.position.y <
                        blockTop &&
                    standingTop >
                        blockBottom;

                if (
                    overlapsY
                ) {
                    return false;
                }
            }
        }
    }

    return true;
}

export function hasGroundAt(
    player,
    blockMap,
    x,
    z
) {
    const halfWidth =
        PLAYER_WIDTH /
        2;

    const playerLeft =
        x -
        halfWidth;

    const playerRight =
        x +
        halfWidth;

    const playerFront =
        z -
        halfWidth;

    const playerBack =
        z +
        halfWidth;

    const centerX =
        Math.floor(x);

    const centerZ =
        Math.floor(z);

    const currentY =
        Math.floor(
            player.position.y
        );

    for (
        let blockX =
            centerX - 1;

        blockX <=
            centerX + 1;

        blockX++
    ) {
        for (
            let blockZ =
                centerZ - 1;

            blockZ <=
                centerZ + 1;

            blockZ++
        ) {
            for (
                let blockY =
                    currentY - 2;

                blockY <=
                    currentY + 1;

                blockY++
            ) {
                const block =
                    blockMap.get(
                        getBlockKey(
                            blockX,
                            blockY,
                            blockZ
                        )
                    );

                if (
                    !block ||
                    !isBlockSolid(
                        block.userData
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

                const overlapsX =
                    playerRight >
                        blockLeft &&
                    playerLeft <
                        blockRight;

                const overlapsZ =
                    playerBack >
                        blockFront &&
                    playerFront <
                        blockBack;

                if (
                    !overlapsX ||
                    !overlapsZ
                ) {
                    continue;
                }

                const blockTop =
                    block.position.y +
                    0.5;

                if (
                    Math.abs(
                        blockTop -
                        player.position.y
                    ) <
                    0.15
                ) {
                    return true;
                }
            }
        }
    }

    return false;
}

export function getGroundHeight(
    player,
    blockMap
) {
    const halfWidth =
        PLAYER_WIDTH /
        2;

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

    let highestGround =
        -Infinity;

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

    for (
        let x = centerX - 1;
        x <= centerX + 1;
        x++
    ) {
        for (
            let z = centerZ - 1;
            z <= centerZ + 1;
            z++
        ) {
            for (
                let y = currentY - 2;
                y <= currentY + 1;
                y++
            ) {
                const block =
                    blockMap.get(
                        getBlockKey(
                            x,
                            y,
                            z
                        )
                    );

                if (
                    !block ||
                    !isBlockSolid(
                        block.userData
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

                const blockTop =
                    block.position.y +
                    0.5;

                if (
                    blockTop <=
                    player.position.y +
                        0.6
                ) {
                    highestGround =
                        Math.max(
                            highestGround,
                            blockTop
                        );
                }
            }
        }
    }

    return highestGround;
}

export {
    PLAYER_HEIGHT,
    CROUCH_HEIGHT
};
