import * as lightingApi from '../world/lighting.js';

import {
    getWorldSeed
} from '../world/world_seed.js';

let cheatContext = null;
let cheatsEnabled = true;
let outputSink = null;
let standaloneConsoleEnabled = true;

let root = null;
let consolePanel = null;
let outputElement = null;
let inputElement = null;
let hintElement = null;

let opened = false;

let keyboardHandler = null;

let messageTimer = null;

const commandHistory = [];

let historyIndex = 0;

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

function normalizeBoolean(
    value,
    fallback = false
) {

    if (
        typeof value ===
        'boolean'
    ) {

        return value;

    }

    const text =
        String(
            value ?? ''
        )
            .trim()
            .toLowerCase();

    if (
        text === 'true' ||
        text === 'on' ||
        text === '1' ||
        text === 'yes' ||
        text === 'enable' ||
        text === 'enabled'
    ) {

        return true;

    }

    if (
        text === 'false' ||
        text === 'off' ||
        text === '0' ||
        text === 'no' ||
        text === 'disable' ||
        text === 'disabled'
    ) {

        return false;

    }

    return fallback;

}

function formatNumber(
    value,
    digits = 2
) {

    const number =
        Number(
            value
        );

    if (
        !Number.isFinite(
            number
        )
    ) {

        return '0';

    }

    return number
        .toFixed(
            digits
        )
        .replace(
            /\.?0+$/,
            ''
        );

}

function tokenize(
    text
) {

    const result = [];

    const regex =
        /"([^"]*)"|'([^']*)'|(\S+)/g;

    let match;

    while (
        (
            match =
                regex.exec(
                    text
                )
        ) !== null
    ) {

        result.push(
            match[1] ??
            match[2] ??
            match[3]
        );

    }

    return result;

}

function callLightingApi(
    functionName,
    ...args
) {

    const fn =
        lightingApi[
            functionName
        ];

    if (
        typeof fn !==
        'function'
    ) {

        return undefined;

    }

    try {

        return fn(
            ...args
        );

    }
    catch (
        error
    ) {

        console.warn(
            `[Cheats] lighting.${functionName} falhou:`,
            error
        );

        return undefined;

    }

}

function getWorldTimeSafe(
    lighting
) {

    const result =
        callLightingApi(
            'getWorldTime',
            lighting
        );

    if (
        Number.isFinite(
            Number(
                result
            )
        )
    ) {

        return Math.round(
            Number(
                result
            )
        );

    }

    if (!lighting) {

        return 0;

    }

    const normalized =
        Number.isFinite(
            lighting.time
        )
            ? lighting.time

            : Number.isFinite(
                lighting.timeOfDay
            )
                ? lighting.timeOfDay
                : 0;

    return Math.round(

        (
            (
                normalized %
                1
            ) +
            1
        ) %
        1 *
        24000

    );

}

function setWorldTimeSafe(
    lighting,
    value
) {

    if (!lighting) {

        return 0;

    }

    const requested =
        Number(
            value
        );

    if (
        !Number.isFinite(
            requested
        )
    ) {

        return getWorldTimeSafe(
            lighting
        );

    }

    const apiResult =
        callLightingApi(
            'setWorldTime',
            lighting,
            requested
        );

    if (
        apiResult !==
        undefined
    ) {

        return getWorldTimeSafe(
            lighting
        );

    }

    const normalized =
        Math.abs(
            requested
        ) <=
        1
            ? requested

            : requested /
                24000;

    const wrapped =
        (
            (
                normalized %
                1
            ) +
            1
        ) %
        1;

    lighting.time =
        wrapped;

    lighting.timeOfDay =
        wrapped;

    return getWorldTimeSafe(
        lighting
    );

}

function setDayCycleSafe(
    lighting,
    enabled
) {

    if (!lighting) {

        return false;

    }

    const value =
        Boolean(
            enabled
        );

    const apiResult =
        callLightingApi(
            'setDayCycle',
            lighting,
            value
        );

    if (
        apiResult !==
        undefined
    ) {

        return Boolean(
            apiResult
        );

    }

    lighting.dayCycleEnabled =
        value;

    return value;

}

