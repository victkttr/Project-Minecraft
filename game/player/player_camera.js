import * as THREE from 'three';

import {
    isBlockSolid
} from '../blocks/block_properties.js';

export const CAMERA_MODES = {
    FIRST_PERSON: 'first-person',
    THIRD_PERSON_BACK: 'third-person-back',
    THIRD_PERSON_FRONT: 'third-person-front',
    SHOULDER: 'shoulder'
};

const CAMERA_ORDER = [
    CAMERA_MODES.FIRST_PERSON,
    CAMERA_MODES.THIRD_PERSON_BACK,
    CAMERA_MODES.THIRD_PERSON_FRONT,
    CAMERA_MODES.SHOULDER
];

const VANILLA_DISTANCE =
    4;

const SHOULDER_DISTANCE =
    3.15;

const SHOULDER_OFFSET =
    0.78;

const SHOULDER_HEIGHT =
    0.18;

const anchorWorld =
    new THREE.Vector3();

const desiredLocal =
    new THREE.Vector3();

const desiredWorld =
    new THREE.Vector3();

const clippedWorld =
    new THREE.Vector3();

const rayDirection =
    new THREE.Vector3();

const rayPoint =
    new THREE.Vector3();

const traceStart =
    new THREE.Vector3();

const traceEnd =
    new THREE.Vector3();

const offsetVector =
    new THREE.Vector3();

const orbitQuaternion =
    new THREE.Quaternion();

const orbitEuler =
    new THREE.Euler(
        0,
        0,
        0,
        'YXZ'
    );

// First person is rendered in world space instead of inheriting the whole
// player hierarchy. This avoids stale/corrupted parent transforms sending the
// camera above the terrain while the player itself is still in the right spot.
const firstPersonWorldPosition =
    new THREE.Vector3();

const firstPersonLocalPosition =
    new THREE.Vector3();

const firstPersonPlayerQuaternion =
    new THREE.Quaternion();

const firstPersonLookQuaternion =
    new THREE.Quaternion();

const firstPersonLookEuler =
    new THREE.Euler(
        0,
        0,
        0,
        'YXZ'
    );

