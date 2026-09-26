import * as THREE from 'three';

import {
    getPlayerModelParts,
    resetPlayerModelPose
} from './player_model.js';

import {
    COMBAT_ATTACKS,
    getWeaponProfile,
    isCombatAnimation
} from '../combat/combat_definitions.js';

const ACTION_DURATION = {
    mine: 0.285,
    place: 0.20,
    attack: 0.42,
    ...Object.fromEntries(
        Object.entries(COMBAT_ATTACKS).map(([id, attack]) => [id, attack.duration])
    )
};

const HAND_BASE = {
    x: 0.80,
    y: -0.35,
    z: -0.78,

    modelRotX: 0,
    modelRotY: Math.PI,
    modelRotZ: 0,

    armX: 0.52,
    armY: -0.10,
    armZ: 0.20
};

const BONES = [
    'head',
    'body',
    'rightArm',
    'leftArm',
    'rightLeg',
    'leftLeg'
];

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

function smoothstep(
    value
) {

    const t =
        clamp(
            value,
            0,
            1
        );

    return (
        t *
        t *
        (
            3 -
            2 *
            t
        )
    );

}

function smootherstep(
    value
) {

    const t =
        clamp(
            value,
            0,
            1
        );

    return (
        t *
        t *
        t *
        (
            t *
            (
                t *
                6 -
                15
            ) +
            10
        )
    );

}

function pulse(
    progress
) {

    return Math.sin(
        clamp(
            progress,
            0,
            1
        ) *
        Math.PI
    );

}

function createTransform() {

    return {
        px: 0,
        py: 0,
        pz: 0,

        rx: 0,
        ry: 0,
        rz: 0
    };

}

function createPose() {

    const pose = {
        rig:
            createTransform(),

        bones:
            {}
    };

    for (
        const name
        of BONES
    ) {

        pose.bones[name] =
            createTransform();

    }

    return pose;

}

function clonePose(
    pose
) {

    const result =
        createPose();

    Object.assign(
        result.rig,
        pose.rig
    );

    for (
        const name
        of BONES
    ) {

        Object.assign(
            result.bones[name],
            pose.bones[name]
        );

    }

    return result;

}

function setTransform(
    pose,
    bone,
    values
) {

    const target =
        bone === 'rig'
            ? pose.rig
            : pose.bones[bone];

    if (
        !target
    ) {

        return pose;

    }

    Object.assign(
        target,
        values
    );

    return pose;

}

function lerpTransform(
    output,
    a,
    b,
    alpha
) {

    output.px =
        THREE.MathUtils.lerp(
            a.px,
            b.px,
            alpha
        );

    output.py =
        THREE.MathUtils.lerp(
            a.py,
            b.py,
            alpha
        );

    output.pz =
        THREE.MathUtils.lerp(
            a.pz,
            b.pz,
            alpha
        );

    output.rx =
        THREE.MathUtils.lerp(
            a.rx,
            b.rx,
            alpha
        );

    output.ry =
        THREE.MathUtils.lerp(
            a.ry,
            b.ry,
            alpha
        );

    output.rz =
        THREE.MathUtils.lerp(
            a.rz,
            b.rz,
            alpha
        );

}

function lerpPose(
    a,
    b,
    alpha
) {

    const output =
        createPose();

    lerpTransform(
        output.rig,
        a.rig,
        b.rig,
        alpha
    );

    for (
        const name
        of BONES
    ) {

        lerpTransform(
            output.bones[name],
            a.bones[name],
            b.bones[name],
            alpha
        );

    }

    return output;

}

function addTransform(
    target,
    source,
    weight
) {

    target.px +=
        source.px *
        weight;

    target.py +=
        source.py *
        weight;

    target.pz +=
        source.pz *
        weight;

    target.rx +=
        source.rx *
        weight;

    target.ry +=
        source.ry *
        weight;

    target.rz +=
        source.rz *
        weight;

}

function addPose(
    base,
    overlay,
    weight = 1
) {

    addTransform(
        base.rig,
        overlay.rig,
        weight
    );

    for (
        const name
        of BONES
    ) {

        addTransform(
            base.bones[name],
            overlay.bones[name],
            weight
        );

    }

    return base;

}

function frame(
    at,
    pose
) {

    return {
        at,
        pose
    };

}

function sampleClip(
    clip,
    elapsed
) {

    if (
        !clip ||
        clip.frames.length ===
            0
    ) {

        return createPose();

    }

    let normalized =
        0;

    if (
        clip.loop
    ) {

        const wrapped =
            (
                elapsed %
                clip.duration +
                clip.duration
            ) %
            clip.duration;

        normalized =
            wrapped /
            clip.duration;

    }
    else {

        normalized =
            clamp(
                elapsed /
                    clip.duration,
                0,
                1
            );

    }

    if (
        clip.frames.length ===
        1
    ) {

        return clonePose(
            clip.frames[0].pose
        );

    }

    let first =
        clip.frames[0];

    let second =
        clip.frames[
            clip.frames.length -
            1
        ];

    for (
        let index = 0;
        index <
        clip.frames.length - 1;
        index++
    ) {

        const current =
            clip.frames[index];

        const next =
            clip.frames[
                index + 1
            ];

        if (
            normalized >=
                current.at &&
            normalized <=
                next.at
        ) {

            first =
                current;

            second =
                next;

            break;

        }

    }

    const range =
        Math.max(
            0.00001,
            second.at -
                first.at
        );

    let local =
        (
            normalized -
            first.at
        ) /
        range;

    local =
        clip.linear
            ? clamp(
                local,
                0,
                1
            )
            : smootherstep(
                local
            );

    return lerpPose(
        first.pose,
        second.pose,
        local
    );

}

function createIdleClip() {

    const start =
        createPose();

    setTransform(
        start,
        'rightArm',
        {
            rz: 0.025
        }
    );

    setTransform(
        start,
        'leftArm',
        {
            rz: -0.025
        }
    );

    const breathe =
        clonePose(
            start
        );

    setTransform(
        breathe,
        'rig',
        {
            py: 0.007
        }
    );

    setTransform(
        breathe,
        'body',
        {
            rx: 0.009
        }
    );

    setTransform(
        breathe,
        'rightArm',
        {
            rz: 0.035,
            rx: 0.010
        }
    );

    setTransform(
        breathe,
        'leftArm',
        {
            rz: -0.035,
            rx: 0.010
        }
    );

    return {
        duration: 2.8,
        loop: true,

        frames: [
            frame(
                0,
                start
            ),

            frame(
                0.5,
                breathe
            ),

            frame(
                1,
                start
            )
        ]
    };

}

