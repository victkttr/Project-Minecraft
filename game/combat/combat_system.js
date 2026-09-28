import * as THREE from 'three';

import {
    chooseCombatAttack,
    computeAttackDamage,
    getCombatAttack,
    getWeaponProfile
} from './combat_definitions.js';

import { playSound } from '../audio/sound.js';

const COMBO_RESET_SECONDS = 0.78;
const INPUT_BUFFER_SECONDS = 0.22;
const ENTITY_RAY_RADIUS = 0.58;

function hasGameplayPointer(renderer) {
    return document.pointerLockElement === renderer?.domElement;
}

function inputBlocked() {
    return (
        document.body.classList.contains('pause-open') ||
        document.body.classList.contains('inventory-open') ||
        document.body.classList.contains('game-chat-open') ||
        document.body.classList.contains('multiplayer-chat-open') ||
        document.body.classList.contains('player-dead')
    );
}

function getEntityCenter(target, out) {
    if (target.kind === 'mob') {
        const h = Number(target.entry?.definition?.collisionBox?.height) || 1;
        return out.copy(target.root.position).add(new THREE.Vector3(0, h * 0.52, 0));
    }
    return out.copy(target.root.position).add(new THREE.Vector3(0, 0.92, 0));
}

function getTargets(scene) {
    const targets = [];
    const mobs = scene?.userData?.mobEntities;
    if (Array.isArray(mobs)) {
        for (const entry of mobs) {
            if (!entry?.model?.parent || entry.dead) continue;
            targets.push({ kind: 'mob', id: entry.id, entry, root: entry.model });
        }
    }

    const remotes = scene?.userData?.multiplayerRemotePlayers;
    if (remotes instanceof Map) {
        for (const [id, entry] of remotes.entries()) {
            if (!entry?.group?.parent) continue;
            targets.push({ kind: 'player', id, entry, root: entry.group });
        }
    }
    return targets;
}