function clamp(
    value,
    min,
    max
) {

    return Math.min(
        max,
        Math.max(
            min,
            value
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

function getSolidBlockAtPoint(
    blockMap,
    point
) {

    if (
        !blockMap
    ) {

        return null;

    }

    const x =
        Math.round(
            point.x
        );

    const y =
        Math.round(
            point.y
        );

    const z =
        Math.round(
            point.z
        );

    const block =
        blockMap.get(
            `${x},${y},${z}`
        );

    if (
        !block ||
        !isBlockSolid(
            block.userData
                ?.blockType
        )
    ) {

        return null;

    }

    if (
        Math.abs(
            point.x -
            block.position.x
        ) >
        0.501
    ) {

        return null;

    }

    if (
        Math.abs(
            point.y -
            block.position.y
        ) >
        0.501
    ) {

        return null;

    }

    if (
        Math.abs(
            point.z -
            block.position.z
        ) >
        0.501
    ) {

        return null;

    }

    return block;

}

function traceBlockDistance(
    blockMap,
    start,
    end
) {

    rayDirection
        .subVectors(
            end,
            start
        );

    const distance =
        rayDirection.length();

    if (
        distance <=
        0.001
    ) {

        return distance;

    }

    rayDirection.normalize();

    const step =
        0.075;

    for (
        let current =
            0;

        current <=
            distance;

        current +=
            step
    ) {

        rayPoint
            .copy(
                start
            )
            .addScaledVector(
                rayDirection,
                current
            );

        if (
            getSolidBlockAtPoint(
                blockMap,
                rayPoint
            )
        ) {

            return Math.max(
                0,
                current -
                0.10
            );

        }

    }

    return distance;

}

function clipThirdPersonCamera(
    player,
    blockMap,
    localAnchor,
    localDestination
) {

    player.updateMatrixWorld(
        true
    );

    anchorWorld.copy(
        localAnchor
    );

    player.localToWorld(
        anchorWorld
    );

    desiredWorld.copy(
        localDestination
    );

    player.localToWorld(
        desiredWorld
    );

    rayDirection
        .subVectors(
            desiredWorld,
            anchorWorld
        );

    const desiredDistance =
        rayDirection.length();

    if (
        desiredDistance <=
        0.001
    ) {

        return desiredLocal.copy(
            localDestination
        );

    }

    rayDirection.normalize();

    let allowedDistance =
        desiredDistance;

    for (
        let index =
            0;

        index <
            8;

        index++
    ) {

        const offsetX =
            (
                (
                    index &
                    1
                )
                    ? 1
                    : -1
            ) *
            0.10;

        const offsetY =
            (
                (
                    (
                        index >>
                        1
                    ) &
                    1
                )
                    ? 1
                    : -1
            ) *
            0.10;

        const offsetZ =
            (
                (
                    (
                        index >>
                        2
                    ) &
                    1
                )
                    ? 1
                    : -1
            ) *
            0.10;

        traceStart.set(

            anchorWorld.x +
            offsetX,

            anchorWorld.y +
            offsetY,

            anchorWorld.z +
            offsetZ

        );

        traceEnd.set(

            desiredWorld.x +
            offsetX,

            desiredWorld.y +
            offsetY,

            desiredWorld.z +
            offsetZ

        );

        const hitDistance =
            traceBlockDistance(
                blockMap,
                traceStart,
                traceEnd
            );

        allowedDistance =
            Math.min(
                allowedDistance,
                hitDistance
            );

    }

    allowedDistance =
        Math.max(
            0.16,
            allowedDistance
        );

    clippedWorld
        .copy(
            anchorWorld
        )
        .addScaledVector(
            rayDirection,
            allowedDistance
        );

    desiredLocal.copy(
        clippedWorld
    );

    player.worldToLocal(
        desiredLocal
    );

    return desiredLocal;

}

export function createPlayerCamera({

    camera,

    player,

    blockMap,

    keys,

    getSettings

}) {

    let modeIndex =
        CAMERA_ORDER.indexOf(
            CAMERA_MODES.SHOULDER
        );

    let mode =
        CAMERA_ORDER[
            modeIndex
        ];

    const state = {

        eyeHeight:
            player.userData
                .eyeHeight ??
            player.userData
                .normalEyeHeight ??
            1.6,

        distanceWalked:
            0,

        bobAmount:
            0,

        verticalTilt:
            0,

        landingOffset:
            0,

        previousGrounded:
            true,

        previousVelocityY:
            0,

        previousPosition:
            player.position.clone(),

        underwaterOpacity:
            0

    };

    const underwaterOverlay =
        document.createElement(
            'div'
        );

    underwaterOverlay.id =
        'minecraft-underwater-overlay';

    underwaterOverlay.style.cssText = `

        position:
            fixed;

        inset:
            0;

        pointer-events:
            none;

        opacity:
            0;

        z-index:
            8;

        background:
            rgba(
                18,
                72,
                100,
                0.30
            );

        box-shadow:
            inset 0 0 150px
            rgba(
                0,
                32,
                52,
                0.42
            );

    `;

    document.body.appendChild(
        underwaterOverlay
    );

    const label =
        document.createElement(
            'div'
        );

    label.style.cssText = `

        position:
            fixed;

        top:
            26px;

        left:
            50%;

        transform:
            translateX(-50%)
            translateY(-8px);

        padding:
            8px 12px;

        border:
            1px solid
            rgba(
                255,
                255,
                255,
                .13
            );

        background:
            rgba(
                5,
                8,
                12,
                .72
            );

        backdrop-filter:
            blur(6px);

        color:
            white;

        font-family:
            Minecraftia,
            monospace;

        font-size:
            8px;

        letter-spacing:
            1px;

        opacity:
            0;

        pointer-events:
            none;

        transition:
            opacity .15s ease,
            transform .15s ease;

        z-index:
            90;

    `;

    document.body.appendChild(
        label
    );

    let labelTimeout =
        null;

    function showModeLabel() {

        const labels = {

            [
                CAMERA_MODES
                    .FIRST_PERSON
            ]:
                'PRIMEIRA PESSOA',

            [
                CAMERA_MODES
                    .THIRD_PERSON_BACK
            ]:
                'TERCEIRA PESSOA',

            [
                CAMERA_MODES
                    .THIRD_PERSON_FRONT
            ]:
                'TERCEIRA PESSOA FRONTAL',

            [
                CAMERA_MODES
                    .SHOULDER
            ]:
                'CÂMERA NO OMBRO'

        };

        label.textContent =
            labels[
                mode
            ];

        label.style.opacity =
            '1';

        label.style.transform =
            'translateX(-50%) translateY(0)';

        clearTimeout(
            labelTimeout
        );

        labelTimeout =
            setTimeout(

                () => {

                    label.style.opacity =
                        '0';

                    label.style.transform =
                        'translateX(-50%) translateY(-8px)';

                },

                850

            );

    }

    function dispatchMode() {

        window.dispatchEvent(

            new CustomEvent(

                'project-minecraft-camera-mode-change',

                {

                    detail: {
                        mode
                    }

                }

            )

        );

    }

    function cycleMode() {

        modeIndex =
            (
                modeIndex +
                1
            ) %
            CAMERA_ORDER.length;

        mode =
            CAMERA_ORDER[
                modeIndex
            ];

        showModeLabel();

        dispatchMode();

    }

    window.addEventListener(

        'project-minecraft-perspective-cycle',

        cycleMode

    );

    function getPitch() {

        if (
            typeof keys
                ?.getLookPitch ===
            'function'
        ) {

            return keys
                .getLookPitch();

        }

        return camera
            .rotation
            .x;

    }

    function getWorldCameraParent() {

        return (
            player.parent ||
            null
        );

    }

    function ensureThirdPersonCameraParent() {

        if (
            camera.parent !==
            player
        ) {

            player.add(
                camera
            );

        }

    }

    function ensureFirstPersonCameraParent() {

        const worldParent =
            getWorldCameraParent();

        if (
            worldParent &&
            camera.parent !==
                worldParent
        ) {

            worldParent.add(
                camera
            );

        }

    }

    function prepareForPlayerUpdate() {

        camera.rotation.order =
            'YXZ';

        // A raiz do personagem representa os pes e so deve girar no eixo Y.
        // Sanitizar aqui tambem corrige saves antigos ja carregados na memoria.
        if (
            Math.abs(player.rotation.x) > 0.000001 ||
            Math.abs(player.rotation.z) > 0.000001
        ) {

            player.rotation.x = 0;
            player.rotation.z = 0;
            player.updateMatrix();

        }

        if (
            mode ===
            CAMERA_MODES.FIRST_PERSON
        ) {

            ensureFirstPersonCameraParent();
            return;

        }

        ensureThirdPersonCameraParent();

        camera.position.set(

            0,

            state.eyeHeight,

            0

        );

        camera.rotation.set(

            getPitch(),

            0,

            0

        );

    }

    function capturePlayerEyeHeight() {

        const playerEyeHeight =
            Number(
                player.userData
                    .eyeHeight
            );

        if (
            Number.isFinite(
                playerEyeHeight
            )
        ) {

            state.eyeHeight =
                playerEyeHeight;

        }

    }

    function updateWalkDistance(
        delta
    ) {

        const dx =
            player.position.x -
            state.previousPosition.x;

        const dz =
            player.position.z -
            state.previousPosition.z;

        const distance =
            Math.hypot(
                dx,
                dz
            );

        state.previousPosition
            .copy(
                player.position
            );

        if (
            distance >
            0.0001
        ) {

            state.distanceWalked +=
                distance *
                2.15;

        }

        const moving =
            Boolean(
                player.userData
                    .isMoving
            );

        const grounded =
            Boolean(
                player.userData
                    .isGrounded
            );

        const crouching =
            Boolean(
                player.userData
                    .isCrouching
            );

        const sprinting =
            Boolean(
                player.userData
                    .isSprinting
            );

        const inWater =
            Boolean(
                player.userData
                    .isInWater
            );

        let targetBob =
            0;

        if (
            moving &&
            grounded &&
            !inWater
        ) {

            if (
                crouching
            ) {

                targetBob =
                    0.014;

            }
            else if (
                sprinting
            ) {

                targetBob =
                    0.045;

            }
            else {

                targetBob =
                    0.032;

            }

        }

        state.bobAmount =
            THREE.MathUtils.lerp(

                state.bobAmount,

                targetBob,

                smoothFactor(
                    10,
                    delta
                )

            );

    }

    function updateVerticalMovement(
        delta
    ) {

        const grounded =
            Boolean(
                player.userData
                    .isGrounded
            );

        const velocityY =
            Number(
                player.userData
                    .velocityY
            ) ||
            0;

        const inWater =
            Boolean(
                player.userData
                    .isInWater
            );

        if (
            !inWater &&
            !state.previousGrounded &&
            grounded &&
            state.previousVelocityY <
            -2.5
        ) {

            state.landingOffset =
                -clamp(

                    Math.abs(
                        state.previousVelocityY
                    ) *
                    0.008,

                    0.025,

                    0.095

                );

        }

        state.previousGrounded =
            grounded;

        state.previousVelocityY =
            velocityY;

        if (
            inWater
        ) {

            state.landingOffset =
                0;

        }

        state.landingOffset =
            THREE.MathUtils.lerp(

                state.landingOffset,

                0,

                smoothFactor(
                    14,
                    delta
                )

            );

        const targetTilt =
            inWater
                ? 0

                : grounded
                    ? 0

                    : clamp(

                        -velocityY *
                        0.004,

                        -0.030,

                        0.040

                    );

        state.verticalTilt =
            THREE.MathUtils.lerp(

                state.verticalTilt,

                targetTilt,

                smoothFactor(
                    8,
                    delta
                )

            );

    }

    function getViewBob() {

        const settings =
            getSettings?.() ||
            {};

        if (
            settings
                .viewBobbing ===
            false
        ) {

            return {

                x:
                    0,

                y:
                    state
                        .landingOffset,

                roll:
                    0,

                pitch:
                    state
                        .verticalTilt

            };

        }

        const phase =
            state.distanceWalked *
            Math.PI;

        const amount =
            state.bobAmount;

        const x =
            Math.sin(
                phase
            ) *
            amount *
            0.50;

        const y =
            -Math.abs(
                Math.cos(
                    phase
                )
            ) *
            amount +
            state.landingOffset;

        const roll =
            THREE.MathUtils
                .degToRad(

                    Math.sin(
                        phase
                    ) *
                    amount *
                    3

                );

        const pitch =
            THREE.MathUtils
                .degToRad(

                    Math.abs(

                        Math.cos(
                            phase -
                            0.2
                        )

                    ) *
                    amount *
                    5

                ) +
            state.verticalTilt;

        return {

            x,

            y,

            roll,

            pitch

        };

    }

    function applyFirstPerson(
        pitch,
        bob
    ) {

        ensureFirstPersonCameraParent();

        camera.rotation.order =
            'YXZ';

        // Layer 0 = mundo. Layer 2 = mao/item em primeira pessoa.
        camera.layers.enable(0);
        camera.layers.enable(2);

        camera.up.set(0, 1, 0);
        camera.scale.set(1, 1, 1);

        const safeEyeHeight =
            clamp(
                Number.isFinite(Number(state.eyeHeight))
                    ? Number(state.eyeHeight)
                    : 1.6,
                0.25,
                2.2
            );

        const safePitch =
            clamp(
                Number.isFinite(Number(pitch))
                    ? Number(pitch)
                    : 0,
                -(Math.PI / 2 - 0.01),
                Math.PI / 2 - 0.01
            );

        const bobX =
            Number.isFinite(Number(bob?.x))
                ? Number(bob.x)
                : 0;

        const bobY =
            Number.isFinite(Number(bob?.y))
                ? Number(bob.y)
                : 0;

        const bobPitch =
            Number.isFinite(Number(bob?.pitch))
                ? Number(bob.pitch)
                : 0;

        const bobRoll =
            Number.isFinite(Number(bob?.roll))
                ? Number(bob.roll)
                : 0;

        // O corpo nunca inclina em X/Z. Isso tambem corrige em runtime mundos
        // antigos que tenham salvo essas rotacoes indevidamente.
        player.rotation.x = 0;
        player.rotation.z = 0;
        player.updateMatrixWorld(true);

        // Converte a posicao dos olhos do espaco local do player para mundo.
        firstPersonLocalPosition.set(
            bobX,
            safeEyeHeight + bobY,
            0
        );

        firstPersonWorldPosition.copy(
            firstPersonLocalPosition
        );

        player.localToWorld(
            firstPersonWorldPosition
        );

        camera.position.copy(
            firstPersonWorldPosition
        );

        // Com a camera fora da hierarquia do player, aplicamos explicitamente
        // a rotacao mundial do corpo (yaw) e depois o olhar (pitch/roll).
        player.getWorldQuaternion(
            firstPersonPlayerQuaternion
        );

        firstPersonLookEuler.set(
            clamp(
                safePitch + bobPitch,
                -(Math.PI / 2 - 0.01),
                Math.PI / 2 - 0.01
            ),
            0,
            bobRoll,
            'YXZ'
        );

        firstPersonLookQuaternion.setFromEuler(
            firstPersonLookEuler
        );

        camera.quaternion
            .copy(firstPersonPlayerQuaternion)
            .multiply(firstPersonLookQuaternion)
            .normalize();

        // Nao permitir matrizes invalidas silenciosamente.
        if (
            !Number.isFinite(camera.position.x) ||
            !Number.isFinite(camera.position.y) ||
            !Number.isFinite(camera.position.z)
        ) {

            camera.position.set(
                player.position.x,
                player.position.y + safeEyeHeight,
                player.position.z
            );

        }

        camera.updateMatrix();
        camera.updateMatrixWorld(true);

    }

    function applyThirdPersonBack(
        pitch
    ) {

        const anchorLocal =
            new THREE.Vector3(

                0,

                state.eyeHeight,

                0

            );

        orbitEuler.set(

            pitch,

            0,

            0,

            'YXZ'

        );

        orbitQuaternion
            .setFromEuler(
                orbitEuler
            );

        offsetVector
            .set(

                0,

                0,

                VANILLA_DISTANCE

            )
            .applyQuaternion(
                orbitQuaternion
            );

        desiredLocal
            .copy(
                anchorLocal
            )
            .add(
                offsetVector
            );

        const safePosition =
            clipThirdPersonCamera(

                player,

                blockMap,

                anchorLocal,

                desiredLocal

            );

        camera.position.copy(
            safePosition
        );

        camera.rotation.set(

            pitch,

            0,

            0,

            'YXZ'

        );

    }

    function applyThirdPersonFront(
        pitch
    ) {

        const anchorLocal =
            new THREE.Vector3(

                0,

                state.eyeHeight,

                0

            );

        orbitEuler.set(

            -pitch,

            Math.PI,

            0,

            'YXZ'

        );

        orbitQuaternion
            .setFromEuler(
                orbitEuler
            );

        offsetVector
            .set(

                0,

                0,

                VANILLA_DISTANCE

            )
            .applyQuaternion(
                orbitQuaternion
            );

        desiredLocal
            .copy(
                anchorLocal
            )
            .add(
                offsetVector
            );

        const safePosition =
            clipThirdPersonCamera(

                player,

                blockMap,

                anchorLocal,

                desiredLocal

            );

        camera.position.copy(
            safePosition
        );

        camera.rotation.set(

            -pitch,

            Math.PI,

            0,

            'YXZ'

        );

    }

    function applyShoulder(
        pitch
    ) {

        const anchorLocal =
            new THREE.Vector3(

                0,

                state.eyeHeight -
                0.04,

                0

            );

        orbitEuler.set(

            pitch,

            0,

            0,

            'YXZ'

        );

        orbitQuaternion
            .setFromEuler(
                orbitEuler
            );

        offsetVector
            .set(

                SHOULDER_OFFSET,

                SHOULDER_HEIGHT,

                SHOULDER_DISTANCE

            )
            .applyQuaternion(
                orbitQuaternion
            );

        desiredLocal
            .copy(
                anchorLocal
            )
            .add(
                offsetVector
            );

        const safePosition =
            clipThirdPersonCamera(

                player,

                blockMap,

                anchorLocal,

                desiredLocal

            );

        camera.position.copy(
            safePosition
        );

        camera.rotation.set(

            pitch,

            0,

            0,

            'YXZ'

        );

    }

    function updateFOV(
        delta,
        paused
    ) {

        const settings =
            getSettings?.() ||
            {};

        const baseFOV =
            Number(
                settings.fov ??
                60
            );

        const sprinting =
            Boolean(
                player.userData
                    .isSprinting
            );

        const moving =
            Boolean(
                player.userData
                    .isMoving
            );

        const underwater =
            Boolean(
                player.userData
                    .isUnderwater
            );

        let target =
            baseFOV;

        if (
            !paused &&
            sprinting &&
            moving
        ) {

            target +=
                mode ===
                    CAMERA_MODES
                        .SHOULDER

                    ? 4

                    : 5.5;

        }

        if (
            underwater
        ) {

            target *=
                0.96;

        }

        camera.fov =
            THREE.MathUtils.lerp(

                camera.fov,

                target,

                smoothFactor(
                    7,
                    delta
                )

            );

        camera.updateProjectionMatrix();

    }

    function updateUnderwater(
        delta,
        paused
    ) {

        const target =
            (
                !paused &&
                player.userData
                    .isUnderwater
            )
                ? 1
                : 0;

        state.underwaterOpacity =
            THREE.MathUtils.lerp(

                state
                    .underwaterOpacity,

                target,

                smoothFactor(
                    8,
                    delta
                )

            );

        underwaterOverlay
            .style
            .opacity =
            String(
                state
                    .underwaterOpacity
            );

    }

    function update(
        delta,
        paused = false
    ) {

        if (
            !paused
        ) {

            updateWalkDistance(
                delta
            );

            updateVerticalMovement(
                delta
            );

        }

        const pitch =
            getPitch();

        const bob =
            getViewBob();

        if (
            mode !==
            CAMERA_MODES.FIRST_PERSON
        ) {

            ensureThirdPersonCameraParent();

        }

        switch (
            mode
        ) {

            case CAMERA_MODES
                .THIRD_PERSON_BACK:

                applyThirdPersonBack(
                    pitch
                );

                break;

            case CAMERA_MODES
                .THIRD_PERSON_FRONT:

                applyThirdPersonFront(
                    pitch
                );

                break;

            case CAMERA_MODES
                .SHOULDER:

                applyShoulder(
                    pitch
                );

                break;

            default:

                applyFirstPerson(
                    pitch,
                    bob
                );

                break;

        }

        updateFOV(
            delta,
            paused
        );

        updateUnderwater(
            delta,
            paused
        );

    }

    function enforceBeforeRender() {

        if (
            mode !==
            CAMERA_MODES.FIRST_PERSON
        ) {
            return;
        }

        // Ultima linha de defesa da primeira pessoa: esta rotina roda
        // imediatamente antes do renderer.render(), depois de todos os outros
        // sistemas do frame. Assim nenhuma alteracao tardia pode deixar a
        // camera fora do player ou apontando para uma transformacao invalida.
        const worldParent =
            player.parent || null;

        if (
            worldParent &&
            camera.parent !== worldParent
        ) {
            worldParent.add(camera);
        }

        player.rotation.x = 0;
        player.rotation.z = 0;

        const eyeHeightValue =
            Number(player.userData?.eyeHeight);

        const eyeHeight =
            clamp(
                Number.isFinite(eyeHeightValue)
                    ? eyeHeightValue
                    : 1.6,
                0.35,
                2.05
            );

        const pitchValue =
            Number(
                typeof keys?.getLookPitch === 'function'
                    ? keys.getLookPitch()
                    : 0
            );

        const yawValue =
            Number(
                typeof keys?.getLookYaw === 'function'
                    ? keys.getLookYaw()
                    : player.rotation.y
            );

        const maxPitch =
            Math.PI / 2 - 0.01;

        const safePitch =
            clamp(
                Number.isFinite(pitchValue)
                    ? pitchValue
                    : 0,
                -maxPitch,
                maxPitch
            );

        const safeYaw =
            Number.isFinite(yawValue)
                ? yawValue
                : (Number(player.rotation.y) || 0);

        // Camera e player ficam como irmaos no mesmo parent; por isso usamos
        // diretamente as coordenadas locais do player, eliminando qualquer
        // matriz herdada/stale do rig visual.
        camera.position.set(
            player.position.x,
            player.position.y + eyeHeight,
            player.position.z
        );

        camera.rotation.order = 'YXZ';
        camera.rotation.set(
            safePitch,
            safeYaw,
            0,
            'YXZ'
        );

        camera.up.set(0, 1, 0);
        camera.scale.set(1, 1, 1);
        camera.layers.enableAll();
        camera.matrixAutoUpdate = true;

        let projectionDirty = false;

        if (
            !Number.isFinite(camera.near) ||
            camera.near <= 0 ||
            camera.near > 0.05
        ) {
            camera.near = 0.025;
            projectionDirty = true;
        }

        if (
            !Number.isFinite(camera.far) ||
            camera.far < 600
        ) {
            camera.far = 600;
            projectionDirty = true;
        }

        if (projectionDirty) {
            camera.updateProjectionMatrix();
        }

        player.updateMatrixWorld(true);
        camera.updateMatrix();
        camera.updateMatrixWorld(true);

        // Mantemos um snapshot de diagnostico sem poluir a UI. Se ainda houver
        // problema, os valores podem ser inspecionados pelo console.
        window.__PROJECT_MINECRAFT_CAMERA_DEBUG = {
            version: 'FIRST-PERSON-V3',
            mode,
            player: {
                x: player.position.x,
                y: player.position.y,
                z: player.position.z,
                yaw: player.rotation.y
            },
            camera: {
                x: camera.position.x,
                y: camera.position.y,
                z: camera.position.z,
                pitch: camera.rotation.x,
                yaw: camera.rotation.y,
                near: camera.near,
                far: camera.far,
                layers: camera.layers.mask
            }
        };

    }

    return {

        prepareForPlayerUpdate,

        enforceBeforeRender,

        capturePlayerEyeHeight,

        update,

        getMode() {

            return mode;

        },

        isFirstPerson() {

            return (
                mode ===
                CAMERA_MODES
                    .FIRST_PERSON
            );

        },

        isShoulder() {

            return (
                mode ===
                CAMERA_MODES
                    .SHOULDER
            );

        },

        dispose() {

            window.removeEventListener(

                'project-minecraft-perspective-cycle',

                cycleMode

            );

            clearTimeout(
                labelTimeout
            );

            underwaterOverlay.remove();

            label.remove();

        }

    };

}