function createWalkClip() {

    const contactRight =
        createPose();

    setTransform(
        contactRight,
        'rig',
        {
            py: 0,
            rz: 0.010
        }
    );

    setTransform(
        contactRight,
        'body',
        {
            ry: -0.055,
            rz: -0.010
        }
    );

    setTransform(
        contactRight,
        'rightLeg',
        {
            rx: 0.68
        }
    );

    setTransform(
        contactRight,
        'leftLeg',
        {
            rx: -0.62
        }
    );

    setTransform(
        contactRight,
        'rightArm',
        {
            rx: -0.54,
            rz: 0.035
        }
    );

    setTransform(
        contactRight,
        'leftArm',
        {
            rx: 0.54,
            rz: -0.035
        }
    );

    const downRight =
        createPose();

    setTransform(
        downRight,
        'rig',
        {
            py: -0.026,
            rz: 0.008
        }
    );

    setTransform(
        downRight,
        'body',
        {
            ry: -0.028,
            rx: 0.018
        }
    );

    setTransform(
        downRight,
        'rightLeg',
        {
            rx: 0.30
        }
    );

    setTransform(
        downRight,
        'leftLeg',
        {
            rx: -0.24
        }
    );

    setTransform(
        downRight,
        'rightArm',
        {
            rx: -0.27
        }
    );

    setTransform(
        downRight,
        'leftArm',
        {
            rx: 0.27
        }
    );

    const passRight =
        createPose();

    setTransform(
        passRight,
        'rig',
        {
            py: 0.023
        }
    );

    setTransform(
        passRight,
        'body',
        {
            rx: 0.012
        }
    );

    setTransform(
        passRight,
        'rightLeg',
        {
            rx: -0.10
        }
    );

    setTransform(
        passRight,
        'leftLeg',
        {
            rx: 0.14
        }
    );

    setTransform(
        passRight,
        'rightArm',
        {
            rx: 0.08
        }
    );

    setTransform(
        passRight,
        'leftArm',
        {
            rx: -0.08
        }
    );

    const upRight =
        createPose();

    setTransform(
        upRight,
        'rig',
        {
            py: 0.036,
            rz: -0.004
        }
    );

    setTransform(
        upRight,
        'body',
        {
            ry: 0.025
        }
    );

    setTransform(
        upRight,
        'rightLeg',
        {
            rx: -0.42
        }
    );

    setTransform(
        upRight,
        'leftLeg',
        {
            rx: 0.46
        }
    );

    setTransform(
        upRight,
        'rightArm',
        {
            rx: 0.35
        }
    );

    setTransform(
        upRight,
        'leftArm',
        {
            rx: -0.35
        }
    );

    const contactLeft =
        createPose();

    setTransform(
        contactLeft,
        'rig',
        {
            py: 0,
            rz: -0.010
        }
    );

    setTransform(
        contactLeft,
        'body',
        {
            ry: 0.055,
            rz: 0.010
        }
    );

    setTransform(
        contactLeft,
        'rightLeg',
        {
            rx: -0.62
        }
    );

    setTransform(
        contactLeft,
        'leftLeg',
        {
            rx: 0.68
        }
    );

    setTransform(
        contactLeft,
        'rightArm',
        {
            rx: 0.54,
            rz: 0.035
        }
    );

    setTransform(
        contactLeft,
        'leftArm',
        {
            rx: -0.54,
            rz: -0.035
        }
    );

    const downLeft =
        createPose();

    setTransform(
        downLeft,
        'rig',
        {
            py: -0.026,
            rz: -0.008
        }
    );

    setTransform(
        downLeft,
        'body',
        {
            ry: 0.028,
            rx: 0.018
        }
    );

    setTransform(
        downLeft,
        'rightLeg',
        {
            rx: -0.24
        }
    );

    setTransform(
        downLeft,
        'leftLeg',
        {
            rx: 0.30
        }
    );

    setTransform(
        downLeft,
        'rightArm',
        {
            rx: 0.27
        }
    );

    setTransform(
        downLeft,
        'leftArm',
        {
            rx: -0.27
        }
    );

    const passLeft =
        clonePose(
            passRight
        );

    setTransform(
        passLeft,
        'rightLeg',
        {
            rx: 0.14
        }
    );

    setTransform(
        passLeft,
        'leftLeg',
        {
            rx: -0.10
        }
    );

    setTransform(
        passLeft,
        'rightArm',
        {
            rx: -0.08
        }
    );

    setTransform(
        passLeft,
        'leftArm',
        {
            rx: 0.08
        }
    );

    const upLeft =
        createPose();

    setTransform(
        upLeft,
        'rig',
        {
            py: 0.036,
            rz: 0.004
        }
    );

    setTransform(
        upLeft,
        'body',
        {
            ry: -0.025
        }
    );

    setTransform(
        upLeft,
        'rightLeg',
        {
            rx: 0.46
        }
    );

    setTransform(
        upLeft,
        'leftLeg',
        {
            rx: -0.42
        }
    );

    setTransform(
        upLeft,
        'rightArm',
        {
            rx: -0.35
        }
    );

    setTransform(
        upLeft,
        'leftArm',
        {
            rx: 0.35
        }
    );

    return {
        duration: 0.72,
        loop: true,

        frames: [
            frame(0, contactRight),
            frame(0.10, downRight),
            frame(0.25, passRight),
            frame(0.38, upRight),
            frame(0.5, contactLeft),
            frame(0.60, downLeft),
            frame(0.75, passLeft),
            frame(0.88, upLeft),
            frame(1, contactRight)
        ]
    };

}

function createRunClip() {

    const rightContact =
        createPose();

    setTransform(
        rightContact,
        'rig',
        {
            py: 0.018,
            rx: 0.065,
            rz: 0.018
        }
    );

    setTransform(
        rightContact,
        'body',
        {
            rx: 0.125,
            ry: -0.085
        }
    );

    setTransform(
        rightContact,
        'head',
        {
            rx: -0.045
        }
    );

    setTransform(
        rightContact,
        'rightLeg',
        {
            rx: 1.02
        }
    );

    setTransform(
        rightContact,
        'leftLeg',
        {
            rx: -0.90
        }
    );

    setTransform(
        rightContact,
        'rightArm',
        {
            rx: -1.02,
            rz: 0.065
        }
    );

    setTransform(
        rightContact,
        'leftArm',
        {
            rx: 0.92,
            rz: -0.065
        }
    );

    const flightRight =
        createPose();

    setTransform(
        flightRight,
        'rig',
        {
            py: 0.072,
            rx: 0.070
        }
    );

    setTransform(
        flightRight,
        'body',
        {
            rx: 0.13
        }
    );

    setTransform(
        flightRight,
        'head',
        {
            rx: -0.05
        }
    );

    setTransform(
        flightRight,
        'rightLeg',
        {
            rx: -0.05
        }
    );

    setTransform(
        flightRight,
        'leftLeg',
        {
            rx: 0.16
        }
    );

    setTransform(
        flightRight,
        'rightArm',
        {
            rx: -0.08,
            rz: 0.04
        }
    );

    setTransform(
        flightRight,
        'leftArm',
        {
            rx: 0.14,
            rz: -0.04
        }
    );

    const leftContact =
        createPose();

    setTransform(
        leftContact,
        'rig',
        {
            py: 0.018,
            rx: 0.065,
            rz: -0.018
        }
    );

    setTransform(
        leftContact,
        'body',
        {
            rx: 0.125,
            ry: 0.085
        }
    );

    setTransform(
        leftContact,
        'head',
        {
            rx: -0.045
        }
    );

    setTransform(
        leftContact,
        'rightLeg',
        {
            rx: -0.90
        }
    );

    setTransform(
        leftContact,
        'leftLeg',
        {
            rx: 1.02
        }
    );

    setTransform(
        leftContact,
        'rightArm',
        {
            rx: 0.92,
            rz: 0.065
        }
    );

    setTransform(
        leftContact,
        'leftArm',
        {
            rx: -1.02,
            rz: -0.065
        }
    );

    const flightLeft =
        clonePose(
            flightRight
        );

    setTransform(
        flightLeft,
        'rightLeg',
        {
            rx: 0.16
        }
    );

    setTransform(
        flightLeft,
        'leftLeg',
        {
            rx: -0.05
        }
    );

    setTransform(
        flightLeft,
        'rightArm',
        {
            rx: 0.14,
            rz: 0.04
        }
    );

    setTransform(
        flightLeft,
        'leftArm',
        {
            rx: -0.08,
            rz: -0.04
        }
    );

    return {
        duration: 0.47,
        loop: true,

        frames: [
            frame(0, rightContact),
            frame(0.25, flightRight),
            frame(0.5, leftContact),
            frame(0.75, flightLeft),
            frame(1, rightContact)
        ]
    };

}

