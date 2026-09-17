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

        const style =
            document.createElement(
                'style'
            );

        style.id =
            'project-minecraft-loader-style';

        style.textContent = `

            #project-minecraft-loader {
                position: fixed;

                inset: 0;

                z-index: 2147483647;

                display: flex;
                align-items: center;
                justify-content: center;

                overflow: hidden;

                background: #05080c;

                opacity: 1;
                visibility: visible;

                pointer-events: all;

                transition:
                    opacity 500ms ease,
                    visibility 500ms ease;
            }

            #project-minecraft-loader.pm-loader-hidden {
                opacity: 0;
                visibility: hidden;

                pointer-events: none;
            }

            .pm-loader-video {
                position: absolute;

                inset: 0;

                width: 100%;
                height: 100%;

                object-fit: cover;

                z-index: 0;

                transform:
                    scale(1.035);

                filter:
                    brightness(0.72)
                    saturate(0.82);
            }

            .pm-loader-background-overlay {
                position: absolute;

                inset: 0;

                z-index: 1;

                background:
                    radial-gradient(
                        circle at 50% 45%,
                        rgba(10, 18, 25, 0.20),
                        rgba(3, 6, 9, 0.50) 60%,
                        rgba(2, 4, 7, 0.72) 100%
                    ),
                    linear-gradient(
                        180deg,
                        rgba(0, 0, 0, 0.08),
                        rgba(0, 0, 0, 0.40)
                    );
            }

            .pm-loader-background-overlay::after {
                content: "";

                position: absolute;

                inset: 0;

                background:
                    linear-gradient(
                        90deg,
                        rgba(0, 0, 0, 0.20),
                        transparent 35%,
                        transparent 65%,
                        rgba(0, 0, 0, 0.20)
                    );
            }

            .pm-loader-inner {
                position: relative;

                z-index: 3;

                display: flex;
                flex-direction: column;

                align-items: center;
                justify-content: center;

                gap: 25px;

                transform:
                    translateY(-8px);

                user-select: none;
            }

            .pm-loader-cubes {
                position: relative;

                height: 52px;

                display: flex;
                align-items: center;
                justify-content: center;

                gap: 10px;

                perspective: 500px;
            }

            .pm-loader-cubes::before {
                content: "";

                position: absolute;

                width: 120px;
                height: 25px;

                left: 50%;
                bottom: -10px;

                transform:
                    translateX(-50%);

                border-radius: 50%;

                background:
                    rgba(0, 0, 0, 0.28);

                filter:
                    blur(14px);
            }

            .pm-loader-cube {
                position: relative;

                display: block;

                width: 18px;
                height: 18px;

                background:
                    linear-gradient(
                        135deg,
                        #91d376 0%,
                        #70af59 43%,
                        #4c8141 44%,
                        #31592f 100%
                    );

                border:
                    1px solid
                    rgba(255, 255, 255, 0.20);

                box-shadow:
                    inset -4px -4px 0
                    rgba(0, 0, 0, 0.20),

                    inset 3px 3px 0
                    rgba(255, 255, 255, 0.10),

                    0 7px 18px
                    rgba(0, 0, 0, 0.40);

                transform-style:
                    preserve-3d;

                animation:
                    pmVoxelCube
                    1.15s
                    cubic-bezier(
                        0.55,
                        0,
                        0.45,
                        1
                    )
                    infinite;
            }

            .pm-loader-cube:nth-child(1) {
                animation-delay: 0s;
            }

            .pm-loader-cube:nth-child(2) {
                animation-delay: 0.10s;
            }

            .pm-loader-cube:nth-child(3) {
                animation-delay: 0.20s;
            }

            .pm-loader-cube:nth-child(4) {
                animation-delay: 0.30s;
            }

            @keyframes pmVoxelCube {

                0% {
                    transform:
                        translateY(0)
                        rotateX(0deg)
                        rotateY(0deg);
                }

                25% {
                    transform:
                        translateY(-11px)
                        rotateX(90deg)
                        rotateY(45deg);
                }

                50% {
                    transform:
                        translateY(0)
                        rotateX(180deg)
                        rotateY(90deg);
                }

                75% {
                    transform:
                        translateY(-6px)
                        rotateX(270deg)
                        rotateY(135deg);
                }

                100% {
                    transform:
                        translateY(0)
                        rotateX(360deg)
                        rotateY(180deg);
                }

            }

            .pm-loader-copy {
                min-width: 280px;

                display: flex;
                flex-direction: column;

                align-items: center;
                justify-content: center;

                gap: 8px;

                text-align: center;
            }

            .pm-loader-title {
                display: flex;

                align-items: center;
                justify-content: center;

                color: #ffffff;

                font-family:
                    var(
                        --ui-font,
                        Arial,
                        Helvetica,
                        sans-serif
                    );

                font-size: 11px;

                font-weight: 900;

                line-height: 1.5;

                letter-spacing: 1.8px;

                text-transform: uppercase;

                text-shadow:
                    0 2px 7px
                    rgba(0, 0, 0, 0.65);
            }

            .pm-loader-subtitle {
                color:
                    rgba(255, 255, 255, 0.45);

                font-family:
                    var(
                        --ui-font,
                        Arial,
                        Helvetica,
                        sans-serif
                    );

                font-size: 7px;

                font-weight: 700;

                letter-spacing: 1.9px;

                text-transform: uppercase;

                text-shadow:
                    0 2px 5px
                    rgba(0, 0, 0, 0.7);
            }

            .pm-loader-dots {
                display: inline-flex;

                align-items: center;

                gap: 3px;

                margin-left: 7px;
            }

            .pm-loader-dot {
                display: block;

                width: 3px;
                height: 3px;

                background: #ffffff;

                animation:
                    pmLoaderDot
                    1s
                    ease-in-out
                    infinite;
            }

            .pm-loader-dot:nth-child(2) {
                animation-delay: 0.14s;
            }

            .pm-loader-dot:nth-child(3) {
                animation-delay: 0.28s;
            }

            @keyframes pmLoaderDot {

                0%,
                100% {
                    opacity: 0.20;

                    transform:
                        translateY(0);
                }

                50% {
                    opacity: 1;

                    transform:
                        translateY(-3px);
                }

            }

            .pm-loader-brand {
                position: absolute;

                z-index: 3;

                left: 50%;
                bottom: 28px;

                transform:
                    translateX(-50%);

                color:
                    rgba(255, 255, 255, 0.23);

                font-family:
                    var(
                        --ui-font,
                        Arial,
                        Helvetica,
                        sans-serif
                    );

                font-size: 6px;

                font-weight: 700;

                letter-spacing: 2px;

                white-space: nowrap;

                text-transform: uppercase;
            }

            @media (
                max-width: 600px
            ) {

                .pm-loader-cube {
                    width: 16px;
                    height: 16px;
                }

                .pm-loader-title {
                    font-size: 9px;
                }

                .pm-loader-copy {
                    min-width: 220px;
                }

            }

            @media (
                prefers-reduced-motion: reduce
            ) {

                .pm-loader-cube,
                .pm-loader-dot {
                    animation: none;
                }

            }

        `;

        document.head.appendChild(
            style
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