function getDayCycleSafe(
    lighting
) {

    if (!lighting) {

        return false;

    }

    const apiResult =
        callLightingApi(
            'getDayCycle',
            lighting
        );

    if (
        apiResult !==
        undefined
    ) {

        return Boolean(
            apiResult
        );

    }

    return (
        lighting.dayCycleEnabled !==
        false
    );

}

function setTimeScaleSafe(
    lighting,
    value
) {

    if (!lighting) {

        return 1;

    }

    const number =
        Number(
            value
        );

    if (
        !Number.isFinite(
            number
        )
    ) {

        return getTimeScaleSafe(
            lighting
        );

    }

    const safeValue =
        clamp(
            number,
            0,
            100
        );

    const apiResult =
        callLightingApi(
            'setTimeScale',
            lighting,
            safeValue
        );

    if (
        apiResult !==
        undefined
    ) {

        return Number(
            apiResult
        );

    }

    lighting.timeScale =
        safeValue;

    return safeValue;

}

function getTimeScaleSafe(
    lighting
) {

    if (!lighting) {

        return 1;

    }

    const apiResult =
        callLightingApi(
            'getTimeScale',
            lighting
        );

    if (
        Number.isFinite(
            Number(
                apiResult
            )
        )
    ) {

        return Number(
            apiResult
        );

    }

    return (
        Number.isFinite(
            lighting.timeScale
        )
            ? lighting.timeScale
            : 1
    );

}

function setWindSafe(
    lighting,
    enabled
) {

    if (!lighting) {

        return false;

    }

    const value =
        Boolean(
            enabled
        );

    const apiResult =
        callLightingApi(
            'setWind',
            lighting,
            value
        );

    if (
        apiResult !==
        undefined
    ) {

        return Boolean(
            apiResult
        );

    }

    lighting.windEnabled =
        value;

    return value;

}

function getWindSafe(
    lighting
) {

    if (!lighting) {

        return false;

    }

    const apiResult =
        callLightingApi(
            'getWind',
            lighting
        );

    if (
        apiResult !==
        undefined
    ) {

        return Boolean(
            apiResult
        );

    }

    return (
        lighting.windEnabled !==
        false
    );

}

function setCloudsSafe(
    lighting,
    enabled
) {

    if (!lighting) {

        return false;

    }

    const value =
        Boolean(
            enabled
        );

    callLightingApi(
        'setClouds',
        lighting,
        value
    );

    lighting.cloudsEnabled =
        value;

    if (
        lighting.clouds
    ) {

        lighting.clouds.visible =
            value;

    }

    return value;

}

function setStarsSafe(
    lighting,
    enabled
) {

    if (!lighting) {

        return false;

    }

    const value =
        Boolean(
            enabled
        );

    callLightingApi(
        'setStars',
        lighting,
        value
    );

    lighting.starsEnabled =
        value;

    if (
        lighting.stars
    ) {

        lighting.stars.visible =
            value;

    }

    return value;

}

function setShadowsSafe(
    lighting,
    enabled
) {

    if (!lighting) {

        return false;

    }

    const value =
        Boolean(
            enabled
        );

    callLightingApi(
        'setShadows',
        lighting,
        value
    );

    lighting.shadows =
        value;

    if (
        lighting.sun
    ) {

        lighting.sun.castShadow =
            value;

    }

    lighting.scene
        ?.userData
        ?.requestShadowUpdate
        ?.();

    return value;

}

function setWeatherSafe(
    lighting,
    weather
) {

    if (!lighting) {

        return 'clear';

    }

    const normalized =
        String(
            weather ??
            'clear'
        )
            .trim()
            .toLowerCase();

    const type =
        normalized ===
            'rain' ||
        normalized ===
            'storm' ||
        normalized ===
            'thunder'
            ? normalized
            : 'clear';

    const apiResult =
        callLightingApi(
            'setWeather',
            lighting,
            type
        );

    if (
        apiResult !==
        undefined
    ) {

        return String(
            apiResult
        );

    }

    const raining =
        type !==
        'clear';

    const rainApiResult =
        callLightingApi(
            'setRain',
            lighting,
            raining
        );

    if (
        rainApiResult ===
        undefined
    ) {

        lighting.rainEnabled =
            raining;

        if (
            lighting.rain
        ) {

            lighting.rain.visible =
                raining;

        }

    }

    lighting.weather =
        type;

    return type;

}

