import {
    savePlayerSkin,
    getSavedPlayerSkinName
} from '../game/player/player_skin.js';

const skinModules =
    import.meta.glob(
        '../assets/skins/avatar/*.png',
        {
            eager: true,
            query: '?url',
            import: 'default'
        }
    );

const grid =
    document.getElementById(
        'skin-grid'
    );

const emptyMessage =
    document.getElementById(
        'skin-empty'
    );

let selecting =
    false;

function getFileName(
    path
) {

    return (
        path
            .split('/')
            .pop() ||
        'skin.png'
    );

}

function getSkinName(
    fileName
) {

    if (/^Kaka\.png$/i.test(fileName)) {
        return 'Kaká';
    }

    return fileName
        .replace(
            /\.png$/i,
            ''
        )
        .replace(
            /[_-]+/g,
            ' '
        )
        .replace(
            /\s+/g,
            ' '
        )
        .trim()
        .replace(
            /\b\w/g,
            character =>
                character.toUpperCase()
        );

}

function getSkins() {

    return Object.entries(
        skinModules
    )
        .map(
            ([path, url]) => {

                const fileName =
                    getFileName(
                        path
                    );

                return {

                    path,

                    url,

                    fileName,

                    name:
                        getSkinName(
                            fileName
                        )

                };

            }
        )
        .sort(
            (a, b) =>
                a.fileName.localeCompare(
                    b.fileName,
                    undefined,
                    {
                        numeric: true,
                        sensitivity: 'base'
                    }
                )
        );

}

function drawSkin(
    canvas,
    url
) {

    const context =
        canvas.getContext(
            '2d'
        );

    if (!context) {
        return;
    }

    const image =
        new Image();

    image.onload =
        () => {

            context.clearRect(
                0,
                0,
                canvas.width,
                canvas.height
            );

            context.imageSmoothingEnabled =
                false;

            context.drawImage(
                image,
                8, 8,
                8, 8,
                20, 4,
                40, 40
            );

            context.drawImage(
                image,
                40, 8,
                8, 8,
                20, 4,
                40, 40
            );

            context.drawImage(
                image,
                20, 20,
                8, 12,
                20, 44,
                40, 60
            );

            context.drawImage(
                image,
                20, 36,
                8, 12,
                20, 44,
                40, 60
            );

            context.drawImage(
                image,
                44, 20,
                4, 12,
                0, 44,
                20, 60
            );

            context.drawImage(
                image,
                44, 36,
                4, 12,
                0, 44,
                20, 60
            );

            context.drawImage(
                image,
                36, 52,
                4, 12,
                60, 44,
                20, 60
            );

            context.drawImage(
                image,
                52, 52,
                4, 12,
                60, 44,
                20, 60
            );

            context.drawImage(
                image,
                4, 20,
                4, 12,
                20, 104,
                20, 56
            );

            context.drawImage(
                image,
                4, 36,
                4, 12,
                20, 104,
                20, 56
            );

            context.drawImage(
                image,
                20, 52,
                4, 12,
                40, 104,
                20, 56
            );

            context.drawImage(
                image,
                4, 52,
                4, 12,
                40, 104,
                20, 56
            );

        };

    image.onerror =
        () => {

            console.warn(
                '[AvatarCatalog] Skin não carregou:',
                url
            );

        };

    image.src =
        url;

}

async function createFileFromSkin(
    skin
) {

    const response =
        await fetch(
            skin.url
        );

    if (
        !response.ok
    ) {

        throw new Error(
            `Não foi possível carregar ${skin.name}.`
        );

    }

    const blob =
        await response.blob();

    return new File(
        [blob],
        skin.fileName,
        {
            type:
                'image/png'
        }
    );

}

async function selectSkin(
    skin,
    card
) {

    if (selecting) {
        return;
    }

    selecting =
        true;

    card.classList.add(
        'loading'
    );

    try {

        const file =
            await createFileFromSkin(
                skin
            );

        await savePlayerSkin(
            file
        );

        document
            .querySelectorAll(
                '.skin-card.selected'
            )
            .forEach(
                element => {

                    element.classList.remove(
                        'selected'
                    );

                }
            );

        card.classList.add(
            'selected'
        );

        window.dispatchEvent(
            new CustomEvent(
                'project-minecraft-avatar-selected',
                {
                    detail: {

                        name:
                            skin.name,

                        fileName:
                            skin.fileName,

                        url:
                            skin.url

                    }
                }
            )
        );

    }
    catch (error) {

        console.error(
            '[AvatarCatalog]',
            error
        );

        alert(
            error?.message ||
            'Não foi possível equipar esta skin.'
        );

    }
    finally {

        selecting =
            false;

        card.classList.remove(
            'loading'
        );

    }

}

function createCard(
    skin,
    selectedFile
) {

    const card =
        document.createElement(
            'button'
        );

    card.type =
        'button';

    card.className =
        'skin-card';

    if (
        skin.fileName ===
        selectedFile
    ) {

        card.classList.add(
            'selected'
        );

    }

    const preview =
        document.createElement(
            'div'
        );

    preview.className =
        'skin-card-preview';

    const glow =
        document.createElement(
            'div'
        );

    glow.className =
        'skin-card-glow';

    const canvas =
        document.createElement(
            'canvas'
        );

    canvas.className =
        'skin-preview-canvas';

    canvas.width =
        80;

    canvas.height =
        160;

    const footer =
        document.createElement(
            'div'
        );

    footer.className =
        'skin-card-footer';

    const name =
        document.createElement(
            'span'
        );

    name.textContent =
        skin.name;

    footer.appendChild(
        name
    );

    preview.append(
        glow,
        canvas
    );

    card.append(
        preview,
        footer
    );

    drawSkin(
        canvas,
        skin.url
    );

    card.addEventListener(
        'click',
        () => {

            selectSkin(
                skin,
                card
            );

        }
    );

    return card;

}

function render() {

    if (!grid) {

        console.error(
            '[AvatarCatalog] skin-grid não encontrado.'
        );

        return;

    }

    const skins =
        getSkins();

    grid.innerHTML =
        '';

    if (
        skins.length === 0
    ) {

        if (emptyMessage) {

            emptyMessage.hidden =
                false;

        }

        return;

    }

    if (emptyMessage) {

        emptyMessage.hidden =
            true;

    }

    const selectedFile =
        getSavedPlayerSkinName();

    const fragment =
        document.createDocumentFragment();

    skins.forEach(
        skin => {

            fragment.appendChild(
                createCard(
                    skin,
                    selectedFile
                )
            );

        }
    );

    grid.appendChild(
        fragment
    );

    console.info(
        `[AvatarCatalog] ${skins.length} skins carregadas.`
    );

}

render();
