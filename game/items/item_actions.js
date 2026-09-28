import * as THREE from 'three';

import {
    getBlockKey
} from '../world/world_generator.js';

import {
    isBlockSolid
} from '../blocks/block_properties.js';

import {
    applyPlayerDamage
} from '../player/player.js';

import {
    createGeneratedItemModel
} from './generated_item_model.js';

import {
    resolveItemIconPath
} from './item_icons.js';

const tempDirection = new THREE.Vector3();
const tempVelocity = new THREE.Vector3();
const tempPrevious = new THREE.Vector3();
const tempStep = new THREE.Vector3();
const forwardAxis = new THREE.Vector3(0, 0, 1);

function safeNumber(value, fallback = 0) {
    const number = Number(value);
    return Number.isFinite(number) ? number : fallback;
}

function makeArrowMesh() {
    const group = new THREE.Group();
    group.name = 'projectile-arrow';

    const shaft = new THREE.Mesh(
        new THREE.BoxGeometry(0.045, 0.045, 0.72),
        new THREE.MeshStandardMaterial({
            color: 0xc8ad7f,
            roughness: 0.9
        })
    );

    shaft.position.z = -0.08;
    shaft.castShadow = true;
    shaft.receiveShadow = true;

    const tip = new THREE.Mesh(
        new THREE.ConeGeometry(0.075, 0.20, 4),
        new THREE.MeshStandardMaterial({
            color: 0xb6bcc3,
            roughness: 0.5,
            metalness: 0.28
        })
    );

    tip.rotation.x = Math.PI / 2;
    tip.position.z = -0.52;
    tip.castShadow = true;

    group.add(shaft, tip);
    return group;
}

function makePearlMesh() {
    const path =
        resolveItemIconPath(
            'ender_pearl'
        ) ||
        '/assets/item/ender_pearl.png';

    const model =
        createGeneratedItemModel(
            path,
            {
                firstPerson: false,
                thickness: 1 / 13
            }
        );

    if (!model) {
        return null;
    }

    model.name =
        'projectile-ender-pearl';

    model.scale.setScalar(
        0.34
    );

    model.rotation.set(
        0.28,
        0.36,
        -0.12
    );

    model.traverse(
        object => {
            if (!object.isMesh) return;
            object.castShadow = true;
            object.receiveShadow = true;
        }
    );

    return model;
}

function alignProjectile(object, velocity) {
    if (!object || velocity.lengthSq() < 0.0001) return;
    tempDirection.copy(velocity).normalize();
    object.quaternion.setFromUnitVectors(
        forwardAxis,
        tempDirection
    );
}