function createCrouchIdleClip() {

    const upperDrop =
        -0.155;

    const start =
        createPose();

    setTransform(
        start,
        'rig',
        {
            py: 0.026,
            rx: 0.175
        }
    );

    setTransform(
        start,
        'body',
        {
            py: upperDrop,
            rx: 0.095
        }
    );

    setTransform(
        start,
        'head',
        {
            py: upperDrop,

            rx: -0.125
        }
    );

    setTransform(
        start,
        'rightArm',
        {
            py: upperDrop,
            rx: 0.065,
            rz: 0.028
        }
    );

    setTransform(
        start,
        'leftArm',
        {
            py: upperDrop,
            rx: 0.065,
            rz: -0.028
        }
    );

    setTransform(
        start,
        'rightLeg',
        {
            rx: -0.19
        }
    );

    setTransform(
        start,
        'leftLeg',
        {
            rx: -0.19
        }
    );

    const breathe =
        clonePose(
            start
        );

    breathe.rig.py =
        0.030;

    breathe.rig.rx =
        0.180;

    breathe.bones.body.rx =
        0.102;

    breathe.bones.head.rx =
        -0.128;

    return {
        duration: 2.2,
        loop: true,

        frames: [
            frame(0, start),
            frame(0.5, breathe),
            frame(1, start)
        ]
    };

}

function createCrouchWalkClip() {

    const upperDrop =
        -0.155;

    const right =
        createPose();

    setTransform(
        right,
        'rig',
        {
            py: 0.030,
            rx: 0.175,
            rz: 0.008
        }
    );

    setTransform(
        right,
        'body',
        {
            py: upperDrop,
            rx: 0.100,
            ry: -0.035
        }
    );

    setTransform(
        right,
        'head',
        {
            py: upperDrop,
            rx: -0.127,
            ry: 0.012
        }
    );

    setTransform(
        right,
        'rightArm',
        {
            py: upperDrop,
            rx: -0.15,
            rz: 0.03
        }
    );

    setTransform(
        right,
        'leftArm',
        {
            py: upperDrop,
            rx: 0.28,
            rz: -0.03
        }
    );

    setTransform(
        right,
        'rightLeg',
        {
            rx: 0.16
        }
    );

    setTransform(
        right,
        'leftLeg',
        {
            rx: -0.42
        }
    );

    const middle =
        createPose();

    setTransform(
        middle,
        'rig',
        {
            py: 0.042,
            rx: 0.175
        }
    );

    setTransform(
        middle,
        'body',
        {
            py: upperDrop,
            rx: 0.095
        }
    );

    setTransform(
        middle,
        'head',
        {
            py: upperDrop,
            rx: -0.125
        }
    );

    setTransform(
        middle,
        'rightArm',
        {
            py: upperDrop,
            rx: 0.06,
            rz: 0.028
        }
    );

    setTransform(
        middle,
        'leftArm',
        {
            py: upperDrop,
            rx: 0.06,
            rz: -0.028
        }
    );

    setTransform(
        middle,
        'rightLeg',
        {
            rx: -0.18
        }
    );

    setTransform(
        middle,
        'leftLeg',
        {
            rx: -0.18
        }
    );

    const left =
        createPose();

    setTransform(
        left,
        'rig',
        {
            py: 0.030,
            rx: 0.175,
            rz: -0.008
        }
    );

    setTransform(
        left,
        'body',
        {
            py: upperDrop,
            rx: 0.100,
            ry: 0.035
        }
    );

    setTransform(
        left,
        'head',
        {
            py: upperDrop,
            rx: -0.127,
            ry: -0.012
        }
    );

    setTransform(
        left,
        'rightArm',
        {
            py: upperDrop,
            rx: 0.28,
            rz: 0.03
        }
    );

    setTransform(
        left,
        'leftArm',
        {
            py: upperDrop,
            rx: -0.15,
            rz: -0.03
        }
    );

    setTransform(
        left,
        'rightLeg',
        {
            rx: -0.42
        }
    );

    setTransform(
        left,
        'leftLeg',
        {
            rx: 0.16
        }
    );

    return {
        duration: 0.92,
        loop: true,

        frames: [
            frame(0, right),
            frame(0.25, middle),
            frame(0.5, left),
            frame(0.75, middle),
            frame(1, right)
        ]
    };

}

function createJumpClip() {

    const anticipate =
        createPose();

    setTransform(
        anticipate,
        'rig',
        {
            py: -0.045,
            rx: 0.025
        }
    );

    setTransform(
        anticipate,
        'body',
        {
            rx: 0.065
        }
    );

    setTransform(
        anticipate,
        'rightLeg',
        {
            rx: -0.14
        }
    );

    setTransform(
        anticipate,
        'leftLeg',
        {
            rx: -0.14
        }
    );

    setTransform(
        anticipate,
        'rightArm',
        {
            rx: 0.02,
            ry: 0,
            rz: 0.10
        }
    );

    setTransform(
        anticipate,
        'leftArm',
        {
            rx: 0.02,
            ry: 0,
            rz: -0.10
        }
    );

    const launch =
        createPose();

    setTransform(
        launch,
        'rig',
        {
            py: 0.040,
            rx: -0.012
        }
    );

    setTransform(
        launch,
        'body',
        {
            rx: -0.015
        }
    );

    setTransform(
        launch,
        'rightArm',
        {
            rx: -0.04,
            ry: 0,
            rz: -0.30
        }
    );

    setTransform(
        launch,
        'leftArm',
        {
            rx: -0.04,
            ry: 0,
            rz: 0.30
        }
    );

    setTransform(
        launch,
        'rightLeg',
        {
            rx: 0.16,
            rz: 0.025
        }
    );

    setTransform(
        launch,
        'leftLeg',
        {
            rx: 0.16,
            rz: -0.025
        }
    );

    return {
        duration: 0.22,
        loop: false,

        frames: [
            frame(0, anticipate),
            frame(0.25, anticipate),
            frame(1, launch)
        ]
    };

}

function createFallClip() {

    const a =
        createPose();

    setTransform(
        a,
        'body',
        {
            rx: -0.012
        }
    );

    setTransform(
        a,
        'rightArm',
        {
            rx: 0.06,
            rz: -0.52
        }
    );

    setTransform(
        a,
        'leftArm',
        {
            rx: 0.06,
            rz: 0.52
        }
    );

    setTransform(
        a,
        'rightLeg',
        {
            rx: -0.10,
            rz: 0.025
        }
    );

    setTransform(
        a,
        'leftLeg',
        {
            rx: 0.12,
            rz: -0.025
        }
    );

    const b =
        clonePose(
            a
        );

    setTransform(
        b,
        'rightArm',
        {
            rx: 0.10,
            rz: -0.58
        }
    );

    setTransform(
        b,
        'leftArm',
        {
            rx: 0.10,
            rz: 0.58
        }
    );

    setTransform(
        b,
        'rightLeg',
        {
            rx: -0.05,
            rz: 0.035
        }
    );

    setTransform(
        b,
        'leftLeg',
        {
            rx: 0.07,
            rz: -0.035
        }
    );

    return {
        duration: 1.25,
        loop: true,

        frames: [
            frame(0, a),
            frame(0.5, b),
            frame(1, a)
        ]
    };

}

