import {
    createWorldSave
} from '../game/world/world_saves.js';

const createWorldParams =
    new URLSearchParams(
        window.location.search
    );

const createWorldScope =
    createWorldParams.get('scope') === 'multi'
        ? 'multi'
        : 'single';

const MULTIPLAYER_SESSION_KEY =
    'projectMinecraft.multiplayerSession';

const WORLD_SEED_STORAGE_KEY =
    'projectMinecraft.worldSeed';

const WORLD_NAME_STORAGE_KEY =
    'projectMinecraft.worldName';

const GAME_MODE_STORAGE_KEY =
    'projectMinecraft.gameMode';

const WORLD_CONFIG_STORAGE_KEY =
    'projectMinecraft.worldConfig';

const worldNameInput =
    document.getElementById(
        'world-name'
    );

const seedInput =
    document.getElementById(
        'world-seed'
    );

const gamemodeButtons =
    document.querySelectorAll(
        '.gamemode-card'
    );

const superflatToggle =
    document.getElementById(
        'superflat-toggle'
    );

const randomSeedButton =
    document.getElementById(
        'random-seed-button'
    );

const createWorldButton =
    document.getElementById(
        'create-world-button'
    );

const backButton =
    document.getElementById(
        'back-button'
    );

const summaryName =
    document.getElementById(
        'summary-name'
    );

const summaryMode =
    document.getElementById(
        'summary-mode'
    );

const summaryWorldType =
    document.getElementById(
        'summary-world-type'
    );

const summaryWorldImage =
    document.getElementById(
        'summary-world-image'
    );

const summarySeed =
    document.getElementById(
        'summary-seed'
    );

const summaryGenerationText =
    document.getElementById(
        'summary-generation-text'
    );

const cheatsToggle =
    document.getElementById(
        'cheats-toggle'
    );

const cheatsToggleLabel =
    document.getElementById(
        'cheats-toggle-label'
    );

const summaryCheats =
    document.getElementById(
        'summary-cheats'
    );

const toast =
    document.getElementById(
        'create-toast'
    );

const toastTitle =
    document.getElementById(
        'create-toast-title'
    );

const toastMessage =
    document.getElementById(
        'create-toast-message'
    );

let selectedGameMode =
    'survival';

let selectedWorldType =
    'normal';

let cheatsEnabled =
    false;

let toastTimer =
    null;

function navigateWithLoader(
    url,
    title = 'CARREGANDO'
) {

    if (
        window.ProjectMinecraftLoader &&
        typeof window.ProjectMinecraftLoader.navigate ===
            'function'
    ) {

        window.ProjectMinecraftLoader.navigate(
            url,
            {
                title,
                subtitle:
                    'PROJECT MINECRAFT',

                delay:
                    650
            }
        );

        return;

    }

    console.warn(
        '[CreateWorld] PageLoader não encontrado.'
    );

    window.location.href =
        url;

}

function showToast(
    title,
    message
) {

    if (!toast) {
        return;
    }

    if (toastTitle) {

        toastTitle.textContent =
            title;

    }

    if (toastMessage) {

        toastMessage.textContent =
            message;

    }

    toast.classList.add(
        'visible'
    );

    clearTimeout(
        toastTimer
    );

    toastTimer =
        window.setTimeout(
            () => {

                toast.classList.remove(
                    'visible'
                );

            },
            2200
        );

}

function createRandomSeed() {

    const timePart =
        Date.now()
            .toString(36)
            .toUpperCase();

    let randomPart;

    if (
        typeof crypto !==
            'undefined' &&
        typeof crypto.getRandomValues ===
            'function'
    ) {

        const values =
            new Uint32Array(
                2
            );

        crypto.getRandomValues(
            values
        );

        randomPart =
            Array.from(
                values
            )
                .map(
                    value =>
                        value
                            .toString(36)
                            .toUpperCase()
                )
                .join('');

    }
    else {

        randomPart =
            Math.floor(
                Math.random() *
                Number.MAX_SAFE_INTEGER
            )
                .toString(36)
                .toUpperCase();

    }

    return (
        `${timePart}-${randomPart}`
    );

}

function getWorldName() {

    const value =
        worldNameInput
            ?.value
            ?.trim();

    return (
        value ||
        'Novo Mundo'
    );

}

function getSeedPreview() {

    const value =
        seedInput
            ?.value
            ?.trim();

    return (
        value ||
        'ALEATÓRIA'
    );

}

function getFinalSeed() {

    const typedSeed =
        seedInput
            ?.value
            ?.trim();

    if (typedSeed) {

        return typedSeed;

    }

    return createRandomSeed();

}

function updateSummary() {

    if (summaryName) {

        summaryName.textContent =
            getWorldName();

    }

    if (summaryMode) {

        summaryMode.textContent =
            selectedGameMode
                .toUpperCase();

    }

    if (summaryWorldType) {

        summaryWorldType.textContent =
            selectedWorldType === 'superflat'
                ? 'SUPERPLANO'
                : 'NORMAL';

    }

    if (summaryWorldImage) {

        summaryWorldImage.src =
            selectedWorldType === 'superflat'
                ? '../assets/img/sandbox/superflat.jpg'
                : '../assets/img/sandbox/world-preview.jpg';

    }

    if (summaryGenerationText) {

        summaryGenerationText.textContent =
            selectedWorldType === 'superflat'
                ? 'O mundo será gerado em formato superplano com grama, 20 camadas de terra e bedrock.'
                : 'O mundo será gerado proceduralmente usando essas configurações.';

    }

    if (summarySeed) {

        summarySeed.textContent =
            getSeedPreview();

    }

    if (summaryCheats) {
        summaryCheats.textContent =
            cheatsEnabled
                ? 'ATIVADOS'
                : 'DESATIVADOS';
    }

}