export function setupItemActionSystem({
    scene,
    player,
    camera,
    inventory,
    getMultiplayer = null,
    onActivity = null
} = {}) {
    const projectiles = [];
    let bowDrawStartedAt = 0;
    let bowDrawing = false;
    let pearlCooldown = 0;

    const emitActivity = (type, detail = {}) => {
        if (typeof onActivity !== 'function') return;
        try {
            onActivity({
                type,
                ...detail
            });
        }
        catch (error) {
            console.warn('[ItemActions] Falha ao registrar atividade:', error);
        }
    };

    function selectedType() {
        return String(
            inventory
                ?.getSelectedStack?.()
                ?.type ||
            ''
        ).toLowerCase();
    }

    function consume(type, count = 1) {
        if (
            inventory?.getGameMode?.() ===
            'creative'
        ) {
            return true;
        }

        if (
            selectedType() === type &&
            inventory?.consumeSelected?.(count)
        ) {
            return true;
        }

        return Boolean(
            inventory
                ?.consumeItem
                ?.(type, count)
        );
    }

    function has(type, count = 1) {
        if (
            inventory?.getGameMode?.() ===
            'creative'
        ) {
            return true;
        }

        return Boolean(
            inventory
                ?.hasItem
                ?.(type, count)
        );
    }

    function spawnFromCamera(
        object,
        speed,
        {
            gravity = 0,
            kind,
            lifetime = 12,
            power = 1,
            align = true,
            spin = false
        } = {}
    ) {
        camera.getWorldDirection(
            tempDirection
        );

        const position =
            new THREE.Vector3();

        camera.getWorldPosition(
            position
        );

        position.addScaledVector(
            tempDirection,
            0.58
        );

        object.position.copy(
            position
        );

        const velocity =
            tempDirection
                .clone()
                .multiplyScalar(
                    speed
                );

        if (align) {
            alignProjectile(
                object,
                velocity
            );
        }

        scene.add(
            object
        );

        projectiles.push({
            object,
            velocity,
            gravity,
            kind,
            lifetime,
            age: 0,
            power,
            align,
            spin,
            lastPosition:
                position.clone(),
            hitPlayers:
                new Set()
        });

        return true;
    }

    function fireBow() {
        if (!bowDrawing) return false;

        const held =
            selectedType();

        const elapsed =
            Math.max(
                0,
                performance.now() -
                    bowDrawStartedAt
            ) /
            1000;

        bowDrawing = false;
        player.userData.isDrawingBow = false;

        if (
            held !== 'bow' ||
            elapsed < 0.08
        ) {
            return false;
        }

        if (!has('arrow', 1)) {
            return false;
        }

        const normalized =
            Math.min(
                1,
                elapsed / 1.0
            );

        // Minecraft-like nonlinear charge curve: partial draws are useful,
        // full draw reaches the maximum velocity/damage.
        const power =
            Math.min(
                1,
                (
                    normalized *
                        normalized +
                    normalized *
                        2
                ) /
                3
            );

        if (power < 0.08) {
            return false;
        }

        if (!consume('arrow', 1)) {
            return false;
        }

        spawnFromCamera(
            makeArrowMesh(),
            8.5 +
                power * 22.5,
            {
                gravity:
                    8.3,
                kind:
                    'arrow',
                lifetime:
                    14,
                power
            }
        );

        emitActivity(
            'bow_shot',
            {
                power
            }
        );

        return true;
    }

    function throwPearl() {
        if (
            pearlCooldown > 0 ||
            !consume(
                'ender_pearl',
                1
            )
        ) {
            return false;
        }

        pearlCooldown = 0.65;

        const pearlModel =
            makePearlMesh();

        if (!pearlModel) {
            return false;
        }

        spawnFromCamera(
            pearlModel,
            15.5,
            {
                gravity:
                    8.8,
                kind:
                    'ender_pearl',
                lifetime:
                    8,
                align:
                    false,
                spin:
                    true
            }
        );

        emitActivity(
            'ender_pearl',
            {}
        );

        return true;
    }

    function useFirework() {
        if (
            !player.userData
                .isGliding
        ) {
            return false;
        }

        const held =
            selectedType();

        if (
            held !== 'firework_rocket'
        ) {
            return false;
        }

        if (
            !consume(
                'firework_rocket',
                1
            )
        ) {
            return false;
        }

        player.userData
            .elytraBoostTimer =
            Math.max(
                Number(
                    player.userData
                        .elytraBoostTimer
                ) || 0,
                1.6
            );

        emitActivity(
            'elytra_boost',
            {}
        );

        return true;
    }

    function onUseStart() {
        const held =
            selectedType();

        if (
            held ===
            'bow'
        ) {
            if (!has('arrow', 1)) {
                return false;
            }

            bowDrawing = true;
            bowDrawStartedAt =
                performance.now();
            player.userData.isDrawingBow =
                true;
            return true;
        }

        if (
            held ===
            'ender_pearl'
        ) {
            return throwPearl();
        }

        if (
            held ===
            'firework_rocket'
        ) {
            return useFirework();
        }

        return false;
    }

    function onUseRelease() {
        if (bowDrawing) {
            return fireBow();
        }

        return false;
    }

    function cancelUse() {
        bowDrawing = false;
        player.userData.isDrawingBow =
            false;
    }

    function blockAt(position) {
        const block =
            scene.userData
                .blockMap
                ?.get(
                    getBlockKey(
                        Math.round(
                            position.x
                        ),
                        Math.round(
                            position.y
                        ),
                        Math.round(
                            position.z
                        )
                    )
                );

        const type =
            block?.userData
                ?.blockType ||
            null;

        return type &&
            isBlockSolid(type)
            ? block
            : null;
    }

    function segmentHitsBlock(
        previous,
        current
    ) {
        const distance =
            previous.distanceTo(
                current
            );

        const steps =
            Math.max(
                1,
                Math.ceil(
                    distance / 0.22
                )
            );

        for (
            let step = 1;
            step <= steps;
            step += 1
        ) {
            tempStep
                .copy(previous)
                .lerp(
                    current,
                    step / steps
                );

            if (
                blockAt(tempStep)
            ) {
                return tempStep.clone();
            }
        }

        return null;
    }

    function hitRemotePlayer(
        projectile,
        previous,
        current
    ) {
        if (
            projectile.kind !==
            'arrow'
        ) {
            return false;
        }

        const remotes =
            scene.userData
                .multiplayerRemotePlayers;

        if (
            !(remotes instanceof Map)
        ) {
            return false;
        }

        const segment =
            tempVelocity
                .subVectors(
                    current,
                    previous
                );

        const segmentLengthSq =
            segment.lengthSq();

        for (
            const [
                id,
                entry
            ] of remotes
        ) {
            if (
                projectile.hitPlayers
                    .has(id) ||
                !entry?.group?.visible
            ) {
                continue;
            }

            const target =
                entry.group.position;

            const toTarget =
                tempDirection
                    .subVectors(
                        target,
                        previous
                    );

            const t =
                segmentLengthSq > 0
                    ? THREE.MathUtils.clamp(
                        toTarget.dot(
                            segment
                        ) /
                            segmentLengthSq,
                        0,
                        1
                    )
                    : 0;

            tempStep
                .copy(previous)
                .addScaledVector(
                    segment,
                    t
                );

            const horizontal =
                Math.hypot(
                    tempStep.x -
                        target.x,
                    tempStep.z -
                        target.z
                );

            const vertical =
                tempStep.y -
                (
                    target.y +
                    0.95
                );

            if (
                horizontal <= 0.52 &&
                Math.abs(vertical) <= 1.05
            ) {
                projectile.hitPlayers
                    .add(id);

                const multiplayer =
                    typeof getMultiplayer ===
                    'function'
                        ? getMultiplayer()
                        : null;

                multiplayer
                    ?.requestProjectileHit
                    ?.({
                        targetId:
                            id,
                        projectile:
                            'arrow',
                        power:
                            projectile.power
                    });

                emitActivity(
                    'arrow_hit',
                    {
                        targetId:
                            id,
                        power:
                            projectile.power
                    }
                );

                return true;
            }
        }

        return false;
    }

    function teleportPearl(
        projectile,
        impact
    ) {
        const safe =
            projectile.lastPosition
                .clone();

        safe.y =
            Math.max(
                safe.y,
                impact.y + 0.02
            );

        player.position.copy(
            safe
        );

        player.userData.velocityY = 0;
        player.userData.fallPeakY =
            safe.y;
        player.userData.isGrounded =
            false;

        applyPlayerDamage(
            player,
            5,
            'ender_pearl',
            {
                bypassArmor:
                    true
            }
        );

        emitActivity(
            'pearl_teleport',
            {
                x:
                    safe.x,
                y:
                    safe.y,
                z:
                    safe.z
            }
        );

        window.dispatchEvent(
            new CustomEvent(
                'project-minecraft-world-floor-recovery'
            )
        );
    }

    function disposeProjectile(
        index
    ) {
        const projectile =
            projectiles[index];

        if (!projectile) return;

        projectile.object
            .traverse(
                object => {
                    object.geometry
                        ?.dispose?.();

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
                        material
                            ?.dispose?.();
                    }
                }
            );

        projectile.object
            .removeFromParent();

        projectiles.splice(
            index,
            1
        );
    }

    function update(
        delta,
        paused = false
    ) {
        const dt =
            Math.min(
                0.05,
                Math.max(
                    0,
                    safeNumber(
                        delta
                    )
                )
            );

        pearlCooldown =
            Math.max(
                0,
                pearlCooldown -
                    dt
            );

        if (paused) return;

        for (
            let index =
                projectiles.length - 1;
            index >= 0;
            index -= 1
        ) {
            const projectile =
                projectiles[index];

            projectile.age +=
                dt;

            if (
                projectile.age >=
                projectile.lifetime
            ) {
                disposeProjectile(
                    index
                );
                continue;
            }

            tempPrevious.copy(
                projectile.object
                    .position
            );

            projectile.lastPosition
                .copy(
                    tempPrevious
                );

            projectile.velocity.y -=
                projectile.gravity *
                dt;

            projectile.object
                .position
                .addScaledVector(
                    projectile.velocity,
                    dt
                );

            if (projectile.align !== false) {
                alignProjectile(
                    projectile.object,
                    projectile.velocity
                );
            }

            if (projectile.spin) {
                projectile.object.rotation.y +=
                    dt * 7.5;
                projectile.object.rotation.x +=
                    dt * 3.2;
            }

            const impact =
                segmentHitsBlock(
                    tempPrevious,
                    projectile.object
                        .position
                );

            const playerHitEnd =
                impact ||
                projectile.object.position;

            if (
                hitRemotePlayer(
                    projectile,
                    tempPrevious,
                    playerHitEnd
                )
            ) {
                disposeProjectile(
                    index
                );
                continue;
            }

            if (impact) {
                if (
                    projectile.kind ===
                    'ender_pearl'
                ) {
                    teleportPearl(
                        projectile,
                        impact
                    );
                }

                disposeProjectile(
                    index
                );
            }
        }
    }

    function dispose() {
        cancelUse();

        for (
            let index =
                projectiles.length - 1;
            index >= 0;
            index -= 1
        ) {
            disposeProjectile(
                index
            );
        }
    }

    return {
        update,
        dispose,
        onUseStart,
        onUseRelease,
        cancelUse,
        isUsingItem:
            () => bowDrawing
    };
}