function injectStyles() {

    if (
        document.getElementById(
            'cheat-console-style'
        )
    ) {

        return;

    }

    const style =
        document.createElement(
            'style'
        );

    style.id =
        'cheat-console-style';

    style.textContent =
        `
        #cheat-console-root {
            position: fixed;
            left: 0;
            top: 0;
            width: 100%;
            height: 100%;
            z-index: 999999;
            pointer-events: none;
            font-family: var(--ui-font, Arial, sans-serif);
        }

        #cheat-console {
            position: absolute;
            left: 18px;
            bottom: 74px;
            width: min(620px, calc(100vw - 36px));
            max-height: 310px;
            display: none;
            flex-direction: column;
            gap: 8px;
            pointer-events: auto;
        }

        #cheat-console.open {
            display: flex;
        }

        #cheat-console-output {
            max-height: 220px;
            overflow-y: auto;
            padding: 10px 12px;
            color: #fff;
            font-size: 13px;
            line-height: 1.45;
            text-shadow:
                2px 2px 0 rgba(0, 0, 0, 0.9);
            background:
                rgba(0, 0, 0, 0.48);
            border:
                1px solid rgba(255, 255, 255, 0.16);
            backdrop-filter:
                blur(3px);
        }

        .cheat-line {
            margin: 2px 0;
            white-space: pre-wrap;
            word-break: break-word;
        }

        .cheat-line.command {
            color: #dddddd;
        }

        .cheat-line.success {
            color: #9cff8f;
        }

        .cheat-line.error {
            color: #ff8080;
        }

        .cheat-line.info {
            color: #ffe58a;
        }

        #cheat-console-row {
            display: flex;
            align-items: center;
            background:
                rgba(0, 0, 0, 0.78);
            border:
                1px solid rgba(255, 255, 255, 0.28);
        }

        #cheat-console-prefix {
            padding-left: 10px;
            color: #ffffff;
            font-size: 17px;
            user-select: none;
        }

        #cheat-console-input {
            width: 100%;
            min-width: 0;
            border: 0;
            outline: 0;
            background: transparent;
            color: #ffffff;
            font: inherit;
            font-size: 15px;
            padding: 10px 10px 10px 5px;
            text-shadow:
                2px 2px 0 rgba(0, 0, 0, 0.9);
        }

        #cheat-console-hint {
            color: rgba(255, 255, 255, 0.62);
            font-size: 11px;
            padding-left: 3px;
            text-shadow:
                1px 1px 0 #000;
        }

        #cheat-message {
            position: absolute;
            left: 18px;
            bottom: 74px;
            max-width: min(620px, calc(100vw - 36px));
            padding: 7px 10px;
            display: none;
            color: #fff;
            font-size: 13px;
            background:
                rgba(0, 0, 0, 0.55);
            text-shadow:
                2px 2px 0 #000;
        }

        #cheat-message.visible {
            display: block;
        }
        `;

    document.head.appendChild(
        style
    );

}

function ensureUI() {

    if (
        root &&
        document.body.contains(
            root
        )
    ) {

        return;

    }

    injectStyles();

    root =
        document.createElement(
            'div'
        );

    root.id =
        'cheat-console-root';

    consolePanel =
        document.createElement(
            'div'
        );

    consolePanel.id =
        'cheat-console';

    outputElement =
        document.createElement(
            'div'
        );

    outputElement.id =
        'cheat-console-output';

    const row =
        document.createElement(
            'div'
        );

    row.id =
        'cheat-console-row';

    const prefix =
        document.createElement(
            'span'
        );

    prefix.id =
        'cheat-console-prefix';

    prefix.textContent =
        '/';

    inputElement =
        document.createElement(
            'input'
        );

    inputElement.id =
        'cheat-console-input';

    inputElement.type =
        'text';

    inputElement.autocomplete =
        'off';

    inputElement.spellcheck =
        false;

    inputElement.placeholder =
        'Digite um comando...';

    hintElement =
        document.createElement(
            'div'
        );

    hintElement.id =
        'cheat-console-hint';

    hintElement.textContent =
        'Enter executar • ↑/↓ histórico • Esc fechar • / abrir';

    row.append(
        prefix,
        inputElement
    );

    consolePanel.append(
        outputElement,
        row,
        hintElement
    );

    const floatingMessage =
        document.createElement(
            'div'
        );

    floatingMessage.id =
        'cheat-message';

    root.append(
        consolePanel,
        floatingMessage
    );

    document.body.appendChild(
        root
    );

    inputElement.addEventListener(
        'keydown',
        handleInputKeyDown
    );

}