function selectGameMode(
    mode
) {

    selectedGameMode =
        mode === 'creative'
            ? 'creative'
            : 'survival';

    gamemodeButtons.forEach(
        button => {

            button.classList.toggle(
                'selected',
                button.dataset.gamemode ===
                    selectedGameMode
            );

        }
    );

    updateSummary();

}


function setSuperflatEnabled(
    enabled
) {

    selectedWorldType =
        enabled
            ? 'superflat'
            : 'normal';

    if (
        superflatToggle &&
        superflatToggle.checked !== enabled
    ) {
        superflatToggle.checked = enabled;
    }

    updateSummary();

}

function saveWorldConfiguration() {

    const worldName =
        getWorldName();

    const seed =
        getFinalSeed();

    const gameMode =
        selectedGameMode;

    const configuration = {

        worldName,

        seed,

        gameMode,

        worldType:
            selectedWorldType,

        cheatsEnabled,

        createdAt:
            Date.now()

    };

    try {

        localStorage.setItem(
            WORLD_SEED_STORAGE_KEY,
            seed
        );

        localStorage.setItem(
            WORLD_NAME_STORAGE_KEY,
            worldName
        );

        localStorage.setItem(
            GAME_MODE_STORAGE_KEY,
            gameMode
        );

        localStorage.setItem(
            WORLD_CONFIG_STORAGE_KEY,
            JSON.stringify(
                configuration
            )
        );

        const world =
            createWorldSave(
                configuration
            );

        return {
            ...configuration,
            worldId:
                world.id
        };

    }
    catch (error) {

        console.error(
            '[CreateWorld] Falha ao salvar:',
            error
        );

        return null;

    }

}

function createWorld() {

    const configuration =
        saveWorldConfiguration();

    if (!configuration) {

        showToast(
            'ERRO',
            'Não foi possível salvar as configurações do mundo.'
        );

        return;

    }

    const params =
        new URLSearchParams();

    params.set(
        'seed',
        configuration.seed
    );

    params.set(
        'mode',
        configuration.gameMode
    );

    params.set(
        'cheats',
        configuration.cheatsEnabled ? '1' : '0'
    );

    params.set(
        'worldType',
        configuration.worldType
    );

    params.set(
        'world',
        configuration.worldId
    );

    if (
        createWorldScope ===
        'multi'
    ) {

        sessionStorage.setItem(
            MULTIPLAYER_SESSION_KEY,
            JSON.stringify({
                mode:
                    'host',
                worldId:
                    configuration.worldId,
                createdAt:
                    Date.now(),
                protocol:
                    'pm-mp-3'
            })
        );

        params.set(
            'multiplayer',
            'host'
        );

    }
    else {

        sessionStorage.removeItem(
            MULTIPLAYER_SESSION_KEY
        );

    }

    console.info(
        '[CreateWorld] Criando mundo:',
        configuration
    );

    navigateWithLoader(
        `../game/game.html?${params.toString()}`,
        'GERANDO MUNDO'
    );

}

worldNameInput
    ?.addEventListener(
        'input',
        updateSummary
    );

seedInput
    ?.addEventListener(
        'input',
        updateSummary
    );

gamemodeButtons.forEach(
    button => {

        button.addEventListener(
            'click',
            () => {

                selectGameMode(
                    button.dataset.gamemode
                );

            }
        );

    }
);

superflatToggle
    ?.addEventListener(
        'change',
        () => {

            setSuperflatEnabled(
                superflatToggle.checked
            );

        }
    );

cheatsToggle
    ?.addEventListener(
        'click',
        () => {
            cheatsEnabled =
                !cheatsEnabled;

            cheatsToggle.classList.toggle(
                'enabled',
                cheatsEnabled
            );

            cheatsToggle.setAttribute(
                'aria-checked',
                String(cheatsEnabled)
            );

            if (cheatsToggleLabel) {
                cheatsToggleLabel.textContent =
                    cheatsEnabled
                        ? 'ATIVADO'
                        : 'DESATIVADO';
            }

            updateSummary();
        }
    );

randomSeedButton
    ?.addEventListener(
        'click',
        () => {

            if (!seedInput) {
                return;
            }

            seedInput.value =
                createRandomSeed();

            updateSummary();

        }
    );

createWorldButton
    ?.addEventListener(
        'click',
        event => {

            event.preventDefault();

            createWorld();

        }
    );

backButton
    ?.addEventListener(
        'click',
        event => {

            event.preventDefault();

            navigateWithLoader(
                '../sandbox/index.html',
                'VOLTANDO AO SANDBOX'
            );

        }
    );

document.addEventListener(
    'keydown',
    event => {

        if (
            event.key ===
            'Escape'
        ) {

            navigateWithLoader(
                '../sandbox/index.html',
                'VOLTANDO AO SANDBOX'
            );

            return;

        }

        if (
            event.key === 'Enter' &&
            document.activeElement !==
                seedInput &&
            document.activeElement !==
                worldNameInput &&
            document.activeElement !==
                superflatToggle &&
            document.activeElement !==
                cheatsToggle
        ) {

            createWorld();

        }

    }
);

selectGameMode(
    'survival'
);

setSuperflatEnabled(
    false
);

updateSummary();

console.info(
    '[CreateWorld] Tela carregada.',
    {
        pageLoader:
            Boolean(
                window.ProjectMinecraftLoader
            )
    }
);
