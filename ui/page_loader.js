(() => {
    if (window.ProjectMinecraftLoader) return;

    const isGamePage = /\/game\/game(?:\.html)?\/?$/i.test(window.location.pathname);
    const manualLoading = Boolean(window.PROJECT_MINECRAFT_MANUAL_LOADING) || isGamePage;
    const minimumVisibleMs = isGamePage ? 2600 : 720;
    const tips = [
        'Grandes mundos começam com um único bloco.',
        'Explore além do horizonte: cada bioma guarda uma nova história.',
        'Construa alto, cave fundo e deixe sua marca no mundo.',
        'A próxima vila pode estar depois da montanha que você ainda não escalou.'
    ];

    let overlay = null;
    let titleElement = null;
    let subtitleElement = null;
    let progressElement = null;
    let percentElement = null;
    let tipElement = null;
    let navigating = false;
    let progress = 0;
    let progressTimer = null;
    let visibleSince = performance.now();
    let hideTimer = null;

    function installStyles() {
        if (document.getElementById('project-minecraft-loader-style')) return;
        const link = document.createElement('link');
        link.id = 'project-minecraft-loader-style';
        link.rel = 'stylesheet';
        link.href = '/ui/page_loader.css';
        document.head.appendChild(link);
    }

    function createOverlay() {
        if (overlay) return overlay;
        installStyles();
        overlay = document.createElement('div');
        overlay.id = 'project-minecraft-loader';
        overlay.innerHTML = `
            <video class="pm-loader-video" autoplay muted loop playsinline preload="metadata">
                <!-- WALLPAPER: TELA DE CARREGAMENTO -->
                <source src="/assets/video/forest.mp4" type="video/mp4">
            </video>
            <div class="pm-loader-background-overlay"></div>
            <div class="pm-loader-frame" aria-hidden="true"></div>
            <div class="pm-loader-topbrand">
                <img src="/assets/img/minecraft-logo.png" alt="Minecraft">
            </div>
            <div class="pm-loader-inner">
                <div class="pm-loader-crest" aria-hidden="true"><span>◇</span></div>
                <div class="pm-loader-copy">
                    <span class="pm-loader-subtitle"></span>
                    <div class="pm-loader-title"><span class="pm-loader-title-text">CARREGANDO MUNDO</span></div>
                </div>
                <div class="pm-loader-progress-wrap">
                    <div class="pm-loader-progress-ornament left">◇</div>
                    <div class="pm-loader-progress"><i></i></div>
                    <div class="pm-loader-progress-ornament right">◇</div>
                </div>
                <div class="pm-loader-progress-meta">
                    <span class="pm-loader-tip"></span>
                    <strong class="pm-loader-percent">0%</strong>
                </div>
            </div>
        `;
        document.documentElement.appendChild(overlay);
        titleElement = overlay.querySelector('.pm-loader-title-text');
        subtitleElement = overlay.querySelector('.pm-loader-subtitle');
        progressElement = overlay.querySelector('.pm-loader-progress i');
        percentElement = overlay.querySelector('.pm-loader-percent');
        tipElement = overlay.querySelector('.pm-loader-tip');
        const video = overlay.querySelector('.pm-loader-video');
        if (video) {
            video.muted = true;
            video.play().catch(() => {});
        }
        return overlay;
    }

    function setProgress(value) {
        progress = Math.max(0, Math.min(100, Number(value) || 0));
        if (progressElement) progressElement.style.width = `${progress}%`;
        if (percentElement) percentElement.textContent = `${Math.round(progress)}%`;
    }

    function startProgress() {
        clearInterval(progressTimer);
        setProgress(7);
        progressTimer = window.setInterval(() => {
            const ceiling = navigating ? 88 : 92;
            if (progress >= ceiling) return;
            const distance = ceiling - progress;
            setProgress(progress + Math.max(.7, distance * .045));
        }, 110);
    }

    function setText(title = 'CARREGANDO MUNDO', subtitle = '') {
        createOverlay();
        if (titleElement) titleElement.textContent = String(title).toUpperCase();
        if (subtitleElement) subtitleElement.textContent = String(subtitle).toUpperCase();
    }

    function show(title = 'CARREGANDO MUNDO', subtitle = '') {
        createOverlay();
        setText(title, subtitle);
        if (tipElement) tipElement.textContent = tips[Math.floor(Math.random() * tips.length)];
        clearTimeout(hideTimer);
        if (overlay.classList.contains('pm-loader-hidden')) visibleSince = performance.now();
        overlay.classList.remove('pm-loader-hidden');
        startProgress();
    }

    function hide(options = {}) {
        if (!overlay) return;
        clearInterval(progressTimer);
        setProgress(100);

        const requestedMinimum = Number(options?.minVisibleMs);
        const dwell = Number.isFinite(requestedMinimum)
            ? Math.max(0, requestedMinimum)
            : minimumVisibleMs;
        const elapsed = performance.now() - visibleSince;
        const remaining = Math.max(0, dwell - elapsed);

        clearTimeout(hideTimer);
        hideTimer = window.setTimeout(
            () => overlay.classList.add('pm-loader-hidden'),
            remaining + 260
        );
    }

    function navigate(url, options = {}) {
        if (!url || navigating) return;
        navigating = true;
        show(options.title || 'CARREGANDO MUNDO', options.subtitle || '');
        const delay = Number.isFinite(options.delay) ? Math.max(400, options.delay) : 680;
        requestAnimationFrame(() => requestAnimationFrame(() => window.setTimeout(() => window.location.assign(url), delay)));
    }

    window.ProjectMinecraftLoader = { show, hide, navigate, setText, setProgress };
    createOverlay();
    show('CARREGANDO', '');

    if (!manualLoading) {
        window.addEventListener('load', () => {
            if (!navigating) requestAnimationFrame(() => hide());
        }, { once: true });
    }
})();
