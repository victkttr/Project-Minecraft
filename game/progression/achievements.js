const STORAGE_PREFIX = 'projectMinecraft.progression.v1.';

const ACHIEVEMENT_SOUND_PATH = '/sounds/ui/achievement.ogg';
const ACHIEVEMENT_SOUND_FALLBACK = '/sounds/random/click.ogg';


const ACHIEVEMENTS = Object.freeze([
    {
        id: 'new_journey',
        title: 'Uma Nova Jornada',
        description: 'Entre no mundo e comece sua aventura.',
        icon: '/textures/block/grass_block_side.png',
        xp: 3,
        when: ({ eventType }) => eventType === 'world_enter'
    },
    {
        id: 'first_break',
        title: 'Mãos à Obra',
        description: 'Quebre seu primeiro bloco.',
        icon: '/textures/block/dirt.png',
        xp: 3,
        when: ({ stats }) => stats.blocksBroken >= 1
    },
    {
        id: 'getting_wood',
        title: 'Madeira!',
        description: 'Colete madeira de uma árvore.',
        icon: '/textures/block/oak_log.png',
        xp: 5,
        when: ({ eventType, detail }) =>
            eventType === 'block_break' && /(?:^|_)(?:log|wood)$/.test(String(detail.blockType || ''))
    },
    {
        id: 'crafting_table',
        title: 'Hora de Criar',
        description: 'Fabrique uma bancada de trabalho.',
        icon: '/textures/block/crafting_table_front.png',
        xp: 6,
        when: ({ eventType, detail }) =>
            eventType === 'craft' && detail.item === 'crafting_table'
    },
    {
        id: 'first_pickaxe',
        title: 'Preparado para Minerar',
        description: 'Fabrique sua primeira picareta.',
        icon: '/assets/item/wooden_pickaxe.png',
        xp: 6,
        when: ({ eventType, detail }) =>
            eventType === 'craft' && /_pickaxe$/.test(String(detail.item || ''))
    },
    {
        id: 'stone_age',
        title: 'Idade da Pedra',
        description: 'Extraia pedra das profundezas.',
        icon: '/textures/block/stone.png',
        xp: 6,
        when: ({ eventType, detail }) =>
            eventType === 'block_break' && /^(?:stone|cobblestone|deepslate)$/.test(String(detail.blockType || ''))
    },
    {
        id: 'coal_miner',
        title: 'Luz na Escuridão',
        description: 'Encontre uma veia de carvão.',
        icon: '/assets/item/coal.png',
        xp: 8,
        when: ({ eventType, detail }) =>
            eventType === 'block_break' && /^(?:coal_ore|deepslate_coal_ore)$/.test(String(detail.blockType || ''))
    },
    {
        id: 'iron_age',
        title: 'Ferro em Brasa',
        description: 'Funda seu primeiro lingote de ferro.',
        icon: '/assets/item/iron_ingot.png',
        xp: 10,
        when: ({ eventType, detail }) => eventType === 'smelt' && detail.item === 'iron_ingot'
    },
    {
        id: 'golden_glow',
        title: 'Brilho Dourado',
        description: 'Funda um lingote de ouro.',
        icon: '/assets/item/gold_ingot.png',
        xp: 10,
        when: ({ eventType, detail }) => eventType === 'smelt' && detail.item === 'gold_ingot'
    },
    {
        id: 'diamonds',
        title: 'Diamantes!',
        description: 'Encontre o brilho azul das profundezas.',
        icon: '/assets/item/diamond.png',
        xp: 20,
        when: ({ eventType, detail }) =>
            (eventType === 'block_break' && /^(?:diamond_ore|deepslate_diamond_ore)$/.test(String(detail.blockType || ''))) ||
            (eventType === 'pickup' && detail.item === 'diamond')
    },
    {
        id: 'emerald_hunter',
        title: 'Tesouro das Montanhas',
        description: 'Encontre uma esmeralda.',
        icon: '/assets/item/emerald.png',
        xp: 15,
        when: ({ eventType, detail }) =>
            (eventType === 'block_break' && /^(?:emerald_ore|deepslate_emerald_ore)$/.test(String(detail.blockType || ''))) ||
            (eventType === 'pickup' && detail.item === 'emerald')
    },
    {
        id: 'builder',
        title: 'Construtor',
        description: 'Coloque 32 blocos no mundo.',
        icon: '/textures/block/oak_planks.png',
        xp: 10,
        when: ({ stats }) => stats.blocksPlaced >= 32
    },
    {
        id: 'master_builder',
        title: 'Arquiteto',
        description: 'Coloque 128 blocos no mundo.',
        icon: '/textures/block/bricks.png',
        xp: 20,
        when: ({ stats }) => stats.blocksPlaced >= 128
    },
    {
        id: 'harvest',
        title: 'Boa Colheita',
        description: 'Colha uma plantação madura.',
        icon: '/assets/item/wheat.png',
        xp: 8,
        when: ({ eventType, detail }) =>
            eventType === 'block_break' && /^(?:wheat_stage7|carrots_stage3|potatoes_stage3|beetroots_stage3)$/.test(String(detail.blockType || ''))
    },
    {
        id: 'gardener',
        title: 'Jardineiro',
        description: 'Colha uma flor do mundo.',
        icon: '/textures/block/poppy.png',
        xp: 6,
        when: ({ eventType, detail }) => {
            if (eventType !== 'block_break') return false;
            const type = String(detail.blockType || '');
            return /(?:tulip|dandelion|poppy|orchid|allium|azure_bluet|daisy|cornflower|lily_of_the_valley|torchflower|eyeblossom|sunflower|lilac|rose_bush|peony)$/.test(type);
        }
    },
    {
        id: 'crafter',
        title: 'Artesão',
        description: 'Fabrique 16 itens.',
        icon: '/assets/item/book.png',
        xp: 12,
        when: ({ stats }) => stats.itemsCrafted >= 16
    },
    {
        id: 'smelter',
        title: 'Mestre da Fornalha',
        description: 'Funda 8 itens.',
        icon: '/textures/block/furnace_front_on.png',
        xp: 12,
        when: ({ stats }) => stats.itemsSmelted >= 8
    },
    {
        id: 'diver',
        title: 'Mergulho',
        description: 'Mergulhe completamente debaixo d’água.',
        icon: '/assets/item/water_bucket.png',
        xp: 6,
        when: ({ eventType }) => eventType === 'underwater'
    },
    {
        id: 'explorer',
        title: 'Explorador',
        description: 'Viaje 250 blocos pelo mundo.',
        icon: '/assets/item/filled_map.png',
        xp: 12,
        when: ({ stats }) => stats.distanceTravelled >= 250
    },
    {
        id: 'wanderer',
        title: 'Andarilho',
        description: 'Viaje 1.000 blocos pelo mundo.',
        icon: '/assets/item/leather_boots.png',
        xp: 25,
        when: ({ stats }) => stats.distanceTravelled >= 1000
    },
    {
        id: 'well_fed',
        title: 'Barriga Cheia',
        description: 'Coma seu primeiro alimento.',
        icon: '/assets/item/bread.png',
        xp: 5,
        when: ({ stats }) => stats.foodsEaten >= 1
    },
    {
        id: 'feast',
        title: 'Banquete',
        description: 'Coma 20 alimentos durante sua jornada.',
        icon: '/assets/item/cooked_beef.png',
        xp: 15,
        when: ({ stats }) => stats.foodsEaten >= 20
    },
    {
        id: 'road_builder',
        title: 'Abrindo Caminho',
        description: 'Crie seu primeiro bloco de caminho com uma pá.',
        icon: '/textures/block/dirt_path_top.png',
        xp: 6,
        when: ({ stats }) => stats.pathsMade >= 1
    },
    {
        id: 'road_network',
        title: 'Estradas do Mundo',
        description: 'Crie 64 blocos de caminho.',
        icon: '/assets/item/diamond_shovel.png',
        xp: 18,
        when: ({ stats }) => stats.pathsMade >= 64
    },
    {
        id: 'archer',
        title: 'Arqueiro',
        description: 'Dispare sua primeira flecha.',
        icon: '/assets/item/bow.png',
        xp: 8,
        when: ({ stats }) => stats.arrowsFired >= 1
    },
    {
        id: 'marksman',
        title: 'Na Mosca',
        description: 'Acerte outro jogador com uma flecha.',
        icon: '/assets/item/arrow.png',
        xp: 15,
        when: ({ stats }) => stats.arrowHits >= 1
    },
    {
        id: 'pearl_traveler',
        title: 'Atalho Dimensional',
        description: 'Teleporte-se usando uma pérola do End.',
        icon: '/assets/item/ender_pearl.png',
        xp: 12,
        when: ({ stats }) => stats.pearlsUsed >= 1
    },
    {
        id: 'skyborne',
        title: 'Asas Abertas',
        description: 'Plane com uma Elytra.',
        icon: '/assets/item/elytra.png',
        xp: 15,
        when: ({ player }) => Boolean(player?.userData?.isGliding)
    },
    {
        id: 'rocket_flight',
        title: 'Além das Nuvens',
        description: 'Use um foguete enquanto estiver voando de Elytra.',
        icon: '/assets/item/firework_rocket.png',
        xp: 20,
        when: ({ stats }) => stats.elytraBoosts >= 1
    },
    {
        id: 'journeyman',
        title: 'Pés na Estrada',
        description: 'Viaje 2.500 blocos pelo mundo.',
        icon: '/assets/item/filled_map.png',
        xp: 30,
        when: ({ stats }) => stats.distanceTravelled >= 2500
    },
    {
        id: 'worldwalker',
        title: 'Viajante do Mundo',
        description: 'Viaje 5.000 blocos pelo mundo.',
        icon: '/assets/item/filled_map.png',
        xp: 45,
        when: ({ stats }) => stats.distanceTravelled >= 5000
    },
    {
        id: 'great_architect',
        title: 'Grande Arquiteto',
        description: 'Coloque 512 blocos no mundo.',
        icon: '/textures/block/stone_bricks.png',
        xp: 35,
        when: ({ stats }) => stats.blocksPlaced >= 512
    },
    {
        id: 'industrialist',
        title: 'Linha de Produção',
        description: 'Funda 64 itens em fornalhas.',
        icon: '/textures/block/furnace_front_on.png',
        xp: 25,
        when: ({ stats }) => stats.itemsSmelted >= 64
    },
    {
        id: 'master_crafter',
        title: 'Mestre Artesão',
        description: 'Fabrique 128 itens.',
        icon: '/textures/block/crafting_table_front.png',
        xp: 30,
        when: ({ stats }) => stats.itemsCrafted >= 128
    },
]);

