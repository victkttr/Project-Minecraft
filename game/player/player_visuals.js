import * as THREE from 'three';

import {
    createPlayerModel,
    getPlayerModelParts,
    setPlayerModelVisible,
    disposePlayerModel
} from './player_model.js';

import {
    CAMERA_MODES
} from './player_camera.js';

import {
    createPlayerAnimationController
} from './player_animation.js';

const PLAYER_VISUALS_VERSION =
    'MOTION-DRIVEN-V6';

console.info(
    `[PlayerVisuals] ${PLAYER_VISUALS_VERSION}`
);

const MOVE_EPSILON =
    0.045;

const SPRINT_SPEED_THRESHOLD =
    5.35;

const TELEPORT_SPEED_THRESHOLD =
    30;

const VIEWMODEL_FOV =
    70;

const PLACE_ACTION_REPEAT =
    0.20;

function normalizeAngle(
    angle
) {

    return Math.atan2(
        Math.sin(
            angle
        ),
        Math.cos(
            angle
        )
    );

}

function smoothFactor(
    speed,
    delta
) {

    return (
        1 -
        Math.exp(
            -speed *
            delta
        )
    );

}

function lerpAngle(
    current,
    target,
    amount
) {

    const difference =
        normalizeAngle(
            target -
            current
        );

    return (
        current +
        difference *
        amount
    );

}