export function createCombatSystem({
    scene,
    player,
    camera,
    renderer,
    inventory,
    playerVisuals,
    multiplayer = null
} = {}) {
    const forward = new THREE.Vector3();
    const origin = new THREE.Vector3();
    const center = new THREE.Vector3();
    const toTarget = new THREE.Vector3();
    const horizontal = new THREE.Vector3();

    const state = {
        attackId: null,
        attack: null,
        elapsed: 0,
        hitCommitted: false,
        queued: false,
        queuedAt: 0,
        comboIndex: 0,
        comboAge: 999,
        sequence: 0,
        lastTargetId: null
    };

    function getHeld() {
        return String(inventory?.getSelectedStack?.()?.type || '');
    }

    function getContext() {
        const motion = playerVisuals?.getMotionState?.() || {};
        return {
            moving: Boolean(motion.moving),
            sprinting: Boolean(motion.sprinting),
            crouching: Boolean(motion.crouching),
            grounded: motion.grounded !== false
        };
    }

    function startAttack(attackId, { continueCombo = false } = {}) {
        const attack = getCombatAttack(attackId);
        if (!attack) return false;

        state.attackId = attackId;
        state.attack = attack;
        state.elapsed = 0;
        state.hitCommitted = false;
        state.queued = false;
        state.queuedAt = 0;
        state.sequence = (state.sequence + 1) >>> 0;
        state.comboAge = 0;

        if (!continueCombo) state.lastTargetId = null;
        playerVisuals?.triggerCombatAttack?.(attackId);
        return true;
    }

    function beginFromInput() {
        const profile = getWeaponProfile(getHeld(), { allowFallback: true });
        if (!profile) return false;

        const context = getContext();
        if (state.comboAge > COMBO_RESET_SECONDS) state.comboIndex = 0;
        const attackId = chooseCombatAttack(profile, context, state.comboIndex);
        if (!attackId) return false;
        return startAttack(attackId);
    }

    function queueOrAttack() {
        const profile = getWeaponProfile(getHeld(), { allowFallback: true });
        if (!profile) return false;

        if (!state.attack) return beginFromInput();

        const attack = state.attack;
        if (state.elapsed >= attack.queueStart && state.elapsed <= attack.queueEnd) {
            state.queued = true;
            state.queuedAt = state.elapsed;
            return true;
        }

        if (attack.duration - state.elapsed <= INPUT_BUFFER_SECONDS) {
            state.queued = true;
            state.queuedAt = state.elapsed;
            return true;
        }

        return true;
    }

    function selectTarget(attack) {
        camera.getWorldDirection(forward).normalize();
        origin.copy(player.position).add(new THREE.Vector3(0, 1.52, 0));

        let best = null;
        let bestScore = Infinity;
        for (const target of getTargets(scene)) {
            getEntityCenter(target, center);
            toTarget.copy(center).sub(origin);
            const distance = toTarget.length();
            if (distance <= 0.001 || distance > attack.reach + ENTITY_RAY_RADIUS) continue;

            toTarget.normalize();
            const facing = forward.dot(toTarget);
            const minFacing = Math.cos(attack.arc);
            if (facing < minFacing) continue;

            // Favor what the crosshair points at, then distance. This keeps the
            // system readable in shoulder camera without turning attacks into
            // a large invisible auto-aim cone.
            const angularPenalty = (1 - facing) * 4.5;
            const score = distance + angularPenalty;
            if (score < bestScore) {
                bestScore = score;
                best = target;
            }
        }
        return best;
    }

    function applyKnockbackToMob(target, attack) {
        if (!target?.entry) return;
        horizontal.copy(target.root.position).sub(player.position);
        horizontal.y = 0;
        if (horizontal.lengthSq() < 0.0001) horizontal.copy(forward).setY(0);
        horizontal.normalize();
        scene.userData.mobSystem?.damageEntity?.(
            target.entry.id,
            computeAttackDamage(getHeld(), attack.id),
            {
                source: 'player',
                direction: horizontal,
                knockback: attack.knockback
            }
        );
    }

    function commitHit() {
        if (!state.attack || state.hitCommitted) return;
        state.hitCommitted = true;
        const target = selectTarget(state.attack);
        const heavy = state.attack.id === 'combatHeavy' || state.attack.id === 'combatMace';
        playSound('player', target ? (heavy ? 'attack.strong' : 'attack.weak') : 'attack.sweep', {
            volume: target ? 0.38 : 0.28,
            pitch: heavy ? 0.92 : 1.02
        });
        if (!target) return;
        state.lastTargetId = target.id;

        if (target.kind === 'mob') {
            applyKnockbackToMob(target, state.attack);
            return;
        }

        if (target.kind === 'player') {
            if (!multiplayer?.getPvpEnabled?.()) return;
            multiplayer?.requestCombatHit?.({
                targetId: target.id,
                attackId: state.attack.id,
                sequence: state.sequence
            });
        }
    }

    function finishAttack() {
        const profile = getWeaponProfile(getHeld(), { allowFallback: true });
        const queued = state.queued;
        const previousAttack = state.attack;
        state.attack = null;
        state.attackId = null;
        state.elapsed = 0;
        state.hitCommitted = false;
        state.queued = false;

        if (!queued || !profile) return;

        state.comboIndex = (state.comboIndex + 1) % Math.max(1, profile.combo.length);
        const context = getContext();
        // Contextual attacks (air/sprint/crouch) are one-shots; queued chains
        // return to the weapon's normal light combo.
        const wasContextual = previousAttack?.id && !profile.combo.includes(previousAttack.id);
        const nextId = wasContextual
            ? profile.combo[state.comboIndex]
            : chooseCombatAttack(profile, { ...context, sprinting: false, crouching: false, grounded: true }, state.comboIndex);
        if (nextId) startAttack(nextId, { continueCombo: true });
    }

    function onMouseDown(event) {
        if (event.button !== 0 || inputBlocked() || !hasGameplayPointer(renderer)) return;

        const held = getHeld();
        const weaponProfile = getWeaponProfile(held);
        const profile = weaponProfile || getWeaponProfile(held, { allowFallback: true });
        if (!profile) return;

        const previewAttack =
            state.attack ||
            getCombatAttack(
                chooseCombatAttack(
                    profile,
                    getContext(),
                    state.comboIndex
                )
            );

        const previewTarget =
            previewAttack
                ? selectTarget(previewAttack)
                : null;

        // Empty hand / blocks / tools only enter the combat animation when an
        // entity is actually under the attack arc. This keeps normal mining
        // animation intact while still allowing punches and improvised hits.
        if (!weaponProfile && !previewTarget) {
            return;
        }

        queueOrAttack();
        const attack =
            state.attack ||
            previewAttack;

        if (attack && (previewTarget || selectTarget(attack))) {
            event.stopImmediatePropagation();
            scene.userData.blockSystem?.cancelMining?.();
        }
    }

    function update(delta) {
        const dt = Math.max(0, Math.min(0.05, Number(delta) || 0));
        state.comboAge += dt;
        if (state.comboAge > COMBO_RESET_SECONDS && !state.attack) state.comboIndex = 0;
        if (!state.attack) return;

        state.elapsed += dt;
        if (!state.hitCommitted && state.elapsed >= state.attack.hitStart) {
            commitHit();
        }
        if (state.elapsed >= state.attack.duration) finishAttack();
    }

    renderer?.domElement?.addEventListener('mousedown', onMouseDown, true);

    const publicState = {
        getState: () => ({
            attackId: state.attackId,
            elapsed: state.elapsed,
            sequence: state.sequence,
            comboIndex: state.comboIndex,
            targetId: state.lastTargetId
        })
    };
    scene.userData.combatSystem = publicState;

    return {
        update,
        getState: publicState.getState,
        dispose() {
            renderer?.domElement?.removeEventListener('mousedown', onMouseDown, true);
            if (scene.userData.combatSystem === publicState) {
                delete scene.userData.combatSystem;
            }
        }
    };
}