function print(
    message,
    type = 'success'
) {

    if (typeof outputSink === 'function') {
        outputSink(String(message), type);
        return;
    }

    if (!standaloneConsoleEnabled) {
        return;
    }

    ensureUI();

    const line =
        document.createElement(
            'div'
        );

    line.className =
        `cheat-line ${type}`;

    line.textContent =
        String(
            message
        );

    outputElement.appendChild(
        line
    );

    while (
        outputElement.children
            .length >
        80
    ) {

        outputElement
            .firstElementChild
            ?.remove();

    }

    outputElement.scrollTop =
        outputElement.scrollHeight;

}

function showFloatingMessage(
    message
) {

    ensureUI();

    const element =
        document.getElementById(
            'cheat-message'
        );

    if (!element) {

        return;

    }

    element.textContent =
        String(
            message
        );

    element.classList.add(
        'visible'
    );

    clearTimeout(
        messageTimer
    );

    messageTimer =
        setTimeout(
            () => {

                element.classList.remove(
                    'visible'
                );

            },
            2600
        );

}

function openConsole(
    initialValue = ''
) {

    if (!standaloneConsoleEnabled) {
        return;
    }

    if (!cheatsEnabled) {
        console.info('[Cheats] Desativados para este mundo.');
        return {
            execute: () => false,
            open: () => {},
            close: () => {},
            isOpen: () => false,
            dispose: () => {}
        };
    }

    ensureUI();

    if (
        document.pointerLockElement
    ) {

        document.exitPointerLock?.();

    }

    opened =
        true;

    consolePanel.classList.add(
        'open'
    );

    inputElement.value =
        initialValue;

    requestAnimationFrame(
        () => {

            inputElement.focus();

            inputElement.setSelectionRange(
                inputElement.value.length,
                inputElement.value.length
            );

        }
    );

}

function closeConsole() {

    if (!consolePanel) {

        return;

    }

    opened =
        false;

    consolePanel.classList.remove(
        'open'
    );

    inputElement?.blur();

}

function parseTimeValue(
    value
) {

    const normalized =
        String(
            value ??
            ''
        )
            .trim()
            .toLowerCase();

    const namedTimes = {

        sunrise:
            0,

        dawn:
            0,

        morning:
            2000,

        day:
            6000,

        noon:
            6000,

        afternoon:
            9000,

        sunset:
            12000,

        dusk:
            12000,

        night:
            18000,

        midnight:
            18000

    };

    if (
        Object.prototype
            .hasOwnProperty
            .call(
                namedTimes,
                normalized
            )
    ) {

        return namedTimes[
            normalized
        ];

    }

    const number =
        Number(
            normalized
        );

    if (
        Number.isFinite(
            number
        )
    ) {

        return number;

    }

    return null;

}

function printHelp() {

    print(
        '=== DEV COMMANDS ===',
        'info'
    );

    print(
        '/time',
        'command'
    );

    print(
        '/time set <sunrise|day|noon|sunset|night|midnight|0-24000>',
        'command'
    );

    print(
        '/time add <ticks>',
        'command'
    );

    print(
        '/time speed <0-100>',
        'command'
    );

    print(
        '/daycycle <on|off>',
        'command'
    );

    print(
        '/weather <clear|rain|thunder>',
        'command'
    );

    print(
        '/wind <on|off>',
        'command'
    );

    print(
        '/clouds <on|off>',
        'command'
    );

    print(
        '/stars <on|off>',
        'command'
    );

    print(
        '/shadows <on|off>',
        'command'
    );

    print(
        '/gamemode <survival|creative>',
        'command'
    );

    print(
        '/tp <x> <y> <z>',
        'command'
    );

    print(
        '/position',
        'command'
    );

    print(
        '/seed',
        'command'
    );

    print(
        '/lighting',
        'command'
    );

    print(
        '/clear',
        'command'
    );

}

