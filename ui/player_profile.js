import {
    getSavedPlayerSkin,
    onPlayerSkinChanged
} from '../game/player/player_skin.js';

const USERNAME_STORAGE_KEY =
    'projectMinecraft.playerUsername';

const USERNAME_EVENT =
    'project-minecraft-username-changed';

export function getPlayerUsername() {

    try {

        const saved =
            localStorage.getItem(
                USERNAME_STORAGE_KEY
            );

        if (
            saved &&
            saved.trim()
        ) {

            return saved.trim();

        }

    }
    catch {
    }

    return 'PLAYER';

}

export function setPlayerUsername(
    username
) {

    let value =
        String(
            username ?? ''
        )
            .trim()
            .replace(
                /\s+/g,
                ' '
            )
            .slice(
                0,
                16
            );

    if (!value) {

        value =
            'PLAYER';

    }

    try {

        localStorage.setItem(
            USERNAME_STORAGE_KEY,
            value
        );

    }
    catch {
    }

    updatePlayerUsernameElements();

    window.dispatchEvent(
        new CustomEvent(
            USERNAME_EVENT,
            {
                detail: {
                    username:
                        value
                }
            }
        )
    );

    return value;

}

export function updatePlayerUsernameElements(
    root = document
) {

    const username =
        getPlayerUsername();

    root
        .querySelectorAll(
            '[data-player-username]'
        )
        .forEach(
            element => {

                element.textContent =
                    username;

            }
        );

}

export function onPlayerUsernameChanged(
    callback
) {

    const handler =
        event => {

            callback(
                event.detail?.username ??
                getPlayerUsername()
            );

        };

    window.addEventListener(
        USERNAME_EVENT,
        handler
    );

    return () => {

        window.removeEventListener(
            USERNAME_EVENT,
            handler
        );

    };

}

function installProfileStyles() {

    if (
        document.getElementById(
            'pm-profile-style'
        )
    ) {

        return;

    }

    const style =
        document.createElement(
            'style'
        );

    style.id =
        'pm-profile-style';

    style.textContent = `

        .pm-profile-shell {
            display: flex;
            align-items: center;

            gap: 9px;

            min-width: 0;
        }

        .pm-profile-head-wrap {
            position: relative;

            width: 34px;
            height: 34px;

            flex:
                0
                0
                34px;

            overflow: hidden;

            border:
                1px solid
                rgba(255, 255, 255, 0.22);

            background:
                rgba(0, 0, 0, 0.28);
        }

        .pm-profile-head {
            width: 100%;
            height: 100%;

            display: block;

            image-rendering:
                pixelated;
        }

        .pm-profile-online {
            position: absolute;

            right: 2px;
            bottom: 2px;

            width: 7px;
            height: 7px;

            border:
                2px solid
                rgba(8, 12, 18, 0.95);

            border-radius: 50%;

            background:
                #53e65f;

            box-shadow:
                0
                0
                7px
                rgba(83, 230, 95, 0.75);
        }

        .pm-profile-name {
            overflow: hidden;

            max-width: 130px;

            color:
                inherit;

            font:
                inherit;

            font-weight: 700;

            text-overflow:
                ellipsis;

            white-space:
                nowrap;
        }

        .pm-profile-edit {
            width: 28px;
            height: 28px;

            flex:
                0
                0
                28px;

            display: flex;
            align-items: center;
            justify-content: center;

            padding: 0;

            border:
                0;

            background:
                transparent;

            color:
                rgba(255, 255, 255, 0.58);

            cursor: pointer;

            transition:
                color 140ms ease,
                transform 140ms ease;
        }

        .pm-profile-edit:hover {
            color:
                #ffffff;

            transform:
                scale(1.08);
        }

        .pm-profile-edit svg {
            width: 14px;
            height: 14px;

            fill: currentColor;
        }

        .pm-profile-editor {
            position: fixed;

            inset: 0;

            z-index: 50000;

            display: flex;
            align-items: center;
            justify-content: center;

            padding: 20px;

            visibility: hidden;

            opacity: 0;

            background:
                rgba(3, 6, 10, 0.68);

            backdrop-filter:
                blur(7px);

            transition:
                opacity 160ms ease,
                visibility 160ms;
        }

        .pm-profile-editor.open {
            visibility: visible;

            opacity: 1;
        }

        .pm-profile-editor-panel {
            width: min(
                390px,
                92vw
            );

            padding:
                25px;

            border:
                1px solid
                rgba(255, 255, 255, 0.16);

            background:
                rgba(11, 17, 24, 0.98);

            box-shadow:
                0
                25px
                70px
                rgba(0, 0, 0, 0.48);
        }

        .pm-profile-editor-eyebrow {
            display: block;

            margin-bottom: 6px;

            color:
                rgba(255, 255, 255, 0.4);

            font-size: 7px;

            letter-spacing: 1.6px;
        }

        .pm-profile-editor-title {
            margin: 0 0 22px;

            color:
                #ffffff;

            font-size: 20px;
        }

        .pm-profile-editor-input {
            width: 100%;
            height: 48px;

            padding:
                0
                13px;

            border:
                1px solid
                rgba(255, 255, 255, 0.17);

            outline: none;

            background:
                rgba(0, 0, 0, 0.28);

            color:
                #ffffff;

            font-family:
                inherit;

            font-size: 10px;

            letter-spacing:
                0.5px;
        }

        .pm-profile-editor-input:focus {
            border-color:
                #ffffff;
        }

        .pm-profile-editor-help {
            display: block;

            margin-top: 8px;

            color:
                rgba(255, 255, 255, 0.32);

            font-size: 7px;

            line-height: 1.5;
        }

        .pm-profile-editor-actions {
            display: grid;

            grid-template-columns:
                1fr
                1fr;

            gap: 8px;

            margin-top: 22px;
        }

        .pm-profile-editor-button {
            height: 44px;

            border:
                1px solid
                rgba(255, 255, 255, 0.22);

            background:
                rgba(255, 255, 255, 0.05);

            color:
                rgba(255, 255, 255, 0.75);

            font-family:
                inherit;

            font-size: 8px;
            font-weight: 900;

            cursor: pointer;
        }

        .pm-profile-editor-button.primary {
            border-color:
                #ffffff;

            background:
                #ffffff;

            color:
                #111820;
        }

        .pm-profile-editor-button:hover {
            border-color:
                #ffffff;
        }

    `;

    document.head.appendChild(
        style
    );

}

