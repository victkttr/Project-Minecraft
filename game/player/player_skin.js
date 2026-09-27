const SKIN_STORAGE_KEY =
    'project-minecraft-player-skin-v1';

const SKIN_NAME_KEY =
    'project-minecraft-player-skin-name-v1';

export const DEFAULT_PLAYER_SKIN =
    '/assets/player/steve.png';

export const PLAYER_SKIN_CHANGED_EVENT =
    'project-minecraft-player-skin-changed';

const REQUIRED_WIDTH = 64;
const REQUIRED_HEIGHT = 64;

const MAX_FILE_SIZE =
    1024 * 1024;

export function getSavedPlayerSkin() {

    try {

        return (
            localStorage.getItem(
                SKIN_STORAGE_KEY
            ) ||
            DEFAULT_PLAYER_SKIN
        );

    }
    catch (error) {

        console.warn(
            '[Skin] Não foi possível acessar a skin salva.',
            error
        );

        return DEFAULT_PLAYER_SKIN;

    }

}

export function getSavedPlayerSkinName() {

    try {

        return (
            localStorage.getItem(
                SKIN_NAME_KEY
            ) ||
            null
        );

    }
    catch {

        return null;

    }

}

export function hasSavedPlayerSkin() {

    try {

        return Boolean(
            localStorage.getItem(
                SKIN_STORAGE_KEY
            )
        );

    }
    catch {

        return false;

    }

}

function fileToDataURL(file) {

    return new Promise(
        (resolve, reject) => {

            const reader =
                new FileReader();

            reader.onload =
                () => {

                    resolve(
                        reader.result
                    );

                };

            reader.onerror =
                () => {

                    reject(
                        new Error(
                            'Não foi possível ler o arquivo da skin.'
                        )
                    );

                };

            reader.readAsDataURL(
                file
            );

        }
    );

}

function getImageDimensions(
    dataURL
) {

    return new Promise(
        (resolve, reject) => {

            const image =
                new Image();

            image.onload =
                () => {

                    resolve({
                        width:
                            image.naturalWidth,

                        height:
                            image.naturalHeight
                    });

                };

            image.onerror =
                () => {

                    reject(
                        new Error(
                            'O arquivo selecionado não é uma imagem válida.'
                        )
                    );

                };

            image.src =
                dataURL;

        }
    );

}

export async function validatePlayerSkinFile(
    file
) {

    if (
        !(file instanceof File)
    ) {

        throw new Error(
            'Nenhum arquivo foi selecionado.'
        );

    }

    const filename =
        file.name
            .toLowerCase();

    const looksLikePNG =
        file.type === 'image/png' ||
        filename.endsWith('.png');

    if (
        !looksLikePNG
    ) {

        throw new Error(
            'A skin precisa ser um arquivo PNG.'
        );

    }

    if (
        file.size >
        MAX_FILE_SIZE
    ) {

        throw new Error(
            'A skin é muito grande. Use uma skin Minecraft PNG 64x64.'
        );

    }

    const dataURL =
        await fileToDataURL(
            file
        );

    const dimensions =
        await getImageDimensions(
            dataURL
        );

    if (
        dimensions.width !==
            REQUIRED_WIDTH ||
        dimensions.height !==
            REQUIRED_HEIGHT
    ) {

        throw new Error(
            `Skin inválida: ${dimensions.width}x${dimensions.height}. Use uma skin Minecraft 64x64.`
        );

    }

    return {
        file,
        dataURL,
        width:
            dimensions.width,

        height:
            dimensions.height
    };

}

export async function savePlayerSkin(
    file
) {

    const validated =
        await validatePlayerSkinFile(
            file
        );

    try {

        localStorage.setItem(
            SKIN_STORAGE_KEY,
            validated.dataURL
        );

        localStorage.setItem(
            SKIN_NAME_KEY,
            file.name
        );

    }
    catch (error) {

        console.error(
            '[Skin] Erro ao salvar skin:',
            error
        );

        throw new Error(
            'Não foi possível salvar a skin no navegador.'
        );

    }

    notifySkinChanged(
        validated.dataURL,
        file.name
    );

    console.info(
        `[Skin] Skin salva: ${file.name}`
    );

    return {
        dataURL:
            validated.dataURL,

        fileName:
            file.name
    };

}

export function clearPlayerSkin() {

    try {

        localStorage.removeItem(
            SKIN_STORAGE_KEY
        );

        localStorage.removeItem(
            SKIN_NAME_KEY
        );

    }
    catch (error) {

        console.warn(
            '[Skin] Não foi possível remover a skin.',
            error
        );

    }

    notifySkinChanged(
        DEFAULT_PLAYER_SKIN,
        null
    );

}

function notifySkinChanged(
    skinDataURL,
    fileName
) {

    window.dispatchEvent(
        new CustomEvent(
            PLAYER_SKIN_CHANGED_EVENT,
            {
                detail: {
                    skin:
                        skinDataURL,

                    fileName
                }
            }
        )
    );

}

export function onPlayerSkinChanged(
    callback
) {

    if (
        typeof callback !==
        'function'
    ) {

        return () => {};

    }

    const listener =
        event => {

            callback(
                event.detail?.skin ||
                    null,

                event.detail?.fileName ||
                    null
            );

        };

    window.addEventListener(
        PLAYER_SKIN_CHANGED_EVENT,
        listener
    );

    return () => {

        window.removeEventListener(
            PLAYER_SKIN_CHANGED_EVENT,
            listener
        );

    };

}