function createLandClip() {

    const neutral =
        createPose();

    setTransform(
        neutral,
        'rightArm',
        {
            rz: -0.24
        }
    );

    setTransform(
        neutral,
        'leftArm',
        {
            rz: 0.24
        }
    );

    const impact =
        createPose();

    setTransform(
        impact,
        'rig',
        {
            py: -0.12,
            rx: 0.045
        }
    );

    setTransform(
        impact,
        'body',
        {
            rx: 0.12
        }
    );

    setTransform(
        impact,
        'head',
        {
            rx: -0.035
        }
    );

    setTransform(
        impact,
        'rightLeg',
        {
            rx: -0.19
        }
    );

    setTransform(
        impact,
        'leftLeg',
        {
            rx: -0.19
        }
    );

    setTransform(
        impact,
        'rightArm',
        {
            rx: 0.12,
            rz: -0.12
        }
    );

    setTransform(
        impact,
        'leftArm',
        {
            rx: 0.12,
            rz: 0.12
        }
    );

    const rebound =
        createPose();

    setTransform(
        rebound,
        'rig',
        {
            py: 0.025
        }
    );

    return {
        duration: 0.27,
        loop: false,

        frames: [
            frame(0, neutral),
            frame(0.18, impact),
            frame(0.48, rebound),
            frame(1, createPose())
        ]
    };

}

function createSwimClip(
    fast = false
) {

    const amplitude =
        fast
            ? 1.35
            : 1.05;

    const right =
        createPose();

    setTransform(
        right,
        'rig',
        {
            py: 0.52,
            rx: 1.18
        }
    );

    setTransform(
        right,
        'body',
        {
            rx: -0.05
        }
    );

    setTransform(
        right,
        'rightArm',
        {
            rx: -amplitude,
            rz: 0.13
        }
    );

    setTransform(
        right,
        'leftArm',
        {
            rx:
                amplitude *
                0.72,

            rz: -0.13
        }
    );

    setTransform(
        right,
        'rightLeg',
        {
            rx:
                amplitude *
                0.24
        }
    );

    setTransform(
        right,
        'leftLeg',
        {
            rx:
                -amplitude *
                0.24
        }
    );

    const middle =
        createPose();

    setTransform(
        middle,
        'rig',
        {
            py: 0.54,
            rx: 1.20
        }
    );

    setTransform(
        middle,
        'rightArm',
        {
            rx: -0.20,
            rz: 0.06
        }
    );

    setTransform(
        middle,
        'leftArm',
        {
            rx: -0.20,
            rz: -0.06
        }
    );

    const left =
        createPose();

    setTransform(
        left,
        'rig',
        {
            py: 0.52,
            rx: 1.18
        }
    );

    setTransform(
        left,
        'body',
        {
            rx: -0.05
        }
    );

    setTransform(
        left,
        'rightArm',
        {
            rx:
                amplitude *
                0.72,

            rz: 0.13
        }
    );

    setTransform(
        left,
        'leftArm',
        {
            rx: -amplitude,
            rz: -0.13
        }
    );

    setTransform(
        left,
        'rightLeg',
        {
            rx:
                -amplitude *
                0.24
        }
    );

    setTransform(
        left,
        'leftLeg',
        {
            rx:
                amplitude *
                0.24
        }
    );

    return {
        duration:
            fast
                ? 0.58
                : 0.82,

        loop: true,

        frames: [
            frame(0, right),
            frame(0.25, middle),
            frame(0.5, left),
            frame(0.75, middle),
            frame(1, right)
        ]
    };

}

function createMineClip() {

    const neutral =
        createPose();

    const windup =
        createPose();

    setTransform(
        windup,
        'rig',
        {
            ry: 0.025
        }
    );

    setTransform(
        windup,
        'body',
        {
            ry: 0.16
        }
    );

    setTransform(
        windup,
        'rightArm',
        {
            rx: -0.72,
            ry: -0.08,
            rz: 0.08
        }
    );

    setTransform(
        windup,
        'head',
        {
            ry: -0.055
        }
    );

    const impact =
        createPose();

    setTransform(
        impact,
        'rig',
        {
            ry: -0.07,
            rz: -0.018
        }
    );

    setTransform(
        impact,
        'body',
        {
            ry: -0.26,
            rx: 0.045
        }
    );

    setTransform(
        impact,
        'rightArm',
        {
            rx: -1.76,
            ry: -0.18,
            rz: -0.14
        }
    );

    setTransform(
        impact,
        'leftArm',
        {
            rx: 0.08
        }
    );

    setTransform(
        impact,
        'head',
        {
            ry: 0.13
        }
    );

    const follow =
        createPose();

    setTransform(
        follow,
        'body',
        {
            ry: -0.12
        }
    );

    setTransform(
        follow,
        'rightArm',
        {
            rx: -1.05,
            rz: -0.07
        }
    );

    setTransform(
        follow,
        'head',
        {
            ry: 0.05
        }
    );

    return {
        duration:
            ACTION_DURATION.mine,

        loop: false,

        frames: [
            frame(0, neutral),
            frame(0.14, windup),
            frame(0.46, impact),
            frame(0.67, follow),
            frame(1, neutral)
        ]
    };

}

function createAttackClip() {

    const neutral =
        createPose();

    const windup =
        createPose();

    setTransform(
        windup,
        'rig',
        {
            ry: 0.10,
            rz: 0.02
        }
    );

    setTransform(
        windup,
        'body',
        {
            ry: 0.42,
            rx: -0.04
        }
    );

    setTransform(
        windup,
        'rightArm',
        {
            rx: -1.05,
            ry: 0.34,
            rz: 0.46
        }
    );

    setTransform(
        windup,
        'leftArm',
        {
            rx: 0.20,
            rz: -0.16
        }
    );

    const sweep =
        createPose();

    setTransform(
        sweep,
        'rig',
        {
            ry: -0.12,
            rz: -0.03
        }
    );

    setTransform(
        sweep,
        'body',
        {
            ry: -0.58,
            rx: 0.09
        }
    );

    setTransform(
        sweep,
        'rightArm',
        {
            rx: -1.58,
            ry: -0.72,
            rz: -0.58
        }
    );

    setTransform(
        sweep,
        'leftArm',
        {
            rx: -0.24,
            ry: 0.10,
            rz: 0.18
        }
    );

    setTransform(
        sweep,
        'head',
        {
            ry: 0.18
        }
    );

    const follow =
        createPose();

    setTransform(
        follow,
        'body',
        {
            ry: -0.28,
            rx: 0.04
        }
    );

    setTransform(
        follow,
        'rightArm',
        {
            rx: -1.18,
            ry: -0.40,
            rz: -0.30
        }
    );

    return {
        duration:
            ACTION_DURATION.attack,

        loop: false,

        frames: [
            frame(0, neutral),
            frame(0.22, windup),
            frame(0.50, sweep),
            frame(0.72, follow),
            frame(1, neutral)
        ]
    };

}

