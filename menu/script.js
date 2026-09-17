import {
    playSound,
    playMusic,
    stopMusic
} from '../game/audio/sound.js';

import {
    mountNavbarPlayerProfile,
    updatePlayerUsernameElements
} from '../ui/player_profile.js';

function navigateWithLoader(
    url,
    title = 'CARREGANDO'
) {

    if (!url) {
        return;
    }

    stopMusic();

    if (
        window.ProjectMinecraftLoader
            ?.navigate
    ) {

        window.ProjectMinecraftLoader.navigate(
            url,
            {
                title,
                subtitle:
                    'PROJECT MINECRAFT',

                delay:
                    750
            }
        );

        return;
    }

    window.location.href =
        url;

}

(() => {

    if (
        window.__PROJECT_MINECRAFT_MENU__
    ) {
        return;
    }


    window.__PROJECT_MINECRAFT_MENU__ =
        true;


    function initialize() {

        const body =
            document.body;


        const playPage =
            document.getElementById(
                'play-page'
            );


        const avatarPage =
            document.getElementById(
                'avatar-page'
            );


        const playButton =
            document.getElementById(
                'play-survival'
            );


        const customizeButton =
            document.getElementById(
                'customize-button'
            );


        const navigationButtons =
            document.querySelectorAll(
                '.nav-button'
            );


        const lockedCards =
            document.querySelectorAll(
                '.locked-card'
            );


        const footerButtons =
            document.querySelectorAll(
                '.footer-button'
            );


        const lockerOverlay =
            document.getElementById(
                'locker-overlay'
            );


        const closeLockerButton =
            document.getElementById(
                'close-locker'
            );


        const toast =
            document.getElementById(
                'toast'
            );


        const toastTitle =
            document.getElementById(
                'toast-title'
            );


        const toastText =
            document.getElementById(
                'toast-text'
            );


        let currentPage =
            'play';


        let catalogLoaded =
            false;


        let catalogLoading =
            false;


        let toastTimer =
            null;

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


            if (toastText) {

                toastText.textContent =
                    message;

            }


            toast.classList.add(
                'show'
            );


            clearTimeout(
                toastTimer
            );


            toastTimer =
                setTimeout(
                    () => {

                        toast.classList.remove(
                            'show'
                        );

                    },
                    2200
                );

        }

        function openLocker() {

            lockerOverlay
                ?.classList
                .add(
                    'open'
                );

        }


        function closeLocker() {

            lockerOverlay
                ?.classList
                .remove(
                    'open'
                );

        }

        async function loadAvatarCatalog() {

            if (
                catalogLoaded ||
                catalogLoading
            ) {
                return;
            }


            catalogLoading =
                true;


            try {

                await import(
                    './avatar_catalog.js'
                );


                catalogLoaded =
                    true;

            }
            catch (error) {

                console.error(
                    '[Menu] Falha ao carregar catálogo:',
                    error
                );


                showToast(
                    'AVATAR',
                    'Não foi possível carregar as skins.'
                );

            }
            finally {

                catalogLoading =
                    false;

            }

        }

        function updateNavigation(
            page
        ) {

            navigationButtons.forEach(
                button => {

                    button.classList.toggle(
                        'active',
                        button.dataset.page ===
                            page
                    );

                }
            );

        }


        async function showPage(
            page
        ) {

            if (
                page !== 'play' &&
                page !== 'avatar'
            ) {
                return;
            }


            currentPage =
                page;


            playPage
                ?.classList
                .toggle(
                    'active',
                    page === 'play'
                );


            avatarPage
                ?.classList
                .toggle(
                    'active',
                    page === 'avatar'
                );


            body.classList.toggle(
                'avatar-browsing',
                page === 'avatar'
            );


            updateNavigation(
                page
            );


            closeLocker();


            window.scrollTo(
                0,
                0
            );


            if (
                page === 'avatar'
            ) {

                await loadAvatarCatalog();

            }

        }

        playButton
            ?.addEventListener(
                'click',
                event => {

                    event.preventDefault();
                    event.stopPropagation();


                    navigateWithLoader(
                        '../sandbox/index.html',
                        'PREPARANDO MUNDO'
                    );

                }
            );

        customizeButton
            ?.addEventListener(
                'click',
                event => {

                    event.preventDefault();
                    event.stopPropagation();


                    openLocker();

                }
            );


        closeLockerButton
            ?.addEventListener(
                'click',
                event => {

                    event.preventDefault();


                    closeLocker();

                }
            );


        lockerOverlay
            ?.addEventListener(
                'click',
                event => {

                    if (
                        event.target ===
                        lockerOverlay
                    ) {

                        closeLocker();

                    }

                }
            );

        navigationButtons.forEach(
            button => {

                button.addEventListener(
                    'click',
                    event => {

                        event.preventDefault();


                        const page =
                            button.dataset.page;


                        if (
                            page === 'play'
                        ) {

                            showPage(
                                'play'
                            );

                            return;

                        }


                        if (
                            page === 'avatar'
                        ) {

                            showPage(
                                'avatar'
                            );

                            return;

                        }


                        if (
                            page === 'settings'
                        ) {

                            showToast(
                                'SETTINGS',
                                'As configurações completas serão adicionadas ao hub.'
                            );

                        }

                    }
                );

            }
        );

        lockedCards.forEach(
            card => {

                card.addEventListener(
                    'click',
                    event => {

                        if (
                            card.dataset.route
                        ) {
                            return;
                        }


                        event.preventDefault();


                        const mode =
                            card.dataset.mode ||
                            'Este modo';


                        showToast(
                            'EM BREVE',
                            `${mode} ainda está em desenvolvimento.`
                        );

                    }
                );

            }
        );

        footerButtons.forEach(
            button => {

                button.addEventListener(
                    'click',
                    event => {

                        event.preventDefault();


                        const action =
                            button.dataset
                                .footerAction;


                        if (
                            action ===
                            'settings'
                        ) {

                            showToast(
                                'SETTINGS',
                                'As configurações completas serão adicionadas ao hub.'
                            );


                            return;

                        }


                        if (
                            action ===
                            'credits'
                        ) {

                            showToast(
                                'PROJECT MINECRAFT',
                                'Desenvolvido para apresentação na ETEC.'
                            );

                        }

                    }
                );

            }
        );

        window.addEventListener(
            'project-minecraft-avatar-selected',
            event => {

                const skinName =
                    event.detail?.name ||
                    'Skin';


                showPage(
                    'play'
                );


                showToast(
                    'AVATAR EQUIPADO',
                    `${skinName} agora é seu personagem.`
                );

            }
        );

        document.addEventListener(
            'keydown',
            event => {

                if (
                    event.key !==
                    'Escape'
                ) {
                    return;
                }


                if (
                    lockerOverlay
                        ?.classList
                        .contains(
                            'open'
                        )
                ) {

                    closeLocker();


                    return;

                }


                if (
                    currentPage ===
                    'avatar'
                ) {

                    showPage(
                        'play'
                    );

                }

            }
        );


        showPage(
            'play'
        );


        console.info(
            '[Menu] Lobby carregado.'
        );

    }

    if (
        document.readyState ===
        'loading'
    ) {

        document.addEventListener(
            'DOMContentLoaded',
            initialize,
            {
                once: true
            }
        );

    }
    else {

        initialize();

    }

})();