const JOURNEY_TRACKS = Object.freeze([
    {
        id: 'beginnings',
        title: 'COMEÇO DA JORNADA',
        subtitle: 'Dos primeiros passos à Idade da Pedra.',
        achievements: [
            'new_journey',
            'first_break',
            'getting_wood',
            'crafting_table',
            'first_pickaxe',
            'stone_age'
        ]
    },
    {
        id: 'depths',
        title: 'PROFUNDEZAS',
        subtitle: 'Mineração, metal e tesouros raros.',
        achievements: [
            'coal_miner',
            'iron_age',
            'golden_glow',
            'diamonds',
            'emerald_hunter',
            'industrialist'
        ]
    },
    {
        id: 'settlement',
        title: 'VIDA NO MUNDO',
        subtitle: 'Construção, ofícios, comida e estradas.',
        achievements: [
            'builder',
            'master_builder',
            'great_architect',
            'crafter',
            'master_crafter',
            'smelter',
            'well_fed',
            'feast',
            'road_builder',
            'road_network',
            'gardener',
            'harvest'
        ]
    },
    {
        id: 'wilds',
        title: 'EXPLORAÇÃO',
        subtitle: 'Água, estradas longas e grandes distâncias.',
        achievements: [
            'explorer',
            'wanderer',
            'journeyman',
            'worldwalker',
            'diver'
        ]
    },
    {
        id: 'adventure',
        title: 'AVENTURA & VOO',
        subtitle: 'Domine arco, pérolas e o céu.',
        achievements: [
            'archer',
            'marksman',
            'pearl_traveler',
            'skyborne',
            'rocket_flight'
        ]
    }
]);

