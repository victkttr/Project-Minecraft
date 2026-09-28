import * as THREE from 'three';

import {
    createPlayerModel,
    getPlayerModelParts,
    setPlayerModelVisible,
    setPlayerModelDamageTint,
    disposePlayerModel
} from './player_model.js';

import {
    CAMERA_MODES
} from './player_camera.js';

import {
    createPlayerAnimationController
} from './player_animation.js';

import {
    isMeleeWeapon,
    isCombatAnimation
} from '../combat/combat_definitions.js';

const PLAYER_VISUALS_VERSION =
    'MOTION-DRIVEN-V7-VIEWMODEL';

// Minecraft keeps the first-person hand/item visually stable even when the
// world FOV changes.  Render the viewmodel with its own fixed camera instead
// of using the gameplay camera projection.
const VIEWMODEL_FOV = 70;
const VIEWMODEL_NEAR = 0.01;
const VIEWMODEL_FAR = 10;

console.info(
    `[PlayerVisuals] ${PLAYER_VISUALS_VERSION}`
);

const MOVE_EPSILON =
    0.045;

const SPRINT_SPEED_THRESHOLD =
    5.35;

const TELEPORT_SPEED_THRESHOLD =
    30;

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

    lighting = null,

    keys,

    cameraSystem,

    getHeldItem = null,

    combatInputOwned = false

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

    let damageTintTimer = null;

    function flashDamage(
        duration = 260
    ) {
        setPlayerModelDamageTint(
            worldModel,
            true
        );
        setPlayerModelDamageTint(
            handModel,
            true
        );

        if (damageTintTimer) {
            clearTimeout(damageTintTimer);
        }

        damageTintTimer = setTimeout(
            () => {
                setPlayerModelDamageTint(
                    worldModel,
                    false
                );
                setPlayerModelDamageTint(
                    handModel,
                    false
                );
                damageTintTimer = null;
            },
            Math.max(80, Number(duration) || 260)
        );
    }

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

    // The hand/item lives in a dedicated scene/camera.  This makes its
    // apparent size independent from the player's world FOV and prevents
    // world-camera fixes from moving or scaling the viewmodel.
    const viewModelScene =
        new THREE.Scene();

    viewModelScene.name =
        'first-person-viewmodel-scene';

    const viewModelCamera =
        new THREE.PerspectiveCamera(
            VIEWMODEL_FOV,
            camera.aspect || (window.innerWidth / window.innerHeight),
            VIEWMODEL_NEAR,
            VIEWMODEL_FAR
        );

    viewModelCamera.name =
        'first-person-viewmodel-camera';

    viewModelCamera.position.set(0, 0, 0);
    viewModelCamera.rotation.set(0, 0, 0, 'YXZ');
    viewModelCamera.layers.enableAll();

    viewModelCamera.add(
        handModel
    );

    viewModelScene.add(
        viewModelCamera
    );

    // First-person lighting mirrors the world instead of using a permanently
    // bright studio light. A modest floor keeps held items readable in deep
    // caves while still allowing day/night, rain and shadows to be visible.
    const viewAmbient =
        new THREE.HemisphereLight(
            0xffffff,
            0x52606f,
            0.75
        );

    const viewKey =
        new THREE.DirectionalLight(
            0xffffff,
            0.8
        );

    viewKey.position.set(
        -2,
        3,
        4
    );

    viewKey.castShadow = true;
    viewKey.shadow.mapSize.set(256, 256);
    viewKey.shadow.camera.left = -2.5;
    viewKey.shadow.camera.right = 2.5;
    viewKey.shadow.camera.top = 2.5;
    viewKey.shadow.camera.bottom = -2.5;
    viewKey.shadow.camera.near = 0.05;
    viewKey.shadow.camera.far = 12;
    viewKey.shadow.bias = -0.0004;
    viewKey.shadow.normalBias = 0.015;

    viewModelScene.add(
        viewAmbient,
        viewKey,
        viewKey.target
    );

    // A held torch should illuminate the world around the player, not only the
    // first-person model.  Keep it shadowless so Ultra graphics do not pay for
    // six extra shadow renders every frame (PointLight cube shadow map).
    const heldLight =
        new THREE.PointLight(
            0xffa456,
            0,
            11.6,
            1.24
        );

    heldLight.name =
        'held-item-world-light';
    heldLight.position.set(
        0,
        1.42,
        0
    );
    heldLight.castShadow = false;
    heldLight.visible = false;
    player.add(heldLight);

    function updateHeldWorldLight() {
        const heldType =
            typeof getHeldItem === 'function'
                ? String(getHeldItem() || '').toLowerCase()
                : '';

        const isSoul =
            heldType === 'soul_torch' ||
            heldType === 'soul_lantern';

        const isRedstone =
            heldType === 'redstone_torch';

        const isWarm =
            heldType === 'torch' ||
            heldType === 'lantern';

        heldLight.visible =
            isSoul ||
            isRedstone ||
            isWarm;

        if (!heldLight.visible) {
            heldLight.intensity = 0;
            return;
        }

        if (isSoul) {
            heldLight.color.setHex(0x55d8ff);
            heldLight.intensity = 3.65;
            heldLight.distance = 10.8;
        }
        else if (isRedstone) {
            heldLight.color.setHex(0xff342b);
            heldLight.intensity = 2.05;
            heldLight.distance = 8.2;
        }
        else {
            heldLight.color.setHex(0xffa456);
            heldLight.intensity = 4.65;
            heldLight.distance = 11.6;
        }
    }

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
                true;

            object.receiveShadow =
                true;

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

        lastCombatAction:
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

        state.lastCombatAction =
            null;

        state.lastActionAt =
            performance.now();

    }

    function triggerCombatAnimation(attackId) {

        if (!isCombatAnimation(attackId)) {
            return false;
        }

        animation.trigger(attackId);

        state.actionSequence =
            (state.actionSequence + 1) >>> 0;

        state.lastAction =
            'attack';

        state.lastCombatAction =
            attackId;

        state.lastActionAt =
            performance.now();

        return true;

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

            const heldType =
                typeof getHeldItem === 'function'
                    ? String(getHeldItem() || '')
                    : '';

            if (combatInputOwned && isMeleeWeapon(heldType)) {
                state.mining = false;
                state.miningTimer = 0;
                return;
            }

            state.mining =
                true;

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
                2 &&
            state.placeCooldown <=
                0
        ) {

            triggerAnimationAction(
                'place'
            );

            state.placeCooldown =
                0.11;

        }

    }

    function onMouseUp(
        event
    ) {

        if (
            event.button !==
            0
        ) {

            return;

        }

        state.mining =
            false;

        state.miningTimer =
            0;

    }

    function onWindowBlur() {

        state.mining =
            false;

        state.miningTimer =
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
            !state.mining
        ) {

            return;

        }

        if (
            !hasPointerLock()
        ) {

            state.mining =
                false;

            state.miningTimer =
                0;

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

            if (combatInputOwned && isMeleeWeapon(heldType)) {
                state.mining = false;
                state.miningTimer = 0;
                return;
            }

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

        updateHeldWorldLight();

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

            strafe,

            heldItem:
                typeof getHeldItem === 'function'
                    ? String(getHeldItem() || '')
                    : ''

        });

    }

    return {

        worldModel,

        handModel,

        viewModelScene,

        viewModelCamera,

        animation,

        renderViewModel() {

            if (
                !handModel.visible
            ) {
                return;
            }

            // World is already on the color buffer.  Only clear depth so the
            // first-person hand/item always renders in front, just like a
            // dedicated FPS viewmodel.
            const previousAutoClear =
                renderer.autoClear;

            const previousShadowAutoUpdate =
                renderer.shadowMap.autoUpdate;

            const worldAmbient =
                Number(
                    lighting?.hemisphere?.intensity
                );

            const worldSun =
                Number(
                    lighting?.sun?.intensity
                );

            const worldMoon =
                Number(
                    lighting?.moonLight?.intensity
                );

            viewAmbient.intensity =
                THREE.MathUtils.clamp(
                    Number.isFinite(worldAmbient)
                        ? worldAmbient * 0.78
                        : 0.75,
                    0.22,
                    1.35
                );

            const sunActive =
                Boolean(
                    lighting?.sun?.visible
                ) &&
                worldSun > 0.02;

            viewKey.intensity =
                THREE.MathUtils.clamp(
                    sunActive
                        ? worldSun * 0.42
                        : (
                            Number.isFinite(worldMoon)
                                ? worldMoon * 1.8
                                : 0.28
                        ),
                    0.12,
                    1.4
                );

            if (sunActive && lighting?.sun?.color) {
                viewKey.color.copy(
                    lighting.sun.color
                );
            }
            else if (lighting?.moonLight?.color) {
                viewKey.color.copy(
                    lighting.moonLight.color
                );
            }
            else {
                viewKey.color.setHex(0xffffff);
            }

            viewKey.castShadow =
                Boolean(
                    lighting?.sun?.castShadow ??
                    renderer.shadowMap.enabled
                );

            renderer.autoClear = false;
            renderer.shadowMap.autoUpdate =
                viewKey.castShadow;
            renderer.clearDepth();
            renderer.render(
                viewModelScene,
                viewModelCamera
            );
            renderer.shadowMap.autoUpdate =
                previousShadowAutoUpdate;
            renderer.autoClear =
                previousAutoClear;

        },

        resizeViewModel(
            width = window.innerWidth,
            height = window.innerHeight
        ) {

            const safeWidth =
                Math.max(1, Number(width) || 1);

            const safeHeight =
                Math.max(1, Number(height) || 1);

            viewModelCamera.aspect =
                safeWidth / safeHeight;

            // Never inherit the gameplay camera FOV.
            viewModelCamera.fov =
                VIEWMODEL_FOV;

            viewModelCamera.updateProjectionMatrix();

        },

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

                combatAction:
                    state.lastCombatAction,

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

        flashDamage,

        triggerCombatAttack(attackId) {

            return triggerCombatAnimation(attackId);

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

        dispose() {

            if (damageTintTimer) {
                clearTimeout(damageTintTimer);
                damageTintTimer = null;
            }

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

            heldLight.removeFromParent();

            disposePlayerModel(
                worldModel
            );

            disposePlayerModel(
                handModel
            );

        }

    };

}
