import * as THREE from 'three';

import {
    createPlayerModel,
    updatePlayerModel,
    disposePlayerModel
} from '../game/player/player_model.js';

import {
    savePlayerSkin,
    clearPlayerSkin,
    getSavedPlayerSkinName
} from '../game/player/player_skin.js';

let scene = null;
let camera = null;
let renderer = null;
let playerModel = null;

let animationFrame = null;
let resizeObserver = null;
let rendererContextLost = false;

const clock =
    new THREE.Clock();

let elapsedTime = 0;

let targetRotationY = -0.12;
let currentRotationY = -0.12;

let targetRotationX = 0;
let currentRotationX = 0;

function getElements() {

    return {

        canvas:
            document.getElementById(
                'player-avatar-canvas'
            ),

        stage:
            document.getElementById(
                'avatar-stage'
            ),

        uploadButton:
            document.getElementById(
                'upload-skin-button'
            ),

        removeButton:
            document.getElementById(
                'remove-skin-button'
            ),

        fileInput:
            document.getElementById(
                'skin-file-input'
            ),

        skinName:
            document.getElementById(
                'skin-file-name'
            )

    };

}

function createRenderer(
    canvas
) {

    const result =
        new THREE.WebGLRenderer({
            canvas,
            alpha: true,
            antialias: true,
            powerPreference:
                'high-performance'
        });

    result.setPixelRatio(
        Math.min(
            window.devicePixelRatio || 1,
            1.25
        )
    );

    result.setClearColor(
        0x000000,
        0
    );

    result.outputColorSpace =
        THREE.SRGBColorSpace;

    result.toneMapping =
        THREE.ACESFilmicToneMapping;

    result.toneMappingExposure =
        1.05;

    result.shadowMap.enabled =
        true;

    result.shadowMap.type =
        THREE.PCFSoftShadowMap;

    canvas.addEventListener('webglcontextlost', event => {
        event.preventDefault();
        rendererContextLost = true;
        canvas.closest('#avatar-stage')?.classList.add('webgl-context-lost');
        console.warn('[Avatar] WebGL context lost.');
    }, false);

    canvas.addEventListener('webglcontextrestored', () => {
        rendererContextLost = false;
        canvas.closest('#avatar-stage')?.classList.remove('webgl-context-lost');
        resizeRenderer();
        console.info('[Avatar] WebGL context restored.');
    }, false);

    return result;

}

function createAvatarLighting(
    targetScene
) {

    const hemisphere =
        new THREE.HemisphereLight(
            0xcce8ff,
            0x243126,
            2.2
        );

    targetScene.add(
        hemisphere
    );

    const keyLight =
        new THREE.DirectionalLight(
            0xffffff,
            3.2
        );

    keyLight.position.set(
        3,
        5,
        4
    );

    keyLight.castShadow =
        true;

    keyLight.shadow.mapSize.set(
        512,
        512
    );

    targetScene.add(
        keyLight
    );

    const fillLight =
        new THREE.DirectionalLight(
            0x7eb8ff,
            1.5
        );

    fillLight.position.set(
        -4,
        2.5,
        2
    );

    targetScene.add(
        fillLight
    );

    const rimLight =
        new THREE.DirectionalLight(
            0x7affb2,
            0.75
        );

    rimLight.position.set(
        2,
        3,
        -4
    );

    targetScene.add(
        rimLight
    );

}

function createGroundShadow(
    targetScene
) {

    const geometry =
        new THREE.CircleGeometry(
            0.72,
            32
        );

    const material =
        new THREE.ShadowMaterial({
            color:
                0x000000,

            opacity:
                0.32,

            transparent:
                true
        });

    const ground =
        new THREE.Mesh(
            geometry,
            material
        );

    ground.rotation.x =
        -Math.PI / 2;

    ground.position.y =
        -0.015;

    ground.receiveShadow =
        true;

    targetScene.add(
        ground
    );

}

function resizeRenderer() {

    const elements =
        getElements();

    if (
        !renderer ||
        !camera ||
        !elements.stage
    ) {
        return;
    }

    const rect =
        elements.stage
            .getBoundingClientRect();

    const width =
        Math.max(
            1,
            Math.round(
                rect.width
            )
        );

    const height =
        Math.max(
            1,
            Math.round(
                rect.height
            )
        );

    renderer.setSize(
        width,
        height,
        false
    );

    camera.aspect =
        width / height;

    camera.updateProjectionMatrix();

}

function updateSkinName(
    name = null
) {

    const elements =
        getElements();

    if (
        !elements.skinName
    ) {
        return;
    }

    const savedName =
        name ||
        getSavedPlayerSkinName();

    elements.skinName.textContent =
        savedName ||
        'STEVE PADRÃO';

}