function commandTime(
    args
) {

    const lighting =
        cheatContext?.lighting;

    if (!lighting) {

        print(
            'Lighting não foi inicializado.',
            'error'
        );

        return;

    }

    if (
        args.length ===
        0
    ) {

        const time =
            getWorldTimeSafe(
                lighting
            );

        print(
            `Tempo atual: ${time} ticks.`
        );

        return;

    }

    const subcommand =
        String(
            args[0]
        ).toLowerCase();

    if (
        subcommand ===
        'set'
    ) {

        const value =
            parseTimeValue(
                args[1]
            );

        if (
            value ===
            null
        ) {

            print(
                'Uso: /time set <sunrise|day|noon|sunset|night|midnight|ticks>',
                'error'
            );

            return;

        }

        const finalTime =
            setWorldTimeSafe(
                lighting,
                value
            );

        print(
            `Tempo alterado para ${finalTime} ticks.`
        );

        return;

    }

    if (
        subcommand ===
        'add'
    ) {

        const amount =
            Number(
                args[1]
            );

        if (
            !Number.isFinite(
                amount
            )
        ) {

            print(
                'Uso: /time add <ticks>',
                'error'
            );

            return;

        }

        const current =
            getWorldTimeSafe(
                lighting
            );

        const result =
            setWorldTimeSafe(
                lighting,
                current +
                    amount
            );

        print(
            `Tempo: ${result} ticks.`
        );

        return;

    }

    if (
        subcommand ===
            'speed' ||
        subcommand ===
            'scale'
    ) {

        const value =
            Number(
                args[1]
            );

        if (
            !Number.isFinite(
                value
            )
        ) {

            print(
                `Velocidade atual: ${formatNumber(
                    getTimeScaleSafe(
                        lighting
                    )
                )}x`
            );

            return;

        }

        const result =
            setTimeScaleSafe(
                lighting,
                value
            );

        print(
            `Velocidade do tempo: ${formatNumber(
                result
            )}x`
        );

        return;

    }

    const directTime =
        parseTimeValue(
            subcommand
        );

    if (
        directTime !==
        null
    ) {

        const result =
            setWorldTimeSafe(
                lighting,
                directTime
            );

        print(
            `Tempo alterado para ${result} ticks.`
        );

        return;

    }

    print(
        'Uso: /time [set|add|speed]',
        'error'
    );

}

function commandDayCycle(
    args
) {

    const lighting =
        cheatContext?.lighting;

    if (!lighting) {

        print(
            'Lighting não foi inicializado.',
            'error'
        );

        return;

    }

    if (
        args.length ===
        0
    ) {

        print(
            `Day cycle: ${
                getDayCycleSafe(
                    lighting
                )
                    ? 'ON'
                    : 'OFF'
            }`
        );

        return;

    }

    const enabled =
        normalizeBoolean(
            args[0],
            getDayCycleSafe(
                lighting
            )
        );

    const result =
        setDayCycleSafe(
            lighting,
            enabled
        );

    print(
        `Day cycle: ${
            result
                ? 'ON'
                : 'OFF'
        }`
    );

}

function commandWeather(
    args
) {

    const lighting =
        cheatContext?.lighting;

    const type =
        String(
            args[0] ??
            ''
        )
            .toLowerCase();

    if (
        type !==
            'clear' &&
        type !==
            'rain' &&
        type !==
            'thunder'
    ) {

        print(
            'Uso: /weather <clear|rain|thunder>',
            'error'
        );

        return;

    }

    const result =
        setWeatherSafe(
            lighting,
            type
        );

    print(
        `Clima: ${result}.`
    );

}

function executeToggleCommand(
    name,
    args,
    getter,
    setter
) {

    const lighting =
        cheatContext?.lighting;

    if (!lighting) {

        print(
            'Lighting não foi inicializado.',
            'error'
        );

        return;

    }

    const current =
        Boolean(
            getter(
                lighting
            )
        );

    if (
        args.length ===
        0
    ) {

        print(
            `${name}: ${
                current
                    ? 'ON'
                    : 'OFF'
            }`
        );

        return;

    }

    const next =
        normalizeBoolean(
            args[0],
            current
        );

    const result =
        setter(
            lighting,
            next
        );

    print(
        `${name}: ${
            result
                ? 'ON'
                : 'OFF'
        }`
    );

}