function createDefaultState() {
    return {
        version: 1,
        xp: 0,
        unlocked: {},
        stats: {
            blocksBroken: 0,
            blocksPlaced: 0,
            itemsCrafted: 0,
            itemsSmelted: 0,
            itemsPickedUp: 0,
            foodsEaten: 0,
            pathsMade: 0,
            arrowsFired: 0,
            arrowHits: 0,
            pearlsUsed: 0,
            elytraBoosts: 0,
            distanceTravelled: 0,
            mobsSeen: []
        }
    };
}

function normalizeState(value) {
    const fallback = createDefaultState();
    if (!value || typeof value !== 'object') return fallback;

    const stats = value.stats && typeof value.stats === 'object' ? value.stats : {};
    const unlocked = value.unlocked && typeof value.unlocked === 'object' ? value.unlocked : {};

    return {
        version: 1,
        xp: Math.max(0, Number(value.xp) || 0),
        unlocked: { ...unlocked },
        stats: {
            blocksBroken: Math.max(0, Number(stats.blocksBroken) || 0),
            blocksPlaced: Math.max(0, Number(stats.blocksPlaced) || 0),
            itemsCrafted: Math.max(0, Number(stats.itemsCrafted) || 0),
            itemsSmelted: Math.max(0, Number(stats.itemsSmelted) || 0),
            itemsPickedUp: Math.max(0, Number(stats.itemsPickedUp) || 0),
            foodsEaten: Math.max(0, Number(stats.foodsEaten) || 0),
            pathsMade: Math.max(0, Number(stats.pathsMade) || 0),
            arrowsFired: Math.max(0, Number(stats.arrowsFired) || 0),
            arrowHits: Math.max(0, Number(stats.arrowHits) || 0),
            pearlsUsed: Math.max(0, Number(stats.pearlsUsed) || 0),
            elytraBoosts: Math.max(0, Number(stats.elytraBoosts) || 0),
            distanceTravelled: Math.max(0, Number(stats.distanceTravelled) || 0),
            mobsSeen: Array.from(new Set(Array.isArray(stats.mobsSeen) ? stats.mobsSeen.map(String) : []))
        }
    };
}

