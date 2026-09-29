import * as THREE from 'three';

import {
    createPlayerModel,
    getPlayerModelParts,
    disposePlayerModel
} from '../player/player_model.js';
import { createArmorVisualSystem } from '../player/armor_visuals.js';
import { normalizeEquipment } from '../player/armor_definitions.js';

function smoothFactor(speed, delta) {
    return 1 - Math.exp(-speed * Math.max(0, Number(delta) || 0));
}

export function createInventoryPlayerPreview() {
    const canvas = document.createElement('canvas');
    canvas.className = 'mc-player-preview-canvas';
    canvas.width = 196;
    canvas.height = 280;
    canvas.setAttribute('aria-label', 'Prévia do jogador');

    let previewRenderer = null;
    let previewScene = null;
    let previewCamera = null;
    let previewModel = null;
    let previewParts = null;
    let mountedHost = null;
    let active = false;
    let targetYaw = 0;
    let targetPitch = 0;
    let currentYaw = 0;
    let currentPitch = 0;
    let initialized = false;
    let disposed = false;
    let contextLost = false;
    let previewEquipment = normalizeEquipment(null);
    let armorSystem = null;

    async function initialize() {
        if (initialized || disposed) return;
        initialized = true;

        previewRenderer = new THREE.WebGLRenderer({
            canvas,
            alpha: true,
            antialias: false,
            powerPreference: 'default',
            stencil: false,
            depth: true
        });

        previewRenderer.setPixelRatio(1);
        previewRenderer.setSize(canvas.width, canvas.height, false);
        previewRenderer.outputColorSpace = THREE.SRGBColorSpace;
        previewRenderer.toneMapping = THREE.ACESFilmicToneMapping;
        previewRenderer.toneMappingExposure = 1.05;
        previewRenderer.setClearColor(0x000000, 0);

        previewRenderer.domElement.addEventListener('webglcontextlost', event => {
            event.preventDefault();
            contextLost = true;
            canvas.classList.add('webgl-context-lost');
        }, false);

        previewRenderer.domElement.addEventListener('webglcontextrestored', () => {
            contextLost = false;
            canvas.classList.remove('webgl-context-lost');
            renderNow();
        }, false);

        previewScene = new THREE.Scene();

        previewCamera = new THREE.OrthographicCamera(
            -0.66,
            0.66,
            1.02,
            -1.02,
            0.05,
            10
        );
        previewCamera.position.set(0, 0.93, 4.1);
        previewCamera.lookAt(0, 0.93, 0);

        const hemi = new THREE.HemisphereLight(0xf8fbff, 0x4a3528, 2.15);
        previewScene.add(hemi);

        const key = new THREE.DirectionalLight(0xffffff, 2.4);
        key.position.set(-2.2, 3.6, 4.5);
        previewScene.add(key);

        const fill = new THREE.DirectionalLight(0x8fb8ff, 0.75);
        fill.position.set(3.4, 1.6, 1.5);
        previewScene.add(fill);

        previewModel = await createPlayerModel({
            name: 'inventory-player-preview',
            scale: 1,
            castShadow: false,
            receiveShadow: false,
            watchSkinChanges: true,
            visibilityFill: 0.018
        });

        if (disposed) {
            disposePlayerModel(previewModel);
            previewModel = null;
            return;
        }

        previewScene.add(previewModel);
        previewParts = getPlayerModelParts(previewModel);
        armorSystem = createArmorVisualSystem({
            model: previewModel,
            getEquipment: () => previewEquipment
        });
        armorSystem.update(true);
        previewModel.position.y = 0;
        previewModel.rotation.y = 0;
        renderNow();
    }

    function mount(host) {
        if (!host || disposed) return;
        mountedHost = host;
        canvas.hidden = false;
        canvas.style.display = 'block';
        canvas.style.visibility = 'visible';
        if (canvas.parentElement !== host) {
            host.replaceChildren(canvas);
        }
        void initialize();
    }

    function unmount() {
        active = false;
        canvas.classList.remove('active');
        // Explicitly hide the WebGL canvas before detaching it. Chromium can
        // otherwise keep the last compositor frame alive for a moment while
        // switching creative tabs, which makes the player preview appear on
        // top of the item catalog.
        canvas.hidden = true;
        canvas.style.display = 'none';
        canvas.style.visibility = 'hidden';
        if (canvas.parentElement) canvas.remove();
        mountedHost = null;
    }

    function setActive(value) {
        active = Boolean(value);
        canvas.classList.toggle('active', active);
        if (active) {
            canvas.hidden = false;
            canvas.style.display = 'block';
            canvas.style.visibility = 'visible';
            renderNow();
        }
        else {
            canvas.style.visibility = 'hidden';
        }
    }

    function setPointer(clientX, clientY) {
        if (!mountedHost || !active) return;
        const rect = mountedHost.getBoundingClientRect();
        if (!rect.width || !rect.height) return;

        const centerX = rect.left + rect.width * 0.5;
        const centerY = rect.top + rect.height * 0.5;
        const nx = THREE.MathUtils.clamp((clientX - centerX) / Math.max(40, rect.width), -1.6, 1.6);
        const ny = THREE.MathUtils.clamp((clientY - centerY) / Math.max(60, rect.height), -1.4, 1.4);

        targetYaw = nx * 0.56;
        targetPitch = ny * 0.26;
    }

    function renderNow() {
        if (contextLost || !previewRenderer || !previewScene || !previewCamera || !previewModel || !active) return;
        previewRenderer.render(previewScene, previewCamera);
    }

    function setEquipment(nextEquipment) {
        previewEquipment = normalizeEquipment(nextEquipment);
        armorSystem?.update?.(true);
        renderNow();
    }

    function update(delta) {
        if (!active || !previewModel || !previewRenderer) return;

        armorSystem?.update?.();

        const blend = smoothFactor(9, delta);
        currentYaw = THREE.MathUtils.lerp(currentYaw, targetYaw, blend);
        currentPitch = THREE.MathUtils.lerp(currentPitch, targetPitch, blend);

        previewModel.rotation.y = currentYaw * 0.48;

        if (previewParts?.head) {
            previewParts.head.rotation.y = currentYaw * 0.72;
            previewParts.head.rotation.x = THREE.MathUtils.clamp(currentPitch, -0.35, 0.32);
        }

        if (previewParts?.body) {
            previewParts.body.rotation.y = currentYaw * 0.14;
        }

        if (previewParts?.rightArm) {
            previewParts.rightArm.rotation.z = 0.045;
        }
        if (previewParts?.leftArm) {
            previewParts.leftArm.rotation.z = -0.045;
        }

        renderNow();
    }

    function dispose() {
        disposed = true;
        active = false;
        armorSystem?.dispose?.();
        armorSystem = null;
        if (previewModel) {
            disposePlayerModel(previewModel);
            previewModel = null;
        }
        previewRenderer?.dispose?.();
        previewRenderer = null;
        previewScene = null;
        previewCamera = null;
        previewParts = null;
        canvas.remove();
    }

    return {
        canvas,
        mount,
        unmount,
        setActive,
        setPointer,
        setEquipment,
        update,
        dispose
    };
}
