(() => {

    if (window.ProjectMinecraftLoader) {
        return;
    }

    const manualLoading =
        Boolean(window.PROJECT_MINECRAFT_MANUAL_LOADING);

    let overlay =
        null;

    let titleElement =
        null;

    let subtitleElement =
        null;

    let navigating =
        false;

    function installStyles() {

        if (
            document.getElementById(
                'project-minecraft-loader-style'
            )
        ) {
            return;
        }

        const link =
            document.createElement(
                'link'
            );

        link.id =
            'project-minecraft-loader-style';

        link.rel =
            'stylesheet';

        link.href =
            '/ui/page_loader.css';

        document.head.appendChild(
            link
        );

    }

    function createOverlay() {

        if (overlay) {
            return overlay;
        }

        installStyles();

        overlay =
            document.createElement(
                'div'
            );

        overlay.id =
            'project-minecraft-loader';

        overlay.innerHTML = `

            <!-- VIDEO -->

            <video
                class="pm-loader-video"
                autoplay
                muted
                loop
                playsinline
                preload="auto"
            >

            <source
                src="/assets/video/aquarium.mp4"
                type="video/mp4"
            >

            </video>

            <!-- DARK OVERLAY -->

            <div
                class="pm-loader-background-overlay"
            ></div>

            <!-- CENTER -->

            <div
                class="pm-loader-inner"
            >

                <div
                    class="pm-loader-cubes"
                    aria-hidden="true"
                >

                    <span
                        class="pm-loader-cube"
                    ></span>

                    <span
                        class="pm-loader-cube"
                    ></span>

                    <span
                        class="pm-loader-cube"
                    ></span>

                    <span
                        class="pm-loader-cube"
                    ></span>

                </div>

                <div
                    class="pm-loader-copy"
                >

                    <div
                        class="pm-loader-title"
                    >

                        <span
                            class="pm-loader-title-text"
                        >
                            CARREGANDO
                        </span>

                        <span
                            class="pm-loader-dots"
                            aria-hidden="true"
                        >

                            <i
                                class="pm-loader-dot"
                            ></i>

                            <i
                                class="pm-loader-dot"
                            ></i>

                            <i
                                class="pm-loader-dot"
                            ></i>

                        </span>

                    </div>

                    <span
                        class="pm-loader-subtitle"
                    >
                        PROJECT MINECRAFT
                    </span>

                </div>

            </div>

            <span
                class="pm-loader-brand"
            >
                PROJECT MINECRAFT
            </span>

        `;

        document.documentElement.appendChild(
            overlay
        );

        titleElement =
            overlay.querySelector(
                '.pm-loader-title-text'
            );

        subtitleElement =
            overlay.querySelector(
                '.pm-loader-subtitle'
            );

        const video =
            overlay.querySelector(
                '.pm-loader-video'
            );

        if (video) {

            video.muted =
                true;

            video.play()
                .catch(
                    () => {
                    }
                );

        }

        return overlay;

    }

    function setText(
        title = 'CARREGANDO',
        subtitle = 'PROJECT MINECRAFT'
    ) {

        createOverlay();

        if (titleElement) {

            titleElement.textContent =
                String(
                    title
                ).toUpperCase();

        }

        if (subtitleElement) {

            subtitleElement.textContent =
                String(
                    subtitle
                ).toUpperCase();

        }

    }

    function show(
        title = 'CARREGANDO',
        subtitle = 'PROJECT MINECRAFT'
    ) {

        createOverlay();

        setText(
            title,
            subtitle
        );

        overlay.classList.remove(
            'pm-loader-hidden'
        );

    }

    function hide() {

        if (!overlay) {
            return;
        }

        overlay.classList.add(
            'pm-loader-hidden'
        );

    }

    function navigate(
        url,
        options = {}
    ) {

        if (
            !url ||
            navigating
        ) {
            return;
        }

        navigating =
            true;

        const title =
            options.title ||
            'CARREGANDO';

        const subtitle =
            options.subtitle ||
            'PROJECT MINECRAFT';

        const delay =
            Number.isFinite(
                options.delay
            )
                ? Math.max(
                    300,
                    options.delay
                )
                : 650;

        show(
            title,
            subtitle
        );

        requestAnimationFrame(
            () => {

                requestAnimationFrame(
                    () => {

                        window.setTimeout(
                            () => {

                                window.location.assign(
                                    url
                                );

                            },
                            delay
                        );

                    }
                );

            }
        );

    }

    window.ProjectMinecraftLoader = {

        show,

        hide,

        navigate,

        setText

    };

    createOverlay();

    show(
        'CARREGANDO',
        'PROJECT MINECRAFT'
    );

    if (!manualLoading) {
        window.addEventListener(
            'load',
            () => {
                if (!navigating) {
                    requestAnimationFrame(() => hide());
                }
            },
            { once: true }
        );
    }

    console.info(
        manualLoading
            ? '[PageLoader] Loader real aguardando inicialização do jogo.'
            : '[PageLoader] Loader ligado ao carregamento da página.'
    );

})();