const COMBAT_CLIP_CONFIGS = Object.freeze({
    combatSlash1: Object.freeze({
        windup: {
            rig: { ry: 0.12, rz: 0.025 }, body: { ry: 0.48, rx: -0.045 },
            rightArm: { rx: -1.12, ry: 0.38, rz: 0.54 }, leftArm: { rx: 0.18, rz: -0.18 }, head: { ry: -0.10 }
        },
        impact: {
            rig: { ry: -0.15, rz: -0.035 }, body: { ry: -0.66, rx: 0.10 },
            rightArm: { rx: -1.60, ry: -0.82, rz: -0.66 }, leftArm: { rx: -0.28, ry: 0.12, rz: 0.22 }, head: { ry: 0.20 }
        },
        follow: {
            rig: { ry: -0.06 }, body: { ry: -0.34, rx: 0.035 },
            rightArm: { rx: -1.23, ry: -0.48, rz: -0.34 }, leftArm: { rx: -0.12, rz: 0.10 }, head: { ry: 0.08 }
        },
        timing: [0.20, 0.50, 0.73]
    }),
    combatSlash2: Object.freeze({
        windup: {
            rig: { ry: -0.10, rz: -0.022 }, body: { ry: -0.44, rx: -0.02 },
            rightArm: { rx: -1.22, ry: -0.58, rz: -0.46 }, leftArm: { rx: 0.10, ry: 0.08, rz: 0.18 }, head: { ry: 0.10 }
        },
        impact: {
            rig: { ry: 0.16, rz: 0.032 }, body: { ry: 0.64, rx: 0.075 },
            rightArm: { rx: -1.52, ry: 0.84, rz: 0.60 }, leftArm: { rx: -0.25, ry: -0.12, rz: -0.19 }, head: { ry: -0.18 }
        },
        follow: {
            rig: { ry: 0.055 }, body: { ry: 0.31, rx: 0.03 },
            rightArm: { rx: -1.20, ry: 0.44, rz: 0.31 }, leftArm: { rx: -0.10, rz: -0.08 }, head: { ry: -0.07 }
        },
        timing: [0.18, 0.47, 0.72]
    }),
    combatSlash3: Object.freeze({
        windup: {
            rig: { ry: 0.035, rx: -0.035 }, body: { ry: 0.16, rx: -0.11 },
            rightArm: { rx: -2.28, ry: 0.10, rz: 0.24 }, leftArm: { rx: -0.32, rz: -0.12 }, head: { rx: -0.08, ry: -0.04 }
        },
        impact: {
            rig: { ry: -0.045, rx: 0.075, pz: -0.035 }, body: { ry: -0.24, rx: 0.24 },
            rightArm: { rx: -0.52, ry: -0.30, rz: -0.20 }, leftArm: { rx: 0.34, rz: 0.16 }, head: { rx: 0.11, ry: 0.08 }
        },
        follow: {
            rig: { rx: 0.025 }, body: { ry: -0.13, rx: 0.09 },
            rightArm: { rx: -0.86, ry: -0.20, rz: -0.12 }, leftArm: { rx: 0.16, rz: 0.08 }
        },
        timing: [0.30, 0.56, 0.78]
    }),
    combatThrust: Object.freeze({
        windup: {
            rig: { ry: 0.06, pz: 0.025 }, body: { ry: 0.24, rx: -0.045 },
            rightArm: { rx: -1.22, ry: 0.18, rz: 0.20 }, leftArm: { rx: 0.20, rz: -0.13 }, head: { ry: -0.08 }
        },
        impact: {
            rig: { ry: -0.035, pz: -0.095, rx: 0.035 }, body: { ry: -0.12, rx: 0.115 },
            rightArm: { rx: -1.56, ry: -0.04, rz: -0.04 }, leftArm: { rx: -0.20, rz: 0.10 }, head: { rx: 0.05, ry: 0.05 }
        },
        follow: {
            rig: { pz: -0.045 }, body: { ry: -0.06, rx: 0.055 },
            rightArm: { rx: -1.36, ry: -0.03, rz: -0.03 }, leftArm: { rx: -0.08, rz: 0.05 }
        },
        timing: [0.24, 0.50, 0.75]
    }),
    combatHeavy: Object.freeze({
        windup: {
            rig: { ry: 0.11, rx: -0.05 }, body: { ry: 0.42, rx: -0.16 },
            rightArm: { rx: -2.44, ry: 0.26, rz: 0.50 }, leftArm: { rx: -1.05, ry: -0.18, rz: -0.22 }, head: { rx: -0.13, ry: -0.08 }
        },
        impact: {
            rig: { ry: -0.16, rx: 0.11, pz: -0.055 }, body: { ry: -0.46, rx: 0.31 },
            rightArm: { rx: -0.30, ry: -0.54, rz: -0.42 }, leftArm: { rx: 0.34, ry: 0.12, rz: 0.18 }, head: { rx: 0.16, ry: 0.12 }
        },
        follow: {
            rig: { ry: -0.06, rx: 0.04 }, body: { ry: -0.20, rx: 0.13 },
            rightArm: { rx: -0.72, ry: -0.34, rz: -0.24 }, leftArm: { rx: 0.15, rz: 0.08 }
        },
        timing: [0.37, 0.61, 0.82]
    }),
    combatAir: Object.freeze({
        windup: {
            rig: { ry: 0.09, rx: -0.035 }, body: { ry: 0.34, rx: 0.02 },
            rightArm: { rx: -1.76, ry: 0.30, rz: 0.44 }, leftArm: { rx: -0.24, rz: -0.15 },
            rightLeg: { rx: 0.20 }, leftLeg: { rx: -0.16 }
        },
        impact: {
            rig: { ry: -0.15, rx: 0.085 }, body: { ry: -0.54, rx: 0.16 },
            rightArm: { rx: -0.82, ry: -0.72, rz: -0.50 }, leftArm: { rx: 0.28, rz: 0.18 },
            rightLeg: { rx: -0.10 }, leftLeg: { rx: 0.16 }, head: { rx: 0.08, ry: 0.12 }
        },
        follow: {
            rig: { ry: -0.05, rx: 0.03 }, body: { ry: -0.22, rx: 0.07 },
            rightArm: { rx: -1.04, ry: -0.38, rz: -0.25 }
        },
        timing: [0.23, 0.52, 0.76]
    }),
    combatAxe1: Object.freeze({
        windup: {
            rig: { ry: 0.08 }, body: { ry: 0.34, rx: -0.12 },
            rightArm: { rx: -2.20, ry: 0.20, rz: 0.38 }, leftArm: { rx: -0.48, rz: -0.16 }, head: { rx: -0.08 }
        },
        impact: {
            rig: { ry: -0.11, rx: 0.08, pz: -0.03 }, body: { ry: -0.38, rx: 0.24 },
            rightArm: { rx: -0.42, ry: -0.42, rz: -0.34 }, leftArm: { rx: 0.25, rz: 0.14 }, head: { rx: 0.12, ry: 0.08 }
        },
        follow: {
            body: { ry: -0.18, rx: 0.09 }, rightArm: { rx: -0.78, ry: -0.25, rz: -0.18 }, leftArm: { rx: 0.10 }
        },
        timing: [0.30, 0.56, 0.78]
    }),
    combatAxe2: Object.freeze({
        windup: {
            rig: { ry: -0.09 }, body: { ry: -0.40, rx: -0.07 },
            rightArm: { rx: -1.60, ry: -0.52, rz: -0.44 }, leftArm: { rx: -0.24, rz: 0.16 }
        },
        impact: {
            rig: { ry: 0.15, rx: 0.07 }, body: { ry: 0.52, rx: 0.20 },
            rightArm: { rx: -0.58, ry: 0.70, rz: 0.52 }, leftArm: { rx: 0.22, rz: -0.15 }, head: { ry: -0.13 }
        },
        follow: {
            rig: { ry: 0.05 }, body: { ry: 0.22, rx: 0.08 }, rightArm: { rx: -0.90, ry: 0.36, rz: 0.26 }
        },
        timing: [0.31, 0.57, 0.79]
    }),
    combatMace: Object.freeze({
        windup: {
            rig: { rx: -0.05 }, body: { rx: -0.18, ry: 0.10 },
            rightArm: { rx: -2.58, ry: 0.10, rz: 0.28 }, leftArm: { rx: -1.18, ry: -0.10, rz: -0.18 }, head: { rx: -0.14 }
        },
        impact: {
            rig: { rx: 0.14, pz: -0.06 }, body: { rx: 0.36, ry: -0.16 },
            rightArm: { rx: -0.18, ry: -0.26, rz: -0.16 }, leftArm: { rx: 0.42, rz: 0.14 }, head: { rx: 0.20 }
        },
        follow: {
            rig: { rx: 0.055 }, body: { rx: 0.15, ry: -0.07 }, rightArm: { rx: -0.62, ry: -0.18, rz: -0.10 }
        },
        timing: [0.42, 0.66, 0.84]
    })
});