function xpForNextLevel(level) {
    if (level >= 30) return 9 * level - 158;
    if (level >= 15) return 5 * level - 38;
    return 2 * level + 7;
}

function getLevelState(totalXp) {
    let level = 0;
    let remaining = Math.max(0, Number(totalXp) || 0);

    while (level < 1000) {
        const needed = xpForNextLevel(level);
        if (remaining < needed) {
            return {
                level,
                current: remaining,
                needed,
                progress: needed > 0 ? remaining / needed : 0
            };
        }
        remaining -= needed;
        level += 1;
    }

    return { level, current: 0, needed: 1, progress: 1 };
}

function safeLoad(key) {
    try {
        return normalizeState(JSON.parse(localStorage.getItem(key) || 'null'));
    }
    catch {
        return createDefaultState();
    }
}

function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
}

function getConfiguredSoundVolume() {
    try {
        const settings = JSON.parse(localStorage.getItem('minecraftSettings') || '{}');
        const percentage = Number(settings.soundVolume);
        const normalized = Number.isFinite(percentage)
            ? clamp(percentage / 100, 0, 1)
            : 1;
        return normalized * 0.55;
    }
    catch {
        return 0.55;
    }
}

function playAchievementUnlockSound() {
    const volume = getConfiguredSoundVolume();
    if (volume <= 0) return;

    let fallbackStarted = false;

    const playFallback = () => {
        if (fallbackStarted) return;
        fallbackStarted = true;

        try {
            const fallback = new Audio(ACHIEVEMENT_SOUND_FALLBACK);
            fallback.volume = Math.min(1, volume * 0.55);
            fallback.play().catch(() => {});
        }
        catch {}
    };

    try {
        const audio = new Audio(ACHIEVEMENT_SOUND_PATH);
        audio.preload = 'auto';
        audio.volume = volume;
        audio.addEventListener('error', playFallback, { once: true });
        audio.play().catch(playFallback);
    }
    catch {
        playFallback();
    }
}

