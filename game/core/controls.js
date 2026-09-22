const DOUBLE_W_TIME =
    280;

const DOUBLE_SPACE_TIME =
    300;

const KEYBOARD_LOOK_SPEED =
    1.85;

const BASE_SENSITIVITY =
    0.0005;

const SENSITIVITY_RANGE =
    0.003;

const GAMEPLAY_KEY_CODES =
    new Set([
        'KeyW',
        'KeyA',
        'KeyS',
        'KeyD',
        'KeyC',
        'Space',
        'ShiftLeft',
        'ShiftRight',
        'ControlLeft',
        'ControlRight',
        'ArrowLeft',
        'ArrowRight'
    ]);

const GAMEPLAY_LOCK_CODES =
    [
        'KeyW',
        'KeyA',
        'KeyS',
        'KeyD',
        'KeyC',
        'Space',
        'ShiftLeft',
        'ShiftRight',
        'ControlLeft',
        'ControlRight',
        'ArrowLeft',
        'ArrowRight'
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

function getSensitivityFromValue(
    value
) {

    const normalized =
        clamp(
            Number(value) || 50,
            0,
            100
        ) / 100;

    return (
        BASE_SENSITIVITY +
        SENSITIVITY_RANGE *
        normalized
    );

}

function loadMouseSensitivity() {

    try {

        const saved =
            localStorage.getItem(
                'minecraftSettings'
            );

        if (!saved) {

            return getSensitivityFromValue(
                50
            );

        }

        const settings =
            JSON.parse(
                saved
            );

        return getSensitivityFromValue(
            settings.sensitivity
        );

    }
    catch {

        return getSensitivityFromValue(
            50
        );

    }

}

export function setupControls(
    renderer,
    player,
    camera,
    isPaused
) {

    const keys = {};

    let yaw =
        player.rotation.y || 0;

    let pitch =
        camera.rotation.x || 0;

    let mouseSensitivity =
        loadMouseSensitivity();

    let controlHeld =
        false;

    let shiftHeld =
        false;

    let doubleWSprint =
        false;

    let lastWPress =
        -Infinity;

    let lastSpacePress =
        -Infinity;

    function paused() {

        return (
            typeof isPaused ===
                'function' &&
            isPaused()
        );

    }

    function hasGameFocus() {
        return document.pointerLockElement === renderer.domElement;
    }

    function isEditableTarget(target) {
        return Boolean(
            target &&
            (
                target.tagName === 'INPUT' ||
                target.tagName === 'TEXTAREA' ||
                target.tagName === 'SELECT' ||
                target.isContentEditable
            )
        );
    }

    function preventBrowserGameplayShortcut(event) {
        if (
            paused() ||
            !hasGameFocus() ||
            isEditableTarget(event.target)
        ) {
            return;
        }

        const modifiedMovementKey =
            (event.ctrlKey || event.metaKey || event.altKey) &&
            (
                event.code === 'KeyW' ||
                event.code === 'KeyA' ||
                event.code === 'KeyS' ||
                event.code === 'KeyD'
            );

        if (
            GAMEPLAY_KEY_CODES.has(event.code) ||
            modifiedMovementKey
        ) {
            // Evita seleção da página, salvar, favoritos, rolagem e outros
            // atalhos do navegador enquanto o mouse está capturado pelo jogo.
            // Ctrl+W pode continuar reservado pelo navegador em alguns ambientes;
            // Keyboard Lock abaixo cobre os navegadores que permitem capturá-lo.
            event.preventDefault();
        }
    }

    async function lockGameplayKeyboard() {
        const keyboard =
            globalThis.navigator?.keyboard;

        if (!keyboard?.lock) {
            return;
        }

        try {
            await keyboard.lock(
                GAMEPLAY_LOCK_CODES
            );
        }
        catch {
            // Keyboard Lock depende do navegador/contexto (ex.: fullscreen/PWA).
            // O preventDefault em captura continua protegendo os atalhos comuns.
        }
    }

    function unlockGameplayKeyboard() {
        try {
            globalThis.navigator
                ?.keyboard
                ?.unlock?.();
        }
        catch {}
    }

    function syncMovementStates() {

        const forward =
            Boolean(
                keys['w']
            );

        const backwards =
            Boolean(
                keys['s']
            );

        const crouching =
            shiftHeld;

        const sprinting =
            (
                controlHeld ||
                doubleWSprint
            ) &&
            forward &&
            !backwards &&
            !crouching;

        keys.crouch =
            crouching;

        keys.sprint =
            sprinting;

        keys.controlSprint =
            controlHeld;

        keys.doubleTapSprint =
            doubleWSprint;

        keys['c'] =
            crouching;

        keys['shift'] =
            sprinting;

    }

    function requestPerspectiveCycle() {

        window.dispatchEvent(
            new CustomEvent(
                'project-minecraft-perspective-cycle'
            )
        );

    }

    function onKeyDown(
        event
    ) {

        if (
            event.code ===
            'F5'
        ) {

            event.preventDefault();

            if (
                !paused()
            ) {

                requestPerspectiveCycle();

            }

            return;

        }

        if (
            paused()
        ) {

            return;

        }

        if (!hasGameFocus()) {
            return;
        }

        const key =
            event.key
                .toLowerCase();

        if (
            event.code ===
                'ShiftLeft' ||
            event.code ===
                'ShiftRight'
        ) {

            shiftHeld =
                true;

            syncMovementStates();

            return;

        }

        if (
            event.code ===
                'ControlLeft' ||
            event.code ===
                'ControlRight'
        ) {

            controlHeld =
                true;

            syncMovementStates();

            return;

        }

        if (
            event.code ===
                'KeyW' &&
            !event.repeat
        ) {

            const now =
                performance.now();

            if (
                now -
                    lastWPress <=
                DOUBLE_W_TIME
            ) {

                doubleWSprint =
                    true;

            }

            lastWPress =
                now;

        }

        if (
            event.code ===
                'Space' &&
            !event.repeat
        ) {

            const now =
                performance.now();

            if (
                now -
                    lastSpacePress <=
                DOUBLE_SPACE_TIME
            ) {

                keys.toggleFlight =
                    true;

                lastSpacePress =
                    -Infinity;

            }
            else {

                lastSpacePress =
                    now;

            }

        }

        if (
            event.code ===
                'ArrowLeft' ||
            event.code ===
                'ArrowRight'
        ) {

            event.preventDefault();

        }

        if (
            key !== 'shift' &&
            key !== 'control'
        ) {

            keys[key] =
                true;

        }

        if (
            event.code ===
            'Space'
        ) {

            event.preventDefault();

        }

        syncMovementStates();

    }

    function onKeyUp(
        event
    ) {

        const key =
            event.key
                .toLowerCase();

        if (
            event.code ===
                'ShiftLeft' ||
            event.code ===
                'ShiftRight'
        ) {

            shiftHeld =
                false;

            syncMovementStates();

            return;

        }

        if (
            event.code ===
                'ControlLeft' ||
            event.code ===
                'ControlRight'
        ) {

            controlHeld =
                false;

            syncMovementStates();

            return;

        }

        if (
            event.code ===
            'KeyW'
        ) {

            doubleWSprint =
                false;

        }

        if (
            key !== 'shift' &&
            key !== 'control'
        ) {

            keys[key] =
                false;

        }

        syncMovementStates();

    }

    function resetKeys() {

        for (
            const key
            of Object.keys(
                keys
            )
        ) {

            if (
                typeof keys[key] ===
                'boolean'
            ) {

                keys[key] =
                    false;

            }

        }

        controlHeld =
            false;

        shiftHeld =
            false;

        doubleWSprint =
            false;

        lastSpacePress =
            -Infinity;

        syncMovementStates();

    }

    window.addEventListener(
        'keydown',
        preventBrowserGameplayShortcut,
        true
    );

    window.addEventListener(
        'keyup',
        preventBrowserGameplayShortcut,
        true
    );

    window.addEventListener(
        'keydown',
        onKeyDown
    );

    window.addEventListener(
        'keyup',
        onKeyUp
    );

    window.addEventListener(
        'blur',
        resetKeys
    );

    window.addEventListener(
        'project-minecraft-input-reset',
        resetKeys
    );

    window.addEventListener(
        'project-minecraft-ui-state',
        resetKeys
    );

    document.addEventListener(
        'pointerlockchange',
        () => {
            if (hasGameFocus()) {
                lockGameplayKeyboard();
                return;
            }

            unlockGameplayKeyboard();
            resetKeys();
        }
    );

    renderer.domElement
        .addEventListener(
            'click',
            () => {

                if (
                    paused()
                ) {

                    return;

                }

                if (
                    document
                        .pointerLockElement !==
                    renderer.domElement
                ) {

                    renderer
                        .domElement
                        .requestPointerLock();

                }

            }
        );

    document.addEventListener(
        'mousemove',
        event => {

            if (
                paused()
            ) {

                return;

            }

            if (
                document
                    .pointerLockElement !==
                renderer.domElement
            ) {

                return;

            }

            yaw -=
                event.movementX *
                mouseSensitivity;

            pitch -=
                event.movementY *
                mouseSensitivity;

            const maxPitch =
                Math.PI /
                    2 -
                0.01;

            pitch =
                clamp(
                    pitch,
                    -maxPitch,
                    maxPitch
                );

            player.rotation.y =
                yaw;

            camera.rotation.x =
                pitch;

            keys.lookYaw =
                yaw;

            keys.lookPitch =
                pitch;

        }
    );

    window.addEventListener(
        'minecraft-settings-change',
        event => {

            const sensitivity =
                event.detail
                    ?.sensitivity;

            if (
                sensitivity !==
                undefined
            ) {

                mouseSensitivity =
                    getSensitivityFromValue(
                        sensitivity
                    );

            }

        }
    );

    keys.isSprinting =
        () =>
            Boolean(
                keys.sprint
            );

    keys.isCrouching =
        () =>
            Boolean(
                keys.crouch
            );

    keys.getLookPitch =
        () =>
            pitch;

    keys.getLookYaw =
        () =>
            yaw;

    keys.updateLook =
        delta => {

            if (
                paused() ||
                !hasGameFocus()
            ) {

                return;

            }

            const direction =
                (keys['arrowleft'] ? 1 : 0) -
                (keys['arrowright'] ? 1 : 0);

            if (!direction) {
                return;
            }

            yaw +=
                direction *
                KEYBOARD_LOOK_SPEED *
                Math.min(
                    Math.max(
                        Number(delta) || 0,
                        0
                    ),
                    0.05
                );

            player.rotation.y =
                yaw;

            keys.lookYaw =
                yaw;

        };

    keys.reset =
        resetKeys;

    syncMovementStates();

    return keys;

}