function createCombatClip(id) {
    const config = COMBAT_CLIP_CONFIGS[id];
    const neutral = createPose();
    if (!config) return { duration: ACTION_DURATION[id] || 0.5, loop: false, frames: [frame(0, neutral), frame(1, neutral)] };

    const make = source => {
        const pose = createPose();
        for (const [bone, transform] of Object.entries(source || {})) {
            setTransform(pose, bone, transform);
        }
        return pose;
    };

    const [windupT, impactT, followT] = config.timing;
    return {
        duration: ACTION_DURATION[id],
        loop: false,
        frames: [
            frame(0, neutral),
            frame(windupT, make(config.windup)),
            frame(impactT, make(config.impact)),
            frame(followT, make(config.follow)),
            frame(1, neutral)
        ]
    };
}

function createPlaceClip() {

    const neutral =
        createPose();

    const forward =
        createPose();

    setTransform(
        forward,
        'rig',
        {
            ry: -0.025
        }
    );

    setTransform(
        forward,
        'body',
        {
            ry: -0.085,
            rx: 0.025
        }
    );

    setTransform(
        forward,
        'rightArm',
        {
            rx: -1.20,
            ry: -0.07,
            rz: -0.055
        }
    );

    setTransform(
        forward,
        'head',
        {
            ry: 0.045
        }
    );

    return {
        duration:
            ACTION_DURATION.place,

        loop: false,

        frames: [
            frame(0, neutral),
            frame(0.40, forward),
            frame(1, neutral)
        ]
    };

}

const CLIPS = {

    idle:
        createIdleClip(),

    walk:
        createWalkClip(),

    run:
        createRunClip(),

    crouchIdle:
        createCrouchIdleClip(),

    crouchWalk:
        createCrouchWalkClip(),

    jump:
        createJumpClip(),

    fall:
        createFallClip(),

    land:
        createLandClip(),

    swim:
        createSwimClip(
            false
        ),

    swimFast:
        createSwimClip(
            true
        ),

    mine:
        createMineClip(),

    attack:
        createAttackClip(),

    ...Object.fromEntries(
        Object.keys(COMBAT_ATTACKS).map(id => [id, createCombatClip(id)])
    ),

    place:
        createPlaceClip()

};

function applyPose(
    model,
    pose
) {

    if (
        !model
    ) {

        return;

    }

    const parts =
        getPlayerModelParts(
            model
        );

    const rig =
        model.userData
            ?.rig;

    if (
        !parts ||
        !rig
    ) {

        return;

    }

    resetPlayerModelPose(
        model
    );

    rig.position.set(
        pose.rig.px,
        pose.rig.py,
        pose.rig.pz
    );

    rig.rotation.set(
        pose.rig.rx,
        pose.rig.ry,
        pose.rig.rz
    );

    for (
        const name
        of BONES
    ) {

        const part =
            parts[name];

        const transform =
            pose.bones[name];

        if (
            !part ||
            !transform
        ) {

            continue;

        }

        if (
            !Number.isFinite(
                part.userData
                    .animationBaseY
            )
        ) {

            part.userData
                .animationBaseY =
                part.position.y;

        }

        part.position.y =
            part.userData
                .animationBaseY +
            transform.py;

        part.rotation.set(
            transform.rx,
            transform.ry,
            transform.rz
        );

    }

}