function drawDefaultHead(
    canvas
) {

    const context =
        canvas.getContext(
            '2d'
        );

    canvas.width =
        64;

    canvas.height =
        64;

    context.imageSmoothingEnabled =
        false;

    context.clearRect(
        0,
        0,
        64,
        64
    );

    context.fillStyle =
        '#b77b55';

    context.fillRect(
        0,
        0,
        64,
        64
    );

    context.fillStyle =
        '#3b271c';

    context.fillRect(
        0,
        0,
        64,
        16
    );

    context.fillRect(
        0,
        8,
        8,
        24
    );

    context.fillRect(
        56,
        8,
        8,
        24
    );

    context.fillStyle =
        '#ffffff';

    context.fillRect(
        12,
        27,
        16,
        8
    );

    context.fillRect(
        36,
        27,
        16,
        8
    );

    context.fillStyle =
        '#4467a4';

    context.fillRect(
        20,
        27,
        8,
        8
    );

    context.fillRect(
        36,
        27,
        8,
        8
    );

    context.fillStyle =
        '#8d563d';

    context.fillRect(
        28,
        37,
        8,
        7
    );

    context.fillStyle =
        '#4a2c22';

    context.fillRect(
        20,
        49,
        24,
        7
    );

}

function loadImage(
    source
) {

    return new Promise(
        (
            resolve,
            reject
        ) => {

            const image =
                new Image();

            image.onload =
                () => {

                    resolve(
                        image
                    );

                };

            image.onerror =
                reject;

            image.src =
                source;

        }
    );

}

export async function drawCurrentPlayerHead(
    canvas
) {

    if (!canvas) {
        return;
    }

    const context =
        canvas.getContext(
            '2d'
        );

    canvas.width =
        64;

    canvas.height =
        64;

    context.imageSmoothingEnabled =
        false;

    const source =
        getSavedPlayerSkin();

    if (!source) {

        drawDefaultHead(
            canvas
        );

        return;

    }

    try {

        const image =
            await loadImage(
                source
            );

        context.clearRect(
            0,
            0,
            64,
            64
        );

        context.drawImage(
            image,

            8,
            8,
            8,
            8,

            0,
            0,
            64,
            64
        );

        context.drawImage(
            image,

            40,
            8,
            8,
            8,

            0,
            0,
            64,
            64
        );

    }
    catch {

        drawDefaultHead(
            canvas
        );

    }

}