function commandTeleport(
    args
) {

    const player =
        cheatContext?.player;

    if (!player) {

        print(
            'Player não encontrado.',
            'error'
        );

        return;

    }

    if (
        args.length <
        3
    ) {

        print(
            'Uso: /tp <x> <y> <z>',
            'error'
        );

        return;

    }

    const x =
        Number(
            args[0]
        );

    const y =
        Number(
            args[1]
        );

    const z =
        Number(
            args[2]
        );

    if (
        !Number.isFinite(
            x
        ) ||
        !Number.isFinite(
            y
        ) ||
        !Number.isFinite(
            z
        )
    ) {

        print(
            'Coordenadas inválidas.',
            'error'
        );

        return;

    }

    player.position.set(
        x,
        y,
        z
    );

    if (
        player.userData
    ) {

        player.userData.velocityY =
            0;

    }

    print(
        `Teleportado para ${formatNumber(
            x
        )}, ${formatNumber(
            y
        )}, ${formatNumber(
            z
        )}.`
    );

}

function commandPosition() {

    const player =
        cheatContext?.player;

    if (!player) {

        print(
            'Player não encontrado.',
            'error'
        );

        return;

    }

    print(
        `XYZ: ${formatNumber(
            player.position.x
        )} / ${formatNumber(
            player.position.y
        )} / ${formatNumber(
            player.position.z
        )}`
    );

}

function commandLighting() {

    const lighting =
        cheatContext?.lighting;

    if (!lighting) {

        print(
            'Lighting não foi inicializado.',
            'error'
        );

        return;

    }

    print(
        '=== LIGHTING STATUS ===',
        'info'
    );

    print(
        `Time: ${getWorldTimeSafe(
            lighting
        )}`
    );

    print(
        `Cycle: ${
            getDayCycleSafe(
                lighting
            )
                ? 'ON'
                : 'OFF'
        }`
    );

    print(
        `Time scale: ${formatNumber(
            getTimeScaleSafe(
                lighting
            )
        )}x`
    );

    print(
        `Wind: ${
            getWindSafe(
                lighting
            )
                ? 'ON'
                : 'OFF'
        }`
    );

    print(
        `Clouds: ${
            lighting.cloudsEnabled !==
            false
                ? 'ON'
                : 'OFF'
        }`
    );

    print(
        `Stars: ${
            lighting.starsEnabled !==
            false
                ? 'ON'
                : 'OFF'
        }`
    );

    print(
        `Shadows: ${
            lighting.shadows !==
            false
                ? 'ON'
                : 'OFF'
        }`
    );

    print(
        `Weather: ${
            lighting.weather ||
            (
                lighting.rainEnabled
                    ? 'rain'
                    : 'clear'
            )
        }`
    );

    if (
        Number.isFinite(
            lighting.skyExposure
        )
    ) {

        print(
            `Sky exposure: ${formatNumber(
                lighting.skyExposure,
                3
            )}`
        );

    }

}