async function handleSkinFile(
    file
) {

    if (
        !file
    ) {
        return;
    }

    try {

        const result =
            await savePlayerSkin(
                file
            );

        updateSkinName(
            result.fileName
        );

    }
    catch (error) {

        console.error(
            '[Avatar] Erro ao importar skin:',
            error
        );

        window.alert(
            error.message ||
            'Não foi possível importar a skin.'
        );

    }

}

function setupSkinControls() {

    const elements =
        getElements();

    updateSkinName();

    if (
        elements.uploadButton &&
        elements.fileInput
    ) {

        elements.uploadButton.addEventListener(
            'click',
            () => {

                elements.fileInput.click();

            }
        );

        elements.fileInput.addEventListener(
            'change',
            async () => {

                const file =
                    elements.fileInput
                        .files?.[0];

                await handleSkinFile(
                    file
                );

                elements.fileInput.value =
                    '';

            }
        );

    }

    if (
        elements.removeButton
    ) {

        elements.removeButton.addEventListener(
            'click',
            () => {

                clearPlayerSkin();

                updateSkinName(
                    null
                );

            }
        );

    }

}

function setupMouseMovement() {

    const elements =
        getElements();

    if (
        !elements.stage
    ) {
        return;
    }

    elements.stage.addEventListener(
        'pointermove',
        event => {

            const rect =
                elements.stage
                    .getBoundingClientRect();

            const normalizedX =
                (
                    (
                        event.clientX -
                        rect.left
                    ) /
                    rect.width
                ) * 2 - 1;

            const normalizedY =
                (
                    (
                        event.clientY -
                        rect.top
                    ) /
                    rect.height
                ) * 2 - 1;

            targetRotationY =
                -0.12 +
                normalizedX *
                0.23;

            targetRotationX =
                normalizedY *
                0.035;

        }
    );

    elements.stage.addEventListener(
        'pointerleave',
        () => {

            targetRotationY =
                -0.12;

            targetRotationX =
                0;

        }
    );

}

function animate() {

    animationFrame =
        requestAnimationFrame(
            animate
        );

    const delta =
        Math.min(
            clock.getDelta(),
            0.05
        );

    elapsedTime +=
        delta;

    if (
        playerModel
    ) {

        updatePlayerModel(
            playerModel,
            {
                delta,
                time:
                    elapsedTime,

                moving:
                    false,

                sprinting:
                    false,

                crouching:
                    false,

                grounded:
                    true,

                lookPitch:
                    0,

                lookYaw:
                    0
            }
        );

        currentRotationY =
            THREE.MathUtils.lerp(
                currentRotationY,
                targetRotationY,
                0.075
            );

        currentRotationX =
            THREE.MathUtils.lerp(
                currentRotationX,
                targetRotationX,
                0.075
            );

        playerModel.rotation.y =
            currentRotationY;

        playerModel.rotation.x =
            currentRotationX;

    }

    if (!rendererContextLost) {
        renderer?.render(
            scene,
            camera
        );
    }

}

async function initializeAvatar() {

    const elements =
        getElements();

    if (
        !elements.canvas ||
        !elements.stage
    ) {

        console.warn(
            '[Avatar] Canvas do personagem não encontrado.'
        );

        return;

    }

    scene =
        new THREE.Scene();

    camera =
        new THREE.PerspectiveCamera(
            28,
            1,
            0.01,
            20
        );

    camera.position.set(
        0,
        0.93,
        4.25
    );

    camera.lookAt(
        0,
        0.93,
        0
    );

    renderer =
        createRenderer(
            elements.canvas
        );

    createAvatarLighting(
        scene
    );

    createGroundShadow(
        scene
    );

    playerModel =
        await createPlayerModel({
            name:
                'lobby-player',

            scale:
                1.08,

            castShadow:
                true,

            receiveShadow:
                true,

            watchSkinChanges:
                true
        });

    playerModel.rotation.y =
        currentRotationY;

    scene.add(
        playerModel
    );

    resizeRenderer();

    resizeObserver =
        new ResizeObserver(
            resizeRenderer
        );

    resizeObserver.observe(
        elements.stage
    );

    setupSkinControls();

    setupMouseMovement();

    clock.start();

    animate();

    console.info(
        '[Avatar] Personagem 3D do lobby carregado.'
    );

}

function destroyAvatar() {

    if (
        animationFrame
    ) {

        cancelAnimationFrame(
            animationFrame
        );

    }

    resizeObserver
        ?.disconnect();

    if (
        playerModel
    ) {

        disposePlayerModel(
            playerModel
        );

    }

    renderer
        ?.dispose();

    playerModel =
        null;

    renderer =
        null;

    camera =
        null;

    scene =
        null;

}

document.addEventListener(
    'DOMContentLoaded',
    initializeAvatar
);

window.addEventListener(
    'pagehide',
    destroyAvatar
);