function createEditor() {

    const editor =
        document.createElement(
            'div'
        );

    editor.className =
        'pm-profile-editor';

    editor.innerHTML = `

        <div
            class="pm-profile-editor-panel"
            role="dialog"
            aria-modal="true"
            aria-label="Editar perfil"
        >

            <span
                class="pm-profile-editor-eyebrow"
            >
                PERFIL
            </span>

            <h2
                class="pm-profile-editor-title"
            >
                EDITAR USERNAME
            </h2>

            <input
                class="pm-profile-editor-input"
                type="text"
                maxlength="16"
                autocomplete="off"
                spellcheck="false"
            >

            <span
                class="pm-profile-editor-help"
            >
                Este nome será usado pelo Project Minecraft
                nas telas que exibirem seu perfil.
            </span>

            <div
                class="pm-profile-editor-actions"
            >

                <button
                    class="pm-profile-editor-button cancel"
                    type="button"
                >
                    CANCELAR
                </button>

                <button
                    class="pm-profile-editor-button primary save"
                    type="button"
                >
                    SALVAR
                </button>

            </div>

        </div>

    `;

    document.body.appendChild(
        editor
    );

    const input =
        editor.querySelector(
            '.pm-profile-editor-input'
        );

    const cancel =
        editor.querySelector(
            '.cancel'
        );

    const save =
        editor.querySelector(
            '.save'
        );

    function close() {

        editor.classList.remove(
            'open'
        );

    }

    function submit() {

        setPlayerUsername(
            input.value
        );

        close();

    }

    cancel.addEventListener(
        'click',
        close
    );

    save.addEventListener(
        'click',
        submit
    );

    editor.addEventListener(
        'pointerdown',
        event => {

            if (
                event.target ===
                editor
            ) {

                close();

            }

        }
    );

    input.addEventListener(
        'keydown',
        event => {

            if (
                event.key ===
                'Enter'
            ) {

                submit();

            }

            if (
                event.key ===
                'Escape'
            ) {

                close();

            }

        }
    );

    return {

        open() {

            input.value =
                getPlayerUsername();

            editor.classList.add(
                'open'
            );

            requestAnimationFrame(
                () => {

                    input.focus();

                    input.select();

                }
            );

        },

        close

    };

}

export function mountNavbarPlayerProfile(
    container
) {

    if (!container) {
        return null;
    }

    if (
        container.dataset
            .pmProfileMounted ===
        'true'
    ) {

        return null;

    }

    container.dataset
        .pmProfileMounted =
        'true';

    installProfileStyles();

    container.innerHTML = `

        <div
            class="pm-profile-shell"
        >

            <div
                class="pm-profile-head-wrap"
            >

                <canvas
                    class="pm-profile-head"
                    aria-label="Avatar do jogador"
                ></canvas>

                <span
                    class="pm-profile-online"
                ></span>

            </div>

            <span
                class="pm-profile-name"
                data-player-username
            ></span>

            <button
                class="pm-profile-edit"
                type="button"
                aria-label="Editar username"
                title="Editar username"
            >

                <svg
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                >
                    <path
                        d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zm17.71-10.04a1.003 1.003 0 0 0 0-1.42l-2.5-2.5a1.003 1.003 0 0 0-1.42 0l-1.96 1.96 3.75 3.75 2.13-1.79z"
                    ></path>
                </svg>

            </button>

        </div>

    `;

    const canvas =
        container.querySelector(
            '.pm-profile-head'
        );

    const editButton =
        container.querySelector(
            '.pm-profile-edit'
        );

    const editor =
        createEditor();

    updatePlayerUsernameElements(
        container
    );

    drawCurrentPlayerHead(
        canvas
    );

    editButton.addEventListener(
        'click',
        event => {

            event.preventDefault();

            event.stopPropagation();

            editor.open();

        }
    );

    const unsubscribeSkin =
        onPlayerSkinChanged(
            () => {

                drawCurrentPlayerHead(
                    canvas
                );

            }
        );

    const unsubscribeUsername =
        onPlayerUsernameChanged(
            () => {

                updatePlayerUsernameElements(
                    container
                );

            }
        );

    return {

        refresh() {

            updatePlayerUsernameElements(
                container
            );

            drawCurrentPlayerHead(
                canvas
            );

        },

        dispose() {

            unsubscribeSkin?.();

            unsubscribeUsername?.();

        }

    };

}

if (
    typeof document !==
    'undefined'
) {

    if (
        document.readyState ===
        'loading'
    ) {

        document.addEventListener(
            'DOMContentLoaded',
            () => {

                updatePlayerUsernameElements();

            },
            {
                once: true
            }
        );

    }
    else {

        updatePlayerUsernameElements();

    }

}

window.ProjectMinecraftProfile = {

    getUsername:
        getPlayerUsername,

    setUsername:
        setPlayerUsername,

    refresh:
        updatePlayerUsernameElements

};