export async function createPlayerVisuals({

    player,

    camera,

    renderer,

    keys,

    cameraSystem,

    getHeldItem = null

}) {

    const worldModel =
        await createPlayerModel({

            name:
                'world-player-model',

            scale:
                1,

            castShadow:
                true,

            receiveShadow:
                true,

            watchSkinChanges:
                true

        });

    worldModel.rotation.y =
        Math.PI;

    player.add(
        worldModel
    );

    const handModel =
        await createPlayerModel({

            name:
                'first-person-hand-model',

            scale:
                0.78,

            castShadow:
                false,

            receiveShadow:
                false,

            watchSkinChanges:
                true

        });

    const handParts =
        getPlayerModelParts(
            handModel
        );

    if (
        handParts
    ) {

        for (
            const [
                partName,
                part
            ]
            of Object.entries(
                handParts
            )
        ) {

            part.visible =
                partName ===
                'rightArm';

        }

if (
    handParts.rightArm
) {

    const rightArm =
        handParts.rightArm;

    rightArm.position.set(
        0,
        0,
        0
    );

    const baseMesh =
        rightArm.userData
            ?.baseMesh;

    const overlayMesh =
        rightArm.userData
            ?.overlayMesh;

    if (
        baseMesh
    ) {

        baseMesh.rotation.z =
            Math.PI;

    }

    if (
        overlayMesh
    ) {

        overlayMesh.rotation.z =
            Math.PI;

    }

}

    }

    camera.add(
        handModel
    );

    // A mão usa uma câmera própria com FOV fixo. Assim o FOV do mundo pode
    // variar (configuração, sprint, água etc.) sem alterar o tamanho aparente
    // do braço/item nem empurrá-los para fora da tela.
    const viewmodelCamera =
        new THREE.PerspectiveCamera(
            VIEWMODEL_FOV,
            camera.aspect,
            0.005,
            16
        );

    viewmodelCamera.rotation.order =
        'YXZ';

    viewmodelCamera.layers.set(
        2
    );

    camera.add(
        viewmodelCamera
    );

    camera.layers.disable(
        2
    );

    const viewmodelAmbient =
        new THREE.AmbientLight(
            0xffffff,
            1.2
        );

    viewmodelAmbient.layers.set(2);
    camera.add(viewmodelAmbient);

    const viewmodelLight =
        new THREE.PointLight(
            0xffffff,
            5.2,
            8,
            1.35
        );

    viewmodelLight.position.set(
        -1.4,
        1.6,
        2.6
    );
    viewmodelLight.layers.set(2);
    camera.add(viewmodelLight);

    handModel.traverse(
        object => {

            if (
                !object.isMesh
            ) {

                return;

            }

            object.layers.set(
                2
            );

            object.frustumCulled =
                false;

            object.castShadow =
                false;

            object.receiveShadow =
                false;

            object.renderOrder =
                1000;

            const materials =
                Array.isArray(
                    object.material
                )
                    ? object.material
                    : [
                        object.material
                    ];

            for (
                const material
                of materials
            ) {

                if (
                    !material
                ) {

                    continue;

                }

                material.depthTest =
                    false;

                material.depthWrite =
                    false;

                material.needsUpdate =
                    true;

            }

        }
    );

    const animation =
        createPlayerAnimationController({

            worldModel,

            handModel

        });

    const state = {

        bodyWorldYaw:
            player.rotation.y,

        mining:
            false,

        miningTimer:
            0,

        placeCooldown:
            0,

        placing:
            false,

        motionInitialized:
            false,

        rawSpeed:
            0,

        speed:
            0,

        moving:
            false,

        sprinting:
            false,

        crouching:
            false,

        grounded:
            true,

        swimming:
            false,

        underwater:
            false,

        velocityY:
            0,

        velocityX:
            0,

        velocityZ:
            0,

        movementDirectionX:
            0,

        movementDirectionZ:
            -1,

        actionSequence:
            0,

        lastAction:
            null,

        lastActionAt:
            -Infinity

    };

    const previousPlayerPosition =
        player.position.clone();

    const localMovement =
        new THREE.Vector3();

    const worldMovement =
        new THREE.Vector3();

    const upAxis =
        new THREE.Vector3(
            0,
            1,
            0
        );

    function getForwardInput() {

        let value =
            0;

        if (
            keys['w']
        ) {

            value +=
                1;

        }

        if (
            keys['s']
        ) {

            value -=
                1;

        }

        return value;

    }

    function getStrafeInput() {

        let value =
            0;

        if (
            keys['d']
        ) {

            value +=
                1;

        }

        if (
            keys['a']
        ) {

            value -=
                1;

        }

        return value;

    }

    function getSprintInput() {

        if (
            typeof keys.isSprinting ===
            'function'
        ) {

            if (
                keys.isSprinting()
            ) {

                return true;

            }

        }

        return Boolean(

            keys.sprint ||

            keys['shift'] ||

            player.userData
                ?.isSprinting

        );

    }

    function getCrouchInput() {

        if (
            typeof keys.isCrouching ===
            'function'
        ) {

            if (
                keys.isCrouching()
            ) {

                return true;

            }

        }

        return Boolean(

            keys.crouch ||

            keys['c'] ||

            player.userData
                ?.isCrouching

        );

    }

    function updateMotionState(
        delta
    ) {

        const safeDelta =
            Math.max(
                delta,
                1 / 240
            );

        if (
            !state.motionInitialized
        ) {

            previousPlayerPosition
                .copy(
                    player.position
                );

            state.motionInitialized =
                true;

            return;

        }

        const deltaX =
            player.position.x -
            previousPlayerPosition.x;

        const deltaZ =
            player.position.z -
            previousPlayerPosition.z;

        previousPlayerPosition
            .copy(
                player.position
            );

        let velocityX =
            deltaX /
            safeDelta;

        let velocityZ =
            deltaZ /
            safeDelta;

        let rawSpeed =
            Math.hypot(
                velocityX,
                velocityZ
            );

        if (
            rawSpeed >
            TELEPORT_SPEED_THRESHOLD
        ) {

            rawSpeed =
                0;

            velocityX =
                0;

            velocityZ =
                0;

        }

        state.rawSpeed =
            rawSpeed;

        state.velocityX =
            velocityX;

        state.velocityZ =
            velocityZ;

        const speedResponse =
            rawSpeed >
            state.speed
                ? 18
                : 10;

        state.speed =
            THREE.MathUtils.lerp(

                state.speed,

                rawSpeed,

                smoothFactor(
                    speedResponse,
                    delta
                )

            );

        const measuredMoving =
            rawSpeed >
                MOVE_EPSILON ||
            state.speed >
                0.10;

        state.moving =
            measuredMoving ||
            Boolean(
                player.userData
                    ?.isMoving
            );

        state.crouching =
            getCrouchInput();

        const sprintInput =
            getSprintInput();

        const sprintBySpeed =
            state.speed >
            SPRINT_SPEED_THRESHOLD;

        state.sprinting =
            Boolean(

                state.moving &&

                !state.crouching &&

                (
                    sprintInput ||
                    sprintBySpeed
                )

            );

        state.velocityY =
            Number(
                player.userData
                    ?.velocityY
            ) ||
            0;

        if (
            typeof player.userData
                ?.isGrounded ===
            'boolean'
        ) {

            state.grounded =
                player.userData
                    .isGrounded;

        }
        else if (
            typeof player.userData
                ?.grounded ===
            'boolean'
        ) {

            state.grounded =
                player.userData
                    .grounded;

        }
        else {

            state.grounded =
                Math.abs(
                    state.velocityY
                ) <
                0.01;

        }

        state.swimming =
            Boolean(

                player.userData
                    ?.isSwimming

            );

        state.underwater =
            Boolean(

                player.userData
                    ?.isUnderwater

            );

        if (
            rawSpeed >
            MOVE_EPSILON
        ) {

            state.movementDirectionX =
                velocityX /
                rawSpeed;

            state.movementDirectionZ =
                velocityZ /
                rawSpeed;

        }

        worldModel.userData.motion = {

            rawSpeed:
                state.rawSpeed,

            speed:
                state.speed,

            moving:
                state.moving,

            sprinting:
                state.sprinting,

            crouching:
                state.crouching,

            grounded:
                state.grounded,

            swimming:
                state.swimming

        };

    }

    function updateVanillaDirection() {

        state.bodyWorldYaw =
            player.rotation.y;

        worldModel.rotation.y =
            Math.PI;

    }

    function updateShoulderDirection(
        delta
    ) {

        if (
            state.rawSpeed >
            MOVE_EPSILON
        ) {

            const targetYaw =
                Math.atan2(

                    -state
                        .movementDirectionX,

                    -state
                        .movementDirectionZ

                );

            state.bodyWorldYaw =
                lerpAngle(

                    state.bodyWorldYaw,

                    targetYaw,

                    smoothFactor(

                        state.sprinting
                            ? 15
                            : 11,

                        delta

                    )

                );

            worldModel.rotation.y =
                normalizeAngle(

                    state.bodyWorldYaw -
                    player.rotation.y

                ) +
                Math.PI;

            return;

        }

        localMovement.set(
            0,
            0,
            0
        );

        if (
            keys['w']
        ) {

            localMovement.z -=
                1;

        }

        if (
            keys['s']
        ) {

            localMovement.z +=
                1;

        }

        if (
            keys['a']
        ) {

            localMovement.x -=
                1;

        }

        if (
            keys['d']
        ) {

            localMovement.x +=
                1;

        }

        if (
            localMovement.lengthSq() <=
            0.0001
        ) {

            return;

        }

        localMovement.normalize();

        worldMovement
            .copy(
                localMovement
            )
            .applyAxisAngle(
                upAxis,
                player.rotation.y
            );

        const targetYaw =
            Math.atan2(

                -worldMovement.x,

                -worldMovement.z

            );

        state.bodyWorldYaw =
            lerpAngle(

                state.bodyWorldYaw,

                targetYaw,

                smoothFactor(
                    10,
                    delta
                )

            );

        worldModel.rotation.y =
            normalizeAngle(

                state.bodyWorldYaw -
                player.rotation.y

            ) +
            Math.PI;

    }

    function getHeadYaw(
        cameraMode
    ) {

        if (
            cameraMode !==
            CAMERA_MODES
                .SHOULDER
        ) {

            return 0;

        }

        return THREE.MathUtils.clamp(

            normalizeAngle(
                player.rotation.y -
                state.bodyWorldYaw
            ),

            -0.85,

            0.85

        );

    }

    function triggerAnimationAction(
        action
    ) {

        if (
            action !== 'mine' &&
            action !== 'attack' &&
            action !== 'place'
        ) {

            return;

        }

        animation.trigger(
            action
        );

        state.actionSequence =
            (
                state.actionSequence +
                1
            ) >>> 0;

        state.lastAction =
            action;

        state.lastActionAt =
            performance.now();

    }

    function hasPointerLock() {

        return (
            document
                .pointerLockElement ===
            renderer.domElement
        );

    }

    function onMouseDown(
        event
    ) {

        if (
            !hasPointerLock()
        ) {

            return;

        }

        if (
            event.button ===
            0
        ) {

            state.mining =
                true;

            const heldType =
                typeof getHeldItem === 'function'
                    ? String(getHeldItem() || '')
                    : '';

            state.miningTimer =
                heldType.endsWith('_sword')
                    ? 0.42
                    : 0.255;

            triggerAnimationAction(
                heldType.endsWith('_sword')
                    ? 'attack'
                    : 'mine'
            );

            return;

        }

        if (
            event.button ===
            2
        ) {

            state.placing =
                true;

            if (
                state.placeCooldown <=
                0
            ) {
                triggerAnimationAction(
                    'place'
                );

                state.placeCooldown =
                    PLACE_ACTION_REPEAT;
            }

        }

    }

    function onMouseUp(
        event
    ) {

        if (
            event.button ===
            0
        ) {
            state.mining = false;
            state.miningTimer = 0;
            return;
        }

        if (
            event.button ===
            2
        ) {
            state.placing = false;
        }

    }

    function onWindowBlur() {

        state.mining =
            false;

        state.miningTimer =
            0;

        state.placing =
            false;

        state.placeCooldown =
            0;

    }

    window.addEventListener(
        'mousedown',
        onMouseDown
    );

    window.addEventListener(
        'mouseup',
        onMouseUp
    );

    window.addEventListener(
        'blur',
        onWindowBlur
    );

    function updateHeldMining(
        delta
    ) {

        if (
            state.placeCooldown >
            0
        ) {

            state.placeCooldown -=
                delta;

        }

        if (
            !hasPointerLock()
        ) {

            state.mining = false;
            state.miningTimer = 0;
            state.placing = false;
            state.placeCooldown = 0;

            return;

        }

        if (
            state.placing &&
            state.placeCooldown <=
            0
        ) {

            triggerAnimationAction(
                'place'
            );

            state.placeCooldown =
                PLACE_ACTION_REPEAT;

        }

        if (
            !state.mining
        ) {

            return;

        }

        state.miningTimer -=
            delta;

        if (
            state.miningTimer <=
            0
        ) {

            const heldType =
                typeof getHeldItem === 'function'
                    ? String(getHeldItem() || '')
                    : '';

            state.miningTimer =
                heldType.endsWith('_sword')
                    ? 0.42
                    : 0.255;

            triggerAnimationAction(
                heldType.endsWith('_sword')
                    ? 'attack'
                    : 'mine'
            );

        }

    }

    function updateVisibility(
        cameraMode
    ) {

        const firstPerson =
            cameraMode ===
            CAMERA_MODES
                .FIRST_PERSON;

        setPlayerModelVisible(
            worldModel,
            !firstPerson
        );

        handModel.visible =
            firstPerson;

    }

    function update(
        delta,
        time
    ) {

        const cameraMode =
            cameraSystem
                .getMode();

        updateMotionState(
            delta
        );

        updateVisibility(
            cameraMode
        );

        if (
            cameraMode ===
            CAMERA_MODES
                .SHOULDER
        ) {

            updateShoulderDirection(
                delta
            );

        }
        else {

            updateVanillaDirection();

        }

        updateHeldMining(
            delta
        );

        const lookPitch =
            typeof keys
                .getLookPitch ===
            'function'
                ? keys
                    .getLookPitch()
                : camera.rotation.x;

        const forward =
            getForwardInput();

        const strafe =
            getStrafeInput();

        animation.update({

            delta,

            time,

            moving:
                state.moving,

            sprinting:
                state.sprinting,

            crouching:
                state.crouching,

            grounded:
                state.grounded,

            swimming:
                state.swimming,

            underwater:
                state.underwater,

            velocityY:
                state.velocityY,

            moveSpeed:
                state.speed,

            rawMoveSpeed:
                state.rawSpeed,

            velocityX:
                state.velocityX,

            velocityZ:
                state.velocityZ,

            lookPitch,

            headYaw:
                getHeadYaw(
                    cameraMode
                ),

            forward,

            strafe

        });

    }

    return {

        worldModel,

        handModel,

        viewmodelCamera,

        animation,

        getMotionState() {

            return {

                rawSpeed:
                    state.rawSpeed,

                speed:
                    state.speed,

                moving:
                    state.moving,

                sprinting:
                    state.sprinting,

                crouching:
                    state.crouching,

                grounded:
                    state.grounded,

                swimming:
                    state.swimming,

                underwater:
                    state.underwater,

                velocityY:
                    state.velocityY,

                velocityX:
                    state.velocityX,

                velocityZ:
                    state.velocityZ,

                forward:
                    getForwardInput(),

                strafe:
                    getStrafeInput(),

                bodyYaw:
                    state.bodyWorldYaw,

                headYaw:
                    getHeadYaw(
                        cameraSystem.getMode()
                    ),

                action:
                    state.lastAction,

                actionSequence:
                    state.actionSequence,

                actionAge:
                    Number.isFinite(
                        state.lastActionAt
                    )
                        ? Math.max(
                            0,
                            (
                                performance.now() -
                                state.lastActionAt
                            ) / 1000
                        )
                        : 999

            };

        },

        triggerMine() {

            triggerAnimationAction(
                'mine'
            );

        },

        triggerPlace() {

            triggerAnimationAction(
                'place'
            );

        },

        update,

        updateViewmodelAspect(aspect) {
            const nextAspect = Number(aspect);
            if (!Number.isFinite(nextAspect) || nextAspect <= 0) return;
            viewmodelCamera.aspect = nextAspect;
            viewmodelCamera.fov = VIEWMODEL_FOV;
            viewmodelCamera.updateProjectionMatrix();
        },

        dispose() {

            window.removeEventListener(
                'mousedown',
                onMouseDown
            );

            window.removeEventListener(
                'mouseup',
                onMouseUp
            );

            window.removeEventListener(
                'blur',
                onWindowBlur
            );

            viewmodelCamera.removeFromParent();
            viewmodelAmbient.removeFromParent();
            viewmodelLight.removeFromParent();

            disposePlayerModel(
                worldModel
            );

            disposePlayerModel(
                handModel
            );

        }

    };

}