export function executeCheatCommand(
    rawCommand
) {

    if (!cheatsEnabled) {
        return false;
    }

    const original =
        String(
            rawCommand ??
            ''
        ).trim();

    if (!original) {

        return false;

    }

    const commandText =
        original.startsWith(
            '/'
        )
            ? original.slice(
                1
            )
            : original;

    const tokens =
        tokenize(
            commandText
        );

    if (
        tokens.length ===
        0
    ) {

        return false;

    }

    const command =
        tokens
            .shift()
            .toLowerCase();

    const args =
        tokens;

    print(
        `/${commandText}`,
        'command'
    );

    switch (
        command
    ) {

        case 'help':

            printHelp();

            return true;

        case '?':

            printHelp();

            return true;

        case 'time':

            commandTime(
                args
            );

            return true;

        case 'timescale':
        case 'time-scale':

            if (
                args.length ===
                0
            ) {

                print(
                    `Time scale: ${formatNumber(
                        getTimeScaleSafe(
                            cheatContext?.lighting
                        )
                    )}x`
                );

            }
            else {

                const value =
                    Number(
                        args[0]
                    );

                if (
                    !Number.isFinite(
                        value
                    )
                ) {

                    print(
                        'Uso: /timescale <0-100>',
                        'error'
                    );

                }
                else {

                    print(
                        `Time scale: ${formatNumber(
                            setTimeScaleSafe(
                                cheatContext?.lighting,
                                value
                            )
                        )}x`
                    );

                }

            }

            return true;

        case 'daycycle':
        case 'day-cycle':
        case 'cycle':

            commandDayCycle(
                args
            );

            return true;

        case 'weather':

            commandWeather(
                args
            );

            return true;

        case 'rain':

            setWeatherSafe(
                cheatContext?.lighting,
                'rain'
            );

            print(
                'Chuva ativada.'
            );

            return true;

        case 'clearweather':
        case 'sunny':

            setWeatherSafe(
                cheatContext?.lighting,
                'clear'
            );

            print(
                'Clima limpo.'
            );

            return true;

        case 'wind':

            executeToggleCommand(

                'Wind',

                args,

                getWindSafe,

                setWindSafe

            );

            return true;

        case 'clouds':

            executeToggleCommand(

                'Clouds',

                args,

                lighting =>
                    lighting
                        ?.cloudsEnabled !==
                    false,

                setCloudsSafe

            );

            return true;

        case 'stars':

            executeToggleCommand(

                'Stars',

                args,

                lighting =>
                    lighting
                        ?.starsEnabled !==
                    false,

                setStarsSafe

            );

            return true;

        case 'shadows':
        case 'shadow':

            executeToggleCommand(

                'Shadows',

                args,

                lighting =>
                    lighting
                        ?.shadows !==
                    false,

                setShadowsSafe

            );

            return true;

        case 'gamemode':
        case 'gm': {

            const requested =
                String(args[0] || '')
                    .toLowerCase();

            const aliases = {
                '0': 'survival',
                '1': 'creative',
                's': 'survival',
                'c': 'creative'
            };

            const mode =
                aliases[requested] ||
                requested;

            if (mode !== 'survival' && mode !== 'creative') {
                print('Uso: /gamemode <survival|creative>', 'error');
                return true;
            }

            if (cheatContext?.player) {
                cheatContext.player.userData.gameMode = mode;
            }

            cheatContext?.onGameModeChange?.(mode);

            try {
                localStorage.setItem('projectMinecraft.gameMode', mode);
                const config = JSON.parse(localStorage.getItem('projectMinecraft.worldConfig') || '{}');
                config.gameMode = mode;
                localStorage.setItem('projectMinecraft.worldConfig', JSON.stringify(config));
            }
            catch {}

            print(`Modo de jogo alterado para ${mode}.`);
            return true;
        }

        case 'tp':
        case 'teleport':

            commandTeleport(
                args
            );

            return true;

        case 'position':
        case 'pos':
        case 'coords':
        case 'xyz':

            commandPosition();

            return true;

        case 'seed':

            try {

                print(
                    `Seed: ${getWorldSeed()}`
                );

            }
            catch {

                print(
                    'Não foi possível ler a seed.',
                    'error'
                );

            }

            return true;

        case 'lighting':
        case 'light':

            commandLighting();

            return true;

        case 'clear':

            if (
                outputElement
            ) {

                outputElement
                    .replaceChildren();

            }

            cheatContext
                ?.onClear
                ?.();

            return true;

        default:

            print(
                `Comando desconhecido: /${command}`,
                'error'
            );

            print(
                'Use /help para ver os comandos disponíveis.',
                'info'
            );

            // O comando já foi consumido e a mensagem de erro já foi
            // enviada ao chat. Retornar true evita uma segunda mensagem de
            // "comando desconhecido" pelo roteador do multiplayer.
            return true;

    }

}

function submitCurrentCommand() {

    const value =
        inputElement
            ?.value
            ?.trim();

    if (!value) {

        closeConsole();

        return;

    }

    commandHistory.push(
        value
    );

    if (
        commandHistory.length >
        80
    ) {

        commandHistory.shift();

    }

    historyIndex =
        commandHistory.length;

    executeCheatCommand(
        value
    );

    inputElement.value =
        '';

}