function initializeHubExtras() {

    const start =
        () => {

            const profile =
                document.querySelector(
                    '.profile-button'
                );


            if (profile) {

                mountNavbarPlayerProfile(
                    profile
                );

            }


            updatePlayerUsernameElements();


            setupHubAudio();

        };


    if (
        document.readyState ===
        'loading'
    ) {

        document.addEventListener(
            'DOMContentLoaded',
            start,
            {
                once: true
            }
        );

    }
    else {

        start();

    }

}

function setupHubAudio() {

    let musicStarted =
        false;


    let lastHoverTime =
        0;


    const startMusic =
        () => {

            if (
                musicStarted
            ) {
                return;
            }


            musicStarted =
                true;


            playMusic(
                'menu',
                {
                    volume:
                        0.72,

                    loop:
                        false
                }
            );

        };


    const playHover =
        () => {

            const now =
                performance.now();


            if (
                now -
                    lastHoverTime <
                80
            ) {
                return;
            }


            lastHoverTime =
                now;


            playSound(
                'ui',
                'click',
                {
                    volume:
                        0.12,

                    pitch:
                        1.25
                }
            );

        };


    const playClick =
        () => {

            playSound(
                'ui',
                'clickStereo',
                {
                    volume:
                        0.24,

                    pitch:
                        1
                }
            );

        };


    window.addEventListener(
        'pointerdown',
        startMusic,
        {
            once: true,
            passive: true
        }
    );


    window.addEventListener(
        'keydown',
        startMusic,
        {
            once: true
        }
    );


    document
        .querySelectorAll(
            'button, .game-card, .nav-button, .footer-button, .creator'
        )
        .forEach(
            element => {

                if (
                    element.dataset.pmAudioBound ===
                    'true'
                ) {
                    return;
                }


                element.dataset.pmAudioBound =
                    'true';


                element.addEventListener(
                    'pointerenter',
                    playHover
                );


                element.addEventListener(
                    'click',
                    playClick
                );

            }
        );


    window.addEventListener(
        'pagehide',
        stopMusic,
        {
            once: true
        }
    );

}

initializeHubExtras();

function initializeClickableCards() {

    const clickableCards =
        document.querySelectorAll(
            '.play-page .game-card[data-route]'
        );


    clickableCards.forEach(
        card => {

            card.style.cursor =
                'pointer';


            card.addEventListener(
                'click',
                event => {

                    if (
                        event.target.closest(
                            'button'
                        )
                    ) {
                        return;
                    }


                    event.preventDefault();
                    event.stopPropagation();


                    const route =
                        card.dataset.route;


                    if (!route) {
                        return;
                    }

                    const loadingTitle =
                        card.dataset
                            .loadingTitle ||
                        'CARREGANDO';


                    navigateWithLoader(
                        route,
                        loadingTitle
                    );

                }
            );

        }
    );

}

if (
    document.readyState ===
    'loading'
) {

    document.addEventListener(
        'DOMContentLoaded',
        initializeClickableCards,
        {
            once: true
        }
    );

}
else {

    initializeClickableCards();

}