export function setupAchievementSystem({ scene, player, worldId } = {}) {
    const identity = String(worldId || 'legacy-world');
    const storageKey = `${STORAGE_PREFIX}${identity}`;
    const state = safeLoad(storageKey);
    let dirty = false;
    let saveTimer = 0;
    let encounterTimer = 0;
    let distanceCheckTimer = 0;
    let wasUnderwater = Boolean(player?.userData?.isUnderwater);
    let lastPosition = player?.position?.clone?.() || null;
    const toastQueue = [];
    let activeToast = null;
    let toastTimer = 0;

    const hud = document.getElementById('hud');
    const xpHud = document.createElement('div');
    xpHud.id = 'experience-hud';
    xpHud.innerHTML = `
        <div id="experience-level" aria-label="Nível de experiência"></div>
        <div id="experience-bar" aria-label="Progresso de experiência">
            <img class="experience-bar-bg" src="/textures/gui/experience_bar_background.png" alt="">
            <div class="experience-bar-progress-clip">
                <img class="experience-bar-progress" src="/textures/gui/experience_bar_progress.png" alt="">
            </div>
        </div>`;
    hud?.appendChild(xpHud);

    const levelEl = xpHud.querySelector('#experience-level');
    const progressClip = xpHud.querySelector('.experience-bar-progress-clip');
    const barEl = xpHud.querySelector('#experience-bar');

    const toastHost = document.createElement('div');
    toastHost.id = 'achievement-toast-host';
    document.body.appendChild(toastHost);

    const panel = document.createElement('div');
    panel.id = 'achievement-panel';
    panel.setAttribute('aria-hidden', 'true');
    panel.innerHTML = `
        <div class="achievement-panel-window achievement-journey-window" role="dialog" aria-modal="true" aria-label="Trajetória de conquistas">
            <div class="achievement-panel-header">
                <div>
                    <div class="achievement-panel-eyebrow">JOURNEY MAP</div>
                    <h2>Trajetória de Conquistas</h2>
                    <div id="achievement-panel-summary"></div>
                </div>
                <button type="button" id="achievement-panel-close" aria-label="Fechar">×</button>
            </div>
            <div id="achievement-journey-scroll">
                <div class="achievement-journey-legend">
                    <span><i class="journey-dot journey-dot-unlocked"></i> desbloqueada</span>
                    <span><i class="journey-dot journey-dot-locked"></i> bloqueada</span>
                </div>
                <div id="achievement-panel-list" class="achievement-journey-lanes"></div>
            </div>
            <div class="achievement-panel-footer">
                <span>ESC • VOLTAR AO MENU</span>
                <button type="button" id="achievement-panel-back">VOLTAR</button>
            </div>
        </div>`;
    document.body.appendChild(panel);

    const panelList = panel.querySelector('#achievement-panel-list');
    const panelSummary = panel.querySelector('#achievement-panel-summary');
    const panelClose = panel.querySelector('#achievement-panel-close');
    const panelBack = panel.querySelector('#achievement-panel-back');

    function persist() {
        if (!dirty) return;
        try {
            localStorage.setItem(storageKey, JSON.stringify(state));
            dirty = false;
        }
        catch (error) {
            console.warn('[Progression] Falha ao salvar conquistas:', error);
        }
    }

    function updateXpHud() {
        const levelState = getLevelState(state.xp);
        const progress = clamp(levelState.progress, 0, 1);
        progressClip.style.width = `${progress * 100}%`;
        levelEl.textContent = levelState.level > 0 ? String(levelState.level) : '';
        levelEl.title = `Nível ${levelState.level} • ${Math.floor(levelState.current)}/${levelState.needed} XP`;
        barEl.title = `${Math.floor(levelState.current)}/${levelState.needed} XP para o próximo nível`;
    }

    function updatePauseJourneySummary() {
        const unlockedCount = ACHIEVEMENTS.reduce(
            (total, achievement) => total + (state.unlocked[achievement.id] ? 1 : 0),
            0
        );
        const levelState = getLevelState(state.xp);
        const progressEl = document.getElementById('pause-journey-progress');
        const levelEl = document.getElementById('pause-journey-level');

        if (progressEl) {
            progressEl.textContent = `${unlockedCount}/${ACHIEVEMENTS.length} conquistas`;
        }
        if (levelEl) {
            levelEl.textContent = `Nível ${levelState.level}`;
        }
    }

    function renderPanel() {
        if (!panelList) return;

        const unlockedCount = ACHIEVEMENTS.reduce(
            (total, achievement) => total + (state.unlocked[achievement.id] ? 1 : 0),
            0
        );
        const levelState = getLevelState(state.xp);
        const achievementById = new Map(
            ACHIEVEMENTS.map(achievement => [achievement.id, achievement])
        );

        panelSummary.textContent =
            `${unlockedCount}/${ACHIEVEMENTS.length} desbloqueadas • ` +
            `Nível ${levelState.level} • ${Math.floor(state.xp)} XP`;
        panelList.replaceChildren();

        for (const track of JOURNEY_TRACKS) {
            const lane = document.createElement('section');
            lane.className = `achievement-journey-lane journey-${track.id}`;

            const header = document.createElement('header');
            header.className = 'achievement-journey-lane-header';
            header.innerHTML = `
                <strong>${track.title}</strong>
                <span>${track.subtitle}</span>`;
            lane.appendChild(header);

            const path = document.createElement('div');
            path.className = 'achievement-journey-path';

            track.achievements.forEach((achievementId, index) => {
                const achievement = achievementById.get(achievementId);
                if (!achievement) return;

                const unlocked = Boolean(state.unlocked[achievement.id]);
                const node = document.createElement('article');
                node.className =
                    `achievement-journey-node${unlocked ? ' unlocked' : ' locked'}`;
                node.dataset.achievementId = achievement.id;
                node.innerHTML = `
                    <div class="achievement-journey-step">${index + 1}</div>
                    <div class="achievement-list-icon">
                        <img src="${achievement.icon}" alt="">
                    </div>
                    <div class="achievement-list-copy">
                        <strong>${achievement.title}</strong>
                        <span>${
                            unlocked
                                ? achievement.description
                                : 'Ainda não desbloqueada'
                        }</span>
                    </div>
                    <div class="achievement-list-xp">+${achievement.xp} XP</div>`;
                path.appendChild(node);
            });

            lane.appendChild(path);
            panelList.appendChild(lane);
        }

        updatePauseJourneySummary();
    }

    function openPanel() {
        renderPanel();
        panel.classList.add('open');
        panel.setAttribute('aria-hidden', 'false');
        document.body.classList.add('journey-open');
        requestAnimationFrame(() => panelClose?.focus());
    }

    function closePanel() {
        panel.classList.remove('open');
        panel.setAttribute('aria-hidden', 'true');
        document.body.classList.remove('journey-open');

        if (document.body.classList.contains('pause-open')) {
            requestAnimationFrame(() => {
                document.getElementById('advancements-button')?.focus();
            });
        }
    }

    function queueToast(achievement) {
        toastQueue.push(achievement);
    }

    function showNextToast() {
        if (activeToast || toastQueue.length === 0) return;
        const achievement = toastQueue.shift();
        const card = document.createElement('div');
        card.className = 'achievement-toast';
        card.innerHTML = `
            <div class="achievement-toast-icon"><img src="${achievement.icon}" alt=""></div>
            <div class="achievement-toast-copy">
                <span>CONQUISTA DESBLOQUEADA</span>
                <strong>${achievement.title}</strong>
                <small>${achievement.description}</small>
            </div>
            <div class="achievement-toast-xp">+${achievement.xp} XP</div>`;
        toastHost.appendChild(card);
        activeToast = card;
        toastTimer = 0;
        requestAnimationFrame(() => card.classList.add('visible'));

        playAchievementUnlockSound();
    }

    function grantXp(amount) {
        const previousLevel = getLevelState(state.xp).level;
        state.xp = Math.max(0, state.xp + Math.max(0, Number(amount) || 0));
        const nextLevel = getLevelState(state.xp).level;
        dirty = true;
        updateXpHud();

        if (nextLevel > previousLevel) {
            xpHud.classList.remove('level-up');
            void xpHud.offsetWidth;
            xpHud.classList.add('level-up');
            window.setTimeout(() => xpHud.classList.remove('level-up'), 900);
        }
    }

    function unlock(achievement) {
        if (!achievement || state.unlocked[achievement.id]) return false;
        state.unlocked[achievement.id] = Date.now();
        grantXp(achievement.xp);
        queueToast(achievement);
        dirty = true;
        persist();
        renderPanel();
        return true;
    }

    function evaluate(eventType, detail = {}) {
        const context = { eventType, detail, stats: state.stats, state, player, scene };
        for (const achievement of ACHIEVEMENTS) {
            if (state.unlocked[achievement.id]) continue;
            try {
                if (achievement.when(context)) unlock(achievement);
            }
            catch (error) {
                console.warn(`[Progression] Falha ao avaliar ${achievement.id}:`, error);
            }
        }
    }

    function record(eventType, detail = {}) {
        const type = String(eventType || '');
        if (!type) return;

        if (type === 'block_break') {
            state.stats.blocksBroken += Math.max(1, Number(detail.count) || 1);
        }
        else if (type === 'block_place') {
            state.stats.blocksPlaced += Math.max(1, Number(detail.count) || 1);
        }
        else if (type === 'craft') {
            state.stats.itemsCrafted += Math.max(1, Number(detail.count) || 1);
        }
        else if (type === 'smelt') {
            state.stats.itemsSmelted += Math.max(1, Number(detail.count) || 1);
        }
        else if (type === 'pickup') {
            state.stats.itemsPickedUp += Math.max(1, Number(detail.count) || 1);
        }
        else if (type === 'eat') {
            state.stats.foodsEaten += Math.max(1, Number(detail.count) || 1);
        }
        else if (type === 'make_path') {
            state.stats.pathsMade += Math.max(1, Number(detail.count) || 1);
        }
        else if (type === 'bow_shot') {
            state.stats.arrowsFired += Math.max(1, Number(detail.count) || 1);
        }
        else if (type === 'arrow_hit') {
            state.stats.arrowHits += Math.max(1, Number(detail.count) || 1);
        }
        else if (type === 'pearl_teleport') {
            state.stats.pearlsUsed += Math.max(1, Number(detail.count) || 1);
        }
        else if (type === 'elytra_boost') {
            state.stats.elytraBoosts += Math.max(1, Number(detail.count) || 1);
        }
        else if (type === 'mob_encounter') {
            const species = String(detail.species || '').toLowerCase();
            if (species && !state.stats.mobsSeen.includes(species)) {
                state.stats.mobsSeen.push(species);
            }
        }

        dirty = true;
        evaluate(type, detail);
    }

    function updateDistance() {
        if (!player?.position) return;
        if (!lastPosition) {
            lastPosition = player.position.clone();
            return;
        }

        const dx = player.position.x - lastPosition.x;
        const dz = player.position.z - lastPosition.z;
        const distance = Math.hypot(dx, dz);
        lastPosition.copy(player.position);

        // Teleports/respawns do not count as travelled distance.
        if (distance > 0.005 && distance < 7) {
            state.stats.distanceTravelled += distance;
            dirty = true;
        }
    }

    function updateMobEncounters() {
        const entries = scene?.userData?.mobEntities;
        if (!Array.isArray(entries) || !player?.position) return;

        for (const entry of entries) {
            if (!entry?.model?.position) continue;
            if (entry.model.position.distanceToSquared(player.position) > 12 * 12) continue;
            const species = String(entry.species || entry.definition?.id || '').toLowerCase();
            if (!species || state.stats.mobsSeen.includes(species)) continue;
            record('mob_encounter', { species });
        }
    }

    function update(delta) {
        const dt = Math.min(0.1, Math.max(0, Number(delta) || 0));

        distanceCheckTimer += dt;
        if (distanceCheckTimer >= 0.2) {
            distanceCheckTimer = 0;
            updateDistance();
            evaluate('progress', {});
        }

        const underwater = Boolean(player?.userData?.isUnderwater);
        if (underwater && !wasUnderwater) {
            record('underwater', {});
        }
        wasUnderwater = underwater;

        encounterTimer += dt;
        if (encounterTimer >= 0.65) {
            encounterTimer = 0;
            updateMobEncounters();
        }

        if (activeToast) {
            toastTimer += dt;
            if (toastTimer >= 4.3) {
                const current = activeToast;
                activeToast = null;
                current.classList.remove('visible');
                current.classList.add('leaving');
                setTimeout(() => current.remove(), 420);
            }
        }
        else {
            showNextToast();
        }

        saveTimer += dt;
        if (saveTimer >= 5) {
            saveTimer = 0;
            persist();
        }
    }

    const handlePlayerEat = event => {
        record('eat', event?.detail || {});
    };
    window.addEventListener('project-minecraft-player-eat', handlePlayerEat);

    panelClose?.addEventListener('click', closePanel);
    panelBack?.addEventListener('click', closePanel);
    panel.addEventListener('mousedown', event => {
        if (event.target === panel) closePanel();
    });

    const advancementsButton = document.getElementById('advancements-button');
    advancementsButton?.addEventListener('click', event => {
        event.preventDefault();
        event.stopPropagation();
        openPanel();
    });

    window.addEventListener('keydown', event => {
        if (event.code !== 'Escape' || !panel.classList.contains('open')) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        closePanel();
    }, true);

    window.addEventListener('pagehide', persist);

    updateXpHud();
    renderPanel();

    // Delay the first-world achievement until the loading overlay has had
    // time to leave the screen, so the player can actually see the card.
    const enterTimer = window.setTimeout(() => record('world_enter', {}), 1800);

    const api = {
        update,
        record,
        grantXp,
        openPanel,
        closePanel,
        getState: () => state,
        getLevelState: () => getLevelState(state.xp),
        getAchievements: () => ACHIEVEMENTS,
        dispose() {
            clearTimeout(enterTimer);
            window.removeEventListener('project-minecraft-player-eat', handlePlayerEat);
            persist();
            xpHud.remove();
            toastHost.remove();
            document.body.classList.remove('journey-open');
            panel.remove();
            if (scene?.userData?.achievementSystem === api) {
                delete scene.userData.achievementSystem;
            }
        }
    };

    if (scene?.userData) scene.userData.achievementSystem = api;
    return api;
}