function handleInputKeyDown(
    event
) {

    event.stopPropagation();

    if (
        event.key ===
        'Enter'
    ) {

        event.preventDefault();

        submitCurrentCommand();

        return;

    }

    if (
        event.key ===
        'Escape'
    ) {

        event.preventDefault();

        closeConsole();

        return;

    }

    if (
        event.key ===
        'ArrowUp'
    ) {

        event.preventDefault();

        if (
            commandHistory.length ===
            0
        ) {

            return;

        }

        historyIndex =
            Math.max(
                0,
                historyIndex -
                    1
            );

        inputElement.value =
            commandHistory[
                historyIndex
            ] ??
            '';

        requestAnimationFrame(
            () => {

                inputElement.setSelectionRange(
                    inputElement.value.length,
                    inputElement.value.length
                );

            }
        );

        return;

    }

    if (
        event.key ===
        'ArrowDown'
    ) {

        event.preventDefault();

        if (
            commandHistory.length ===
            0
        ) {

            return;

        }

        historyIndex =
            Math.min(
                commandHistory.length,
                historyIndex +
                    1
            );

        inputElement.value =
            commandHistory[
                historyIndex
            ] ??
            '';

        requestAnimationFrame(
            () => {

                inputElement.setSelectionRange(
                    inputElement.value.length,
                    inputElement.value.length
                );

            }
        );

    }

}

function handleGlobalKeyDown(
    event
) {

    if (!cheatsEnabled) {
        return;
    }

    const target =
        event.target;

    const typing =
        target instanceof
            HTMLInputElement ||
        target instanceof
            HTMLTextAreaElement ||
        target?.isContentEditable;

    if (
        opened
    ) {

        return;

    }

    if (typing) {

        return;

    }

    if (
        event.key ===
        '/'
    ) {

        event.preventDefault();
        event.stopPropagation();

        openConsole();

        return;

    }

    if (
        event.key ===
        't' ||
        event.key ===
        'T'
    ) {

        event.preventDefault();
        event.stopPropagation();

        openConsole();

    }

}

export function setupCheats({
    scene,
    player,
    camera,
    blocks,
    lighting,
    enabled = true,
    onGameModeChange = null,
    onOutput = null,
    onClear = null,
    useConsole = true
} = {}) {

    cheatsEnabled = Boolean(enabled);
    outputSink = typeof onOutput === 'function' ? onOutput : null;
    standaloneConsoleEnabled = useConsole !== false;

    cheatContext = {

        scene:
            scene ||
            null,

        player:
            player ||
            scene
                ?.userData
                ?.player ||
            null,

        camera:
            camera ||
            null,

        blocks:
            blocks ||
            null,

        lighting:
            lighting ||
            scene
                ?.userData
                ?.lighting ||
            null,

        onGameModeChange:
            typeof onGameModeChange === 'function'
                ? onGameModeChange
                : null,

        onClear:
            typeof onClear === 'function'
                ? onClear
                : null

    };

    if (
        keyboardHandler
    ) {

        window.removeEventListener(
            'keydown',
            keyboardHandler,
            true
        );

        keyboardHandler = null;

    }

    if (standaloneConsoleEnabled) {
        ensureUI();
        keyboardHandler = handleGlobalKeyDown;
        window.addEventListener(
            'keydown',
            keyboardHandler,
            true
        );
    }
    else {
        closeConsole();
        root?.remove();
        root = null;
        consolePanel = null;
        outputElement = null;
        inputElement = null;
        hintElement = null;
    }

    window.executeCheat =
        command =>
            executeCheatCommand(
                command
            );

    window.openCheatConsole =
        () =>
            openConsole();

    window.closeCheatConsole =
        () =>
            closeConsole();

    console.info(
        '[Cheats] Sistema iniciado. Pressione "/" e use /help.'
    );

    return {

        execute:
            executeCheatCommand,

        open:
            openConsole,

        close:
            closeConsole,

        isOpen() {

            return opened;

        },

        dispose() {

            closeConsole();

            if (
                keyboardHandler
            ) {

                window.removeEventListener(
                    'keydown',
                    keyboardHandler,
                    true
                );

                keyboardHandler =
                    null;

            }

            root?.remove();

            root =
                null;

            consolePanel =
                null;

            outputElement =
                null;

            inputElement =
                null;

            hintElement =
                null;

        }

    };

}

export function isCheatConsoleOpen() {

    return opened;

}

export function openCheatConsole() {

    openConsole();

}

export function closeCheatConsole() {

    closeConsole();

}