export function createPlayerAnimationController({

    worldModel,

    handModel

}) {

    const handParts =
        getPlayerModelParts(
            handModel
        );

    const handArm =
        handParts
            ?.rightArm;

    if (
        handArm
    ) {

        handArm.position.set(
            0,
            0,
            0
        );

    }

    const state = {

        locomotion:
            'idle',

        previousPose:
            createPose(),

        locomotionTime:
            0,

        transition:
            1,

        transitionDuration:
            0.13,

        action:
            null,

        actionTime:
            0,

        airborneTime:
            0,

        landingTime:
            100,

        wasGrounded:
            true,

        handWalkPhase:
            0

    };

    function chooseLocomotion(
        input
    ) {

        if (
            input.swimming
        ) {

            return input.sprinting
                ? 'swimFast'
                : 'swim';

        }

        if (
            !input.grounded
        ) {

            if (
                input.velocityY >
                    0.15 &&
                state.airborneTime <
                    CLIPS.jump.duration
            ) {

                return 'jump';

            }

            return 'fall';

        }

        if (
            input.crouching
        ) {

            return input.moving
                ? 'crouchWalk'
                : 'crouchIdle';

        }

        if (
            input.moving
        ) {

            return input.sprinting
                ? 'run'
                : 'walk';

        }

        return 'idle';

    }

    function setLocomotion(
        next
    ) {

        if (
            next ===
            state.locomotion
        ) {

            return;

        }

        state.previousPose =
            sampleClip(
                CLIPS[
                    state.locomotion
                ],
                state.locomotionTime
            );

        state.locomotion =
            next;

        state.locomotionTime =
            0;

        state.transition =
            0;

        if (
            next ===
                'crouchIdle' ||
            next ===
                'crouchWalk'
        ) {

            state.transitionDuration =
                0.20;

        }
        else if (
            next ===
            'run'
        ) {

            state.transitionDuration =
                0.10;

        }
        else if (
            next ===
            'jump'
        ) {

            state.transitionDuration =
                0.055;

        }
        else if (
            next ===
            'fall'
        ) {

            state.transitionDuration =
                0.14;

        }
        else {

            state.transitionDuration =
                0.13;

        }

    }

    function getPlaybackSpeed(
        input
    ) {

        const moveSpeed =
            Number(
                input.moveSpeed
            ) ||
            0;

        if (
            state.locomotion ===
            'run'
        ) {

            return THREE.MathUtils.clamp(
                moveSpeed /
                    7.2,

                0.85,

                1.35
            );

        }

        if (
            state.locomotion ===
            'walk'
        ) {

            const direction =
                input.forward <
                -0.1
                    ? -1
                    : 1;

            const speed =
                THREE.MathUtils.clamp(
                    moveSpeed /
                        4,

                    0.55,

                    1.35
                );

            return (
                direction *
                speed
            );

        }

        if (
            state.locomotion ===
            'crouchWalk'
        ) {

            const direction =
                input.forward <
                -0.1
                    ? -1
                    : 1;

            const speed =
                THREE.MathUtils.clamp(
                    moveSpeed /
                        2,

                    0.55,

                    1.25
                );

            return (
                direction *
                speed
            );

        }

        return 1;

    }

    function updateGroundEvents(
        input
    ) {

        if (
            state.wasGrounded &&
            !input.grounded
        ) {

            state.airborneTime =
                0;

        }

        if (
            !state.wasGrounded &&
            input.grounded
        ) {

            state.landingTime =
                0;

        }

        state.wasGrounded =
            input.grounded;

        if (
            !input.grounded
        ) {

            state.airborneTime +=
                input.delta;

        }

        state.landingTime +=
            input.delta;

    }

    function trigger(
        action
    ) {

        if (
            !ACTION_DURATION[action]
        ) {

            return;

        }

        state.action =
            action;

        state.actionTime =
            0;

    }

    function buildWorldPose(
        input
    ) {

        const currentClip =
            CLIPS[
                state.locomotion
            ];

        let pose =
            sampleClip(
                currentClip,
                state.locomotionTime
            );

        if (
            state.transition <
            1
        ) {

            pose =
                lerpPose(
                    state.previousPose,
                    pose,
                    smootherstep(
                        state.transition
                    )
                );

        }

        if (
            state.landingTime <
            CLIPS.land.duration
        ) {

            const landing =
                sampleClip(
                    CLIPS.land,
                    state.landingTime
                );

            addPose(
                pose,
                landing,
                1
            );

        }

        if (
            state.action
        ) {

            const actionPose =
                sampleClip(
                    CLIPS[
                        state.action
                    ],
                    state.actionTime
                );

            addPose(
                pose,
                actionPose,
                1
            );

        }

        pose.bones
            .head
            .rx +=
            -input.lookPitch *
            0.82;

        pose.bones
            .head
            .ry +=
            input.headYaw;

        if (
            input.moving
        ) {

            let lean =
                0.038;

            if (
                input.sprinting
            ) {

                lean =
                    0.068;

            }
            else if (
                input.crouching
            ) {

                lean =
                    0.018;

            }

            pose.rig.rz +=
                -input.strafe *
                lean;

        }

        // Weapon-ready stance is deliberately separate from the normal
        // Minecraft item pose. It keeps the blade clear of the torso and gives
        // attacks a readable anticipation pose without changing tool mining.
        if (
            input.holdingItem &&
            !input.swimming &&
            !state.action
        ) {
            const weaponProfile = getWeaponProfile(input.heldItem);
            if (weaponProfile) {
                pose.bones.body.ry -= 0.075;
                pose.bones.rightArm.rx = pose.bones.rightArm.rx * 0.24 - 0.70;
                pose.bones.rightArm.ry = -0.18;
                pose.bones.rightArm.rz = -0.10;
                pose.bones.leftArm.rx *= 0.42;
                pose.bones.leftArm.rz -= 0.06;
            }
            else {
                pose.bones.rightArm.rx =
                    pose.bones.rightArm.rx *
                        0.5 -
                    Math.PI / 10;
                pose.bones.rightArm.ry = 0;
            }
        }

        if (
            input.forward <
                -0.1 &&
            input.moving &&
            !input.swimming
        ) {

            pose.bones
                .body
                .rx -=
                0.035;

            pose.rig.pz -=
                0.010;

        }

        if (
            input.sprinting &&
            input.moving &&
            input.grounded &&
            !input.swimming
        ) {

            pose.rig.rx +=
                0.035;

            pose.bones
                .body
                .rx +=
                0.025;

            pose.bones
                .head
                .rx -=
                0.020;

        }

        return pose;

    }

    function applyFirstPersonBase(
        input
    ) {

        if (
            !handModel ||
            !handArm
        ) {

            return;

        }

        resetPlayerModelPose(
            handModel
        );

        handArm.position.set(
            0,
            0,
            0
        );

        let x =
            HAND_BASE.x;

        let y =
            HAND_BASE.y;

        let z =
            HAND_BASE.z;

        let armX =
            HAND_BASE.armX;

        let armY =
            HAND_BASE.armY;

        let armZ =
            HAND_BASE.armZ;

        x +=
            Math.sin(
                input.time *
                1.15
            ) *
            0.0025;

        y +=
            Math.cos(
                input.time *
                1.35
            ) *
            0.0025;

        if (
            input.moving &&
            input.grounded
        ) {

            let frequency =
                7.2;

            if (
                input.sprinting
            ) {

                frequency =
                    10.8;

            }
            else if (
                input.crouching
            ) {

                frequency =
                    4.8;

            }

            state.handWalkPhase +=
                input.delta *
                frequency;

            const side =
                Math.sin(
                    state.handWalkPhase
                );

            const step =
                Math.abs(
                    Math.cos(
                        state.handWalkPhase
                    )
                );

            if (
                input.sprinting
            ) {

                x +=
                    side *
                    0.025;

                y -=
                    step *
                    0.027;

                z +=
                    step *
                    0.010;

                armX +=
                    0.09;

                armZ +=
                    side *
                    0.025;

            }
            else if (
                input.crouching
            ) {

                x +=
                    side *
                    0.006;

                y -=
                    step *
                    0.006;

            }
            else {

                x +=
                    side *
                    0.012;

                y -=
                    step *
                    0.013;

                armZ +=
                    side *
                    0.012;

            }

        }

        if (
            !input.grounded &&
            input.velocityY >
            0
        ) {

            const amount =
                clamp(
                    input.velocityY /
                    8,
                    0,
                    1
                );

            y -=
                0.030 *
                amount;

            z +=
                0.023 *
                amount;

            armX +=
                0.040 *
                amount;

        }

        if (
            !input.grounded &&
            input.velocityY <
            0
        ) {

            const amount =
                clamp(
                    -input.velocityY /
                    10,
                    0,
                    1
                );

            y +=
                0.018 *
                amount;

            z -=
                0.018 *
                amount;

        }

        if (
            state.landingTime <
            0.24
        ) {

            const progress =
                clamp(
                    state.landingTime /
                    0.24,
                    0,
                    1
                );

            const amount =
                Math.sin(
                    progress *
                    Math.PI
                );

            y -=
                amount *
                0.032;

            armX +=
                amount *
                0.045;

        }

        if (
            input.swimming
        ) {

            const wave =
                Math.sin(
                    input.time *
                    (
                        input.sprinting
                            ? 8
                            : 5.5
                    )
                );

            x +=
                wave *
                0.015;

            y +=
                Math.sin(
                    input.time *
                    3.4
                ) *
                0.010;

            armX +=
                wave *
                0.12;

        }

        if (getWeaponProfile(input.heldItem) && !state.action) {
            x += 0.035;
            y += 0.018;
            z -= 0.045;
            armX -= 0.10;
            armY -= 0.10;
            armZ += 0.055;
        }

        handModel.position.set(
            x,
            y,
            z
        );

        handModel.rotation.set(
            HAND_BASE.modelRotX,
            HAND_BASE.modelRotY,
            HAND_BASE.modelRotZ
        );

        handArm.rotation.set(
            armX,
            armY,
            armZ
        );

    }

    function applyFirstPersonMine() {

        if (
            state.action !==
                'mine' ||
            !handModel ||
            !handArm
        ) {

            return;

        }

        const progress =
            clamp(
                state.actionTime /
                    ACTION_DURATION.mine,
                0,
                1
            );

        if (
            progress <
            0.16
        ) {

            const amount =
                smoothstep(
                    progress /
                    0.16
                );

            handModel.position.x +=
                amount *
                0.030;

            handModel.position.y +=
                amount *
                0.020;

            handArm.rotation.x -=
                amount *
                0.15;

            handArm.rotation.y +=
                amount *
                0.08;

            return;

        }

        if (
            progress <
            0.50
        ) {

            const amount =
                smootherstep(
                    (
                        progress -
                        0.16
                    ) /
                    0.34
                );

            handModel.position.x -=
                amount *
                0.17;

            handModel.position.y -=
                amount *
                0.105;

            handModel.position.z -=
                amount *
                0.095;

            handArm.rotation.x +=
                amount *
                1.12;

            handArm.rotation.y -=
                amount *
                0.36;

            handArm.rotation.z -=
                amount *
                0.32;

            return;

        }

        const amount =
            1 -
            smootherstep(
                (
                    progress -
                    0.50
                ) /
                0.50
            );

        handModel.position.x -=
            amount *
            0.17;

        handModel.position.y -=
            amount *
            0.105;

        handModel.position.z -=
            amount *
            0.095;

        handArm.rotation.x +=
            amount *
            1.12;

        handArm.rotation.y -=
            amount *
            0.36;

        handArm.rotation.z -=
            amount *
            0.32;

    }

    function applyFirstPersonAttack() {

        if (
            state.action !==
                'attack' ||
            !handModel ||
            !handArm
        ) {

            return;

        }

        const progress =
            clamp(
                state.actionTime /
                    ACTION_DURATION.attack,
                0,
                1
            );

        if (progress < 0.24) {
            const amount =
                smootherstep(
                    progress / 0.24
                );

            handModel.position.x +=
                amount * 0.10;
            handModel.position.y +=
                amount * 0.06;
            handModel.position.z +=
                amount * 0.04;

            handArm.rotation.x -=
                amount * 0.55;
            handArm.rotation.y +=
                amount * 0.48;
            handArm.rotation.z +=
                amount * 0.52;

            return;
        }

        if (progress < 0.58) {
            const amount =
                smootherstep(
                    (progress - 0.24) /
                    0.34
                );

            handModel.position.x -=
                amount * 0.30;
            handModel.position.y -=
                amount * 0.11;
            handModel.position.z -=
                amount * 0.15;

            handArm.rotation.x +=
                amount * 1.40;
            handArm.rotation.y -=
                amount * 1.22;
            handArm.rotation.z -=
                amount * 1.10;

            return;
        }

        const amount =
            1 -
            smootherstep(
                (progress - 0.58) /
                0.42
            );

        handModel.position.x -=
            amount * 0.30;
        handModel.position.y -=
            amount * 0.11;
        handModel.position.z -=
            amount * 0.15;

        handArm.rotation.x +=
            amount * 1.40;
        handArm.rotation.y -=
            amount * 1.22;
        handArm.rotation.z -=
            amount * 1.10;

    }

    function applyFirstPersonCombat() {

        if (
            !isCombatAnimation(state.action) ||
            !handModel ||
            !handArm
        ) {
            return;
        }

        const duration = ACTION_DURATION[state.action] || 0.5;
        const progress = clamp(state.actionTime / duration, 0, 1);
        const attack = state.action;

        const profiles = {
            combatSlash1: { wind: [0.12, 0.07, 0.04, -0.62, 0.55, 0.58], strike: [-0.34, -0.13, -0.18, 1.52, -1.34, -1.18], pivot: 0.25, hit: 0.58 },
            combatSlash2: { wind: [-0.10, 0.06, 0.035, -0.48, -0.58, -0.50], strike: [0.30, -0.12, -0.16, 1.38, 1.26, 1.06], pivot: 0.22, hit: 0.56 },
            combatSlash3: { wind: [0.04, 0.13, 0.02, -1.28, 0.14, 0.24], strike: [-0.18, -0.24, -0.20, 1.78, -0.40, -0.34], pivot: 0.34, hit: 0.62 },
            combatThrust: { wind: [0.08, 0.04, 0.07, -0.42, 0.22, 0.16], strike: [-0.08, -0.05, -0.38, 0.34, -0.18, -0.14], pivot: 0.28, hit: 0.64 },
            combatHeavy: { wind: [0.10, 0.16, 0.04, -1.42, 0.36, 0.50], strike: [-0.28, -0.28, -0.24, 1.90, -0.74, -0.62], pivot: 0.44, hit: 0.68 },
            combatAir: { wind: [0.10, 0.09, 0.02, -0.90, 0.42, 0.48], strike: [-0.26, -0.18, -0.19, 1.48, -1.02, -0.88], pivot: 0.28, hit: 0.62 },
            combatAxe1: { wind: [0.08, 0.14, 0.03, -1.30, 0.30, 0.42], strike: [-0.24, -0.27, -0.21, 1.82, -0.68, -0.58], pivot: 0.38, hit: 0.66 },
            combatAxe2: { wind: [-0.08, 0.12, 0.03, -1.05, -0.40, -0.38], strike: [0.24, -0.24, -0.20, 1.64, 0.94, 0.82], pivot: 0.39, hit: 0.67 },
            combatMace: { wind: [0.06, 0.18, 0.02, -1.55, 0.20, 0.32], strike: [-0.20, -0.31, -0.25, 2.02, -0.48, -0.42], pivot: 0.46, hit: 0.70 }
        };

        const cfg = profiles[attack];
        if (!cfg) return;

        const apply = (values, amount) => {
            handModel.position.x += values[0] * amount;
            handModel.position.y += values[1] * amount;
            handModel.position.z += values[2] * amount;
            handArm.rotation.x += values[3] * amount;
            handArm.rotation.y += values[4] * amount;
            handArm.rotation.z += values[5] * amount;
        };

        if (progress < cfg.pivot) {
            apply(cfg.wind, smootherstep(progress / cfg.pivot));
            return;
        }

        if (progress < cfg.hit) {
            const t = smootherstep((progress - cfg.pivot) / Math.max(0.001, cfg.hit - cfg.pivot));
            apply(cfg.wind, 1 - t);
            apply(cfg.strike, t);
            return;
        }

        const recovery = 1 - smootherstep((progress - cfg.hit) / Math.max(0.001, 1 - cfg.hit));
        apply(cfg.strike, recovery);
    }

    function applyFirstPersonPlace() {

        if (
            state.action !==
                'place' ||
            !handModel ||
            !handArm
        ) {

            return;

        }

        const progress =
            clamp(
                state.actionTime /
                    ACTION_DURATION.place,
                0,
                1
            );

        const amount =
            pulse(
                progress
            );

        handModel.position.x -=
            amount *
            0.050;

        handModel.position.y -=
            amount *
            0.034;

        handModel.position.z -=
            amount *
            0.120;

        handArm.rotation.x +=
            amount *
            0.38;

        handArm.rotation.y -=
            amount *
            0.075;

        handArm.rotation.z -=
            amount *
            0.095;

    }

    function updateAction(
        delta
    ) {

        if (
            !state.action
        ) {

            return;

        }

        state.actionTime +=
            delta;

        const duration =
            ACTION_DURATION[
                state.action
            ];

        if (
            state.actionTime >=
            duration
        ) {

            state.action =
                null;

            state.actionTime =
                0;

        }

    }

    function update(
        input = {}
    ) {

        const delta =
            Math.min(
                Number(
                    input.delta
                ) ||
                0,
                0.05
            );

        const safe = {

            delta,

            time:
                Number(
                    input.time
                ) ||
                0,

            moving:
                Boolean(
                    input.moving
                ),

            sprinting:
                Boolean(
                    input.sprinting
                ),

            crouching:
                Boolean(
                    input.crouching
                ),

            grounded:
                input.grounded !==
                false,

            swimming:
                Boolean(
                    input.swimming
                ),

            underwater:
                Boolean(
                    input.underwater
                ),

            velocityY:
                Number(
                    input.velocityY
                ) ||
                0,

            moveSpeed:
                Number(
                    input.moveSpeed
                ) ||
                0,

            lookPitch:
                THREE.MathUtils.clamp(
                    Number(
                        input.lookPitch
                    ) ||
                    0,
                    -1.45,
                    1.45
                ),

            headYaw:
                THREE.MathUtils.clamp(
                    Number(
                        input.headYaw
                    ) ||
                    0,
                    -0.90,
                    0.90
                ),

            forward:
                Number(
                    input.forward
                ) ||
                0,

            strafe:
                Number(
                    input.strafe
                ) ||
                0,

            heldItem:
                String(
                    input.heldItem || ''
                ),

            holdingItem:
                Boolean(
                    String(
                        input.heldItem || ''
                    )
                )

        };

        updateGroundEvents(
            safe
        );

        const next =
            chooseLocomotion(
                safe
            );

        setLocomotion(
            next
        );

        state.locomotionTime +=
            delta *
            getPlaybackSpeed(
                safe
            );

        if (
            state.transition <
            1
        ) {

            state.transition +=
                delta /
                Math.max(
                    0.001,
                    state.transitionDuration
                );

            state.transition =
                clamp(
                    state.transition,
                    0,
                    1
                );

        }

        const worldPose =
            buildWorldPose(
                safe
            );

        applyPose(
            worldModel,
            worldPose
        );

        applyFirstPersonBase(
            safe
        );

        applyFirstPersonMine();

        applyFirstPersonAttack();

        applyFirstPersonCombat();

        applyFirstPersonPlace();

        updateAction(
            delta
        );

    }

    return {

        trigger,

        update,

        getAction() {

            return state.action;

        },

        isPlaying(
            action = null
        ) {

            if (
                action ===
                null
            ) {

                return Boolean(
                    state.action
                );

            }

            return (
                state.action ===
                action
            );

        }

    };

}
