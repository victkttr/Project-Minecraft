const HALF_PI = Math.PI / 2;

function cube(origin, size, uv, extra = {}) {
    return { origin, size, uv, ...extra };
}

function bone(name, pivot, cubes, extra = {}) {
    return { name, pivot, cubes, rotation: [0, 0, 0], ...extra };
}

export const MOB_DEFINITIONS = Object.freeze({
    pig: Object.freeze({
        id: 'pig',
        maxHealth: 10,
        texture: '/textures/entity/pig/pig_temperate.png',
        textureWidth: 64,
        textureHeight: 64,
        modelGroundY: 24,
        collisionBox: { width: 0.9, height: 0.9, depth: 0.9 },
        eyeHeight: 0.85,
        moveSpeed: 0.72,
        geometry: {
            bones: [
                bone('head', [0, 12, -6], [
                    cube([-4, -4, -8], [8, 8, 8], [0, 0]),
                    cube([-2, -2, -9], [4, 3, 1], [16, 16])
                ]),
                bone('body', [0, 11, 2], [
                    cube([-5, -10, -7], [10, 16, 8], [28, 8])
                ], { rotation: [HALF_PI, 0, 0] }),
                bone('backRightLeg', [-3, 18, 7], [cube([-2, 0, -2], [4, 6, 4], [0, 16])]),
                bone('backLeftLeg', [3, 18, 7], [cube([-2, 0, -2], [4, 6, 4], [0, 16])]),
                bone('frontRightLeg', [-3, 18, -5], [cube([-2, 0, -2], [4, 6, 4], [0, 16])]),
                bone('frontLeftLeg', [3, 18, -5], [cube([-2, 0, -2], [4, 6, 4], [0, 16])])
            ]
        },
        animationSet: { type: 'quadruped', legAmplitude: 0.62, walkRate: 7.4 }
    }),

    cow: Object.freeze({
        id: 'cow',
        texture: '/textures/entity/cow/cow_temperate.png',
        textureWidth: 64,
        textureHeight: 64,
        modelGroundY: 24,
        collisionBox: { width: 0.9, height: 1.4, depth: 1.15 },
        eyeHeight: 1.30,
        moveSpeed: 0.68,
        geometry: {
            bones: [
                bone('head', [0, 4, -8], [
                    cube([-4, -4, -6], [8, 8, 6], [0, 0]),
                    cube([-5, -5, -4], [1, 3, 1], [22, 0]),
                    cube([4, -5, -4], [1, 3, 1], [22, 0], { mirror: true })
                ]),
                bone('body', [0, 5, 2], [
                    cube([-6, -10, -7], [12, 18, 10], [18, 4]),
                    cube([-2, 2, -8], [4, 6, 1], [52, 0])
                ], { rotation: [HALF_PI, 0, 0] }),
                bone('backRightLeg', [-4, 12, 7], [cube([-2, 0, -2], [4, 12, 4], [0, 16])]),
                bone('backLeftLeg', [4, 12, 7], [cube([-2, 0, -2], [4, 12, 4], [0, 16], { mirror: true })]),
                bone('frontRightLeg', [-4, 12, -6], [cube([-2, 0, -2], [4, 12, 4], [0, 16])]),
                bone('frontLeftLeg', [4, 12, -6], [cube([-2, 0, -2], [4, 12, 4], [0, 16], { mirror: true })])
            ]
        },
        animationSet: { type: 'quadruped', legAmplitude: 0.58, walkRate: 6.8 }
    }),

    sheep: Object.freeze({
        id: 'sheep',
        maxHealth: 8,
        texture: '/textures/entity/sheep/sheep.png',
        textureWidth: 64,
        textureHeight: 32,
        overlays: [
            { id: 'wool', texture: '/textures/entity/sheep/sheep_wool.png', textureWidth: 64, textureHeight: 32 }
        ],
        modelGroundY: 18,
        collisionBox: { width: 0.9, height: 1.3, depth: 1.0 },
        eyeHeight: 1.20,
        moveSpeed: 0.70,
        geometry: {
            bones: [
                bone('head', [0, 6, -8], [cube([-3, -4, -6], [6, 6, 8], [0, 0])]),
                bone('body', [0, 5, 2], [cube([-4, -10, -7], [8, 16, 6], [28, 8])], { rotation: [HALF_PI, 0, 0] }),
                bone('backRightLeg', [-3, 12, 5], [cube([-2, 0, -2], [4, 6, 4], [0, 16])]),
                bone('backLeftLeg', [3, 12, 5], [cube([-2, 0, -2], [4, 6, 4], [0, 16])]),
                bone('frontRightLeg', [-3, 12, -5], [cube([-2, 0, -2], [4, 6, 4], [0, 16])]),
                bone('frontLeftLeg', [3, 12, -5], [cube([-2, 0, -2], [4, 6, 4], [0, 16])])
            ]
        },
        overlayGeometry: {
            wool: {
                bones: [
                    bone('head', [0, 6, -8], [cube([-3, -4, -6], [6, 6, 8], [0, 0], { inflate: 0.35 })]),
                    bone('body', [0, 5, 2], [cube([-4, -10, -7], [8, 16, 6], [28, 8], { inflate: 1.25 })], { rotation: [HALF_PI, 0, 0] }),
                    bone('backRightLeg', [-3, 12, 5], [cube([-2, 0, -2], [4, 6, 4], [0, 16], { inflate: 0.18 })]),
                    bone('backLeftLeg', [3, 12, 5], [cube([-2, 0, -2], [4, 6, 4], [0, 16], { inflate: 0.18 })]),
                    bone('frontRightLeg', [-3, 12, -5], [cube([-2, 0, -2], [4, 6, 4], [0, 16], { inflate: 0.18 })]),
                    bone('frontLeftLeg', [3, 12, -5], [cube([-2, 0, -2], [4, 6, 4], [0, 16], { inflate: 0.18 })])
                ]
            }
        },
        animationSet: { type: 'quadruped', legAmplitude: 0.62, walkRate: 7.0 }
    }),



    zombie: Object.freeze({
        id: 'zombie',
        maxHealth: 20,
        texture: '/textures/entity/zombie/zombie_variant_1.png',
        textureVariants: [
            '/textures/entity/zombie/zombie_variant_1.png',
            '/textures/entity/zombie/zombie_variant_2.png',
            '/textures/entity/zombie/zombie_variant_3.png'
        ],
        textureWidth: 64,
        textureHeight: 64,
        modelGroundY: 24,
        collisionBox: { width: 0.62, height: 1.85, depth: 0.62 },
        eyeHeight: 1.62,
        moveSpeed: 0.62,
        behavior: Object.freeze({
            type: 'hostile',
            detectionRange: 22,
            hearingRange: 6,
            leashRange: 38,
            targetMemorySeconds: 6.5,
            attackRange: 1.65,
            attackInterval: 3.0,
            attackWindup: 0.34,
            attackRecover: 0.46,
            attackDamage: 3,
            groupAlertRange: 9,
            groupSizeMin: 1,
            groupSizeMax: 3
        }),
        geometry: {
            bones: [
                bone('head', [0, 12, 0], [cube([-4, -20, -4], [8, 8, 8], [0, 0])]),
                bone('body', [0, 12, 0], [cube([-4, -12, -2], [8, 12, 4], [16, 16])]),
                bone('rightArm', [-5, 12, 0], [cube([-3, -12, -2], [4, 12, 4], [40, 16])]),
                bone('leftArm', [5, 12, 0], [cube([-1, -12, -2], [4, 12, 4], [32, 48])]),
                bone('rightLeg', [-2, 12, 0], [cube([-2, 0, -2], [4, 12, 4], [0, 16])]),
                bone('leftLeg', [2, 12, 0], [cube([-2, 0, -2], [4, 12, 4], [16, 48])])
            ]
        },
        skinOverlay: true,
        overlayGeometry: {
            skin: {
                bones: [
                    bone('head', [0, 12, 0], [cube([-4, -20, -4], [8, 8, 8], [32, 0], { inflate: 0.25 })]),
                    bone('body', [0, 12, 0], [cube([-4, -12, -2], [8, 12, 4], [16, 32], { inflate: 0.2 })]),
                    bone('rightArm', [-5, 12, 0], [cube([-3, -12, -2], [4, 12, 4], [40, 32], { inflate: 0.2 })]),
                    bone('leftArm', [5, 12, 0], [cube([-1, -12, -2], [4, 12, 4], [48, 48], { inflate: 0.2 })]),
                    bone('rightLeg', [-2, 12, 0], [cube([-2, 0, -2], [4, 12, 4], [0, 32], { inflate: 0.15 })]),
                    bone('leftLeg', [2, 12, 0], [cube([-2, 0, -2], [4, 12, 4], [0, 48], { inflate: 0.15 })])
                ]
            }
        },
        animationSet: { type: 'humanoid', legAmplitude: 0.48, walkRate: 4.6, armSwing: 0.42, zombieArms: true }
    }),

    chicken: Object.freeze({
        id: 'chicken',
        maxHealth: 4,
        texture: '/textures/entity/chicken/chicken_temperate.png',
        textureWidth: 64,
        textureHeight: 32,
        modelGroundY: 24,
        collisionBox: { width: 0.4, height: 0.7, depth: 0.45 },
        eyeHeight: 0.64,
        moveSpeed: 0.78,
        geometry: {
            bones: [
                bone('head', [0, 15, -4], [
                    cube([-2, -6, -2], [4, 6, 3], [0, 0]),
                    cube([-2, -4, -4], [4, 2, 2], [14, 0]),
                    cube([-1, -2, -3], [2, 2, 2], [14, 4])
                ]),
                bone('body', [0, 16, 0], [cube([-3, -4, -3], [6, 8, 6], [0, 9])], { rotation: [HALF_PI, 0, 0] }),
                bone('rightLeg', [-2, 19, 1], [cube([-1, 0, -1], [3, 5, 3], [26, 0])]),
                bone('leftLeg', [1, 19, 1], [cube([-1, 0, -1], [3, 5, 3], [26, 0], { mirror: true })]),
                bone('rightWing', [-4, 13, 0], [cube([-1, 0, -3], [1, 4, 6], [24, 13])]),
                bone('leftWing', [4, 13, 0], [cube([0, 0, -3], [1, 4, 6], [24, 13], { mirror: true })])
            ]
        },
        animationSet: { type: 'bipedSmall', legAmplitude: 0.72, walkRate: 8.2 }
    })
});

export function getMobDefinition(id) {
    return MOB_DEFINITIONS[String(id || '').toLowerCase()] || null;
}
