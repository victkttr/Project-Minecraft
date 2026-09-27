import {
    getTerrainProfile,
    SEA_LEVEL
} from '../world/biomes.js';

import {
    getMapPointsOfInterestInBounds
} from '../world/structures.js';

const MAP_GRID_SIZE = 144;
const DEFAULT_WORLD_SPAN = 640;
const MIN_WORLD_SPAN = 220;
const MAX_WORLD_SPAN = 1600;
const TERRAIN_ROWS_PER_FRAME = 9;
const PLAYER_REFRESH_MS = 180;
const MARKER_PIXEL_SPACING_FAR = 48;
const MARKER_PIXEL_SPACING_NEAR = 28;
const MAX_VISIBLE_POIS_FAR = 9;
const MAX_VISIBLE_POIS_NEAR = 16;

const POI_LABELS = Object.freeze({
    plains: 'Vila das Planícies',
    savanna: 'Vila da Savana',
    desert: 'Vila do Deserto',
    snowy: 'Vila Nevada',
    taiga: 'Vila da Taiga',
    forest_watchtower: 'Torre da Floresta',
    abandoned_farmstead: 'Fazenda Abandonada',
    desert_ruin: 'Ruínas do Deserto',
    jungle_shrine: 'Santuário da Selva',
    mountain_lodge: 'Refúgio da Montanha',
    cherry_lodge: 'Refúgio das Cerejeiras',
    swamp_sanctuary: 'Santuário do Pântano',
    frontier_outpost: 'Posto da Fronteira',
    windmill: 'Moinho',
    ancient_keep: 'Fortaleza Antiga'
});

const BIOME_LABELS = Object.freeze({
    plains: 'Planícies',
    sunflower_plains: 'Planícies de Girassóis',
    meadow: 'Pradaria',
    flower_forest: 'Floresta Florida',
    forest: 'Floresta',
    birch_forest: 'Floresta de Bétulas',
    dark_forest: 'Floresta Escura',
    cherry_grove: 'Bosque de Cerejeiras',
    lavender_fields: 'Campos de Lavanda',
    conifer_forest: 'Floresta de Coníferas',
    taiga: 'Taiga',
    old_growth_taiga: 'Taiga Ancestral',
    snowy_taiga: 'Taiga Nevada',
    snowy_plains: 'Planícies Nevadas',
    jungle: 'Selva',
    sparse_jungle: 'Selva Esparsa',
    swamp: 'Pântano',
    mangrove_swamp: 'Manguezal',
    desert: 'Deserto',
    savanna: 'Savana',
    badlands: 'Badlands',
    mountains: 'Montanhas',
    windswept_hills: 'Colinas Ventosas',
    stony_peaks: 'Picos Rochosos',
    frozen_peaks: 'Picos Congelados',
    beach: 'Praia',
    river: 'Rio',
    ocean: 'Oceano'
});

function normalizeBiomeName(id) {
    return BIOME_LABELS[id] || String(id || 'Mundo').replaceAll('_', ' ');
}

function getTerrainColor(profile) {
    const biomeId = profile?.biome?.id || '';
    const height = Number(profile?.height) || SEA_LEVEL;

    if (
        profile?.isOcean ||
        profile?.isRiver ||
        profile?.hasSurfaceWater
    ) {
        return [70, 119, 143];
    }

    if (
        biomeId.includes('snow') ||
        biomeId.includes('frozen') ||
        biomeId === 'snowy_plains' ||
        biomeId === 'snowy_taiga'
    ) {
        return [214, 221, 211];
    }

    if (biomeId === 'desert' || biomeId === 'beach') {
        return [199, 172, 111];
    }

    if (biomeId === 'badlands') {
        return [174, 103, 65];
    }

    if (biomeId === 'savanna') {
        return [151, 148, 84];
    }

    if (
        biomeId === 'swamp' ||
        biomeId === 'mangrove_swamp'
    ) {
        return [71, 98, 73];
    }

    if (
        biomeId === 'jungle' ||
        biomeId === 'sparse_jungle'
    ) {
        return [62, 112, 67];
    }

    if (
        biomeId === 'conifer_forest' ||
        biomeId.includes('taiga')
    ) {
        return [72, 104, 83];
    }

    if (
        biomeId.includes('forest') ||
        biomeId === 'cherry_grove'
    ) {
        return [76, 119, 73];
    }

    if (
        biomeId === 'lavender_fields' ||
        biomeId === 'meadow'
    ) {
        return [112, 144, 91];
    }

    if (
        biomeId.includes('mountain') ||
        biomeId.includes('peak') ||
        biomeId.includes('windswept')
    ) {
        return [130, 135, 121];
    }

    const lift = Math.max(-12, Math.min(18, Math.round((height - SEA_LEVEL) * 0.42)));

    return [
        105 + lift,
        139 + lift,
        82 + Math.round(lift * 0.55)
    ];
}

function shadeTerrainColor(color, profile, x, z) {
    const height = Number(profile?.height) || SEA_LEVEL;
    const altitude = Math.max(-10, Math.min(20, (height - SEA_LEVEL) * 0.18));
    const paperNoise =
        Math.sin(x * 0.173 + z * 0.119) * 2.6 +
        Math.sin(x * 0.047 - z * 0.063) * 2.2;
    const shade = Math.max(-18, Math.min(22, altitude + paperNoise));

    return color.map(value =>
        Math.max(0, Math.min(255, Math.round(value + shade)))
    );
}

function isEditableTarget(target) {
    return Boolean(
        target &&
        (
            target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.isContentEditable
        )
    );
}

function labelForPoi(poi) {
    if (poi.kind === 'village') {
        return POI_LABELS[poi.subtype] || 'Vila';
    }

    return POI_LABELS[poi.subtype] || String(poi.subtype || 'Ponto de Interesse').replaceAll('_', ' ');
}

function markerColor(kind) {
    switch (kind) {
        case 'player': return '#f8e7a6';
        case 'spawn': return '#8ed273';
        case 'remote': return '#f17d73';
        case 'village': return '#d7a85f';
        default: return '#9f89cf';
    }
}

function markerGlyph(kind) {
    switch (kind) {
        case 'spawn': return 'S';
        case 'village': return 'V';
        case 'landmark': return '◆';
        case 'remote': return '●';
        default: return '▲';
    }
}


function markerPriority(marker) {
    switch (marker?.kind) {
        case 'spawn': return 0;
        case 'player': return 1;
        case 'remote': return 2;
        case 'village': return 3;
        case 'landmark': return 4;
        default: return 5;
    }
}

function describeMarker(marker) {
    if (!marker) {
        return 'Selecione um ponto de interesse para ver os detalhes.';
    }

    switch (marker.kind) {
        case 'player':
            return 'Sua posição atual no mundo.';
        case 'spawn':
            return 'Ponto principal de retorno do jogador.';
        case 'village':
            return 'Assentamento importante encontrado nesta região.';
        case 'landmark':
            return 'Local especial para exploração e descoberta.';
        case 'remote':
            return 'Outro jogador ativo no mundo.';
        default:
            return 'Ponto de interesse do mundo.';
    }
}

export function createWorldMapSystem({
    scene,
    player,
    camera,
    renderer
} = {}) {
    const overlay = document.getElementById('world-map-overlay');
    const canvas = document.getElementById('world-map-canvas');
    const closeButton = document.getElementById('world-map-close');
    const zoomInButton = document.getElementById('world-map-zoom-in');
    const zoomOutButton = document.getElementById('world-map-zoom-out');
    const recenterButton = document.getElementById('world-map-recenter');
    const coordinates = document.getElementById('world-map-coordinates');
    const biomeLabel = document.getElementById('world-map-biome');
    const detailTitle = document.getElementById('world-map-detail-title');
    const detailText = document.getElementById('world-map-detail-text');
    const loading = document.getElementById('world-map-loading');
    const mapViewport = document.getElementById('world-map-viewport');

    if (!overlay || !canvas || !scene || !player) {
        return {
            isOpen: () => false,
            open() {},
            close() {},
            toggle() {},
            update() {},
            dispose() {}
        };
    }

    const context = canvas.getContext('2d');
    const terrainCanvas = document.createElement('canvas');
    const terrainContext = terrainCanvas.getContext('2d');

    canvas.width = 768;
    canvas.height = 768;
    terrainCanvas.width = MAP_GRID_SIZE;
    terrainCanvas.height = MAP_GRID_SIZE;

    context.imageSmoothingEnabled = false;
    terrainContext.imageSmoothingEnabled = false;

    let openState = false;
    let centerX = Number(player.position.x) || 0;
    let centerZ = Number(player.position.z) || 0;
    let worldSpan = DEFAULT_WORLD_SPAN;
    let terrainBuildToken = 0;
    let terrainReady = false;
    let pointsOfInterest = [];
    let markerHitTargets = [];
    let selectedMarkerId = null;
    let dragState = null;
    let redrawTimer = 0;
    let terrainRequestFrame = 0;

    const filters = {
        village: true,
        landmark: true,
        spawn: true,
        players: true
    };

    function worldBounds() {
        const half = worldSpan * 0.5;
        return {
            minX: centerX - half,
            maxX: centerX + half,
            minZ: centerZ - half,
            maxZ: centerZ + half
        };
    }

    function worldToCanvas(x, z) {
        const bounds = worldBounds();
        return {
            x: ((x - bounds.minX) / worldSpan) * canvas.width,
            y: ((z - bounds.minZ) / worldSpan) * canvas.height
        };
    }

    function canvasToWorld(x, y) {
        const bounds = worldBounds();
        return {
            x: bounds.minX + (x / canvas.width) * worldSpan,
            z: bounds.minZ + (y / canvas.height) * worldSpan
        };
    }

    function pruneMarkers(markers) {
        const essentials = markers.filter(marker =>
            marker.kind === 'player' ||
            marker.kind === 'spawn' ||
            marker.kind === 'remote'
        );

        const pois = markers
            .filter(marker => marker.kind === 'village' || marker.kind === 'landmark')
            .sort((a, b) => {
                const diff = markerPriority(a) - markerPriority(b);
                if (diff !== 0) return diff;
                const da = Math.hypot(a.x - centerX, a.z - centerZ);
                const db = Math.hypot(b.x - centerX, b.z - centerZ);
                return da - db;
            });

        const chosen = [];
        const maxPois =
            worldSpan > 920
                ? MAX_VISIBLE_POIS_FAR
                : MAX_VISIBLE_POIS_NEAR;
        const minPixelDistance =
            worldSpan > 920
                ? MARKER_PIXEL_SPACING_FAR
                : MARKER_PIXEL_SPACING_NEAR;
        const selectedMarker = selectedMarkerId
            ? markers.find(marker => marker.id === selectedMarkerId)
            : null;

        if (selectedMarker && !essentials.includes(selectedMarker)) {
            chosen.push(selectedMarker);
        }

        for (const marker of pois) {
            if (chosen.includes(marker)) continue;
            if (chosen.length >= maxPois) break;

            const point = worldToCanvas(marker.x, marker.z);
            const crowded = chosen.some(other => {
                const otherPoint = worldToCanvas(other.x, other.z);
                return Math.hypot(
                    point.x - otherPoint.x,
                    point.y - otherPoint.y
                ) < minPixelDistance;
            });

            if (!crowded) {
                chosen.push(marker);
            }
        }

        return [...essentials, ...chosen];
    }

    function gatherMarkers() {
        const bounds = worldBounds();
        const markers = [];

        if (filters.spawn) {
            const spawn = player.userData.spawnPoint || scene.userData.spawnPoint;
            if (spawn?.isVector3) {
                markers.push({
                    id: 'spawn',
                    kind: 'spawn',
                    label: 'Ponto de Spawn',
                    x: spawn.x,
                    y: spawn.y,
                    z: spawn.z
                });
            }
        }

        if (filters.players) {
            markers.push({
                id: 'player',
                kind: 'player',
                label: 'Você',
                x: player.position.x,
                y: player.position.y,
                z: player.position.z
            });

            const remotePlayers = scene.userData.multiplayerRemotePlayers;
            if (remotePlayers instanceof Map) {
                for (const entry of remotePlayers.values()) {
                    if (!entry?.group?.userData?.initialized) continue;
                    markers.push({
                        id: `remote:${entry.id}`,
                        kind: 'remote',
                        label: entry.name || 'Jogador',
                        x: entry.group.position.x,
                        y: entry.group.position.y,
                        z: entry.group.position.z
                    });
                }
            }
        }

        for (const poi of pointsOfInterest) {
            if (!filters[poi.kind]) continue;
            markers.push({
                ...poi,
                label: labelForPoi(poi)
            });
        }

        const visibleMarkers = markers.filter(marker =>
            marker.x >= bounds.minX &&
            marker.x <= bounds.maxX &&
            marker.z >= bounds.minZ &&
            marker.z <= bounds.maxZ
        );

        return pruneMarkers(visibleMarkers);
    }

    function drawMarker(marker) {
        const point = worldToCanvas(marker.x, marker.z);
        const selected = marker.id === selectedMarkerId;
        const size = marker.kind === 'player' ? 12 : selected ? 11 : 9;
        const color = markerColor(marker.kind);

        context.save();
        context.translate(point.x, point.y);

        if (marker.kind === 'player') {
            const heading = camera
                ? -camera.rotation.y
                : 0;
            context.rotate(heading);
            context.beginPath();
            context.moveTo(0, -size);
            context.lineTo(size * 0.72, size * 0.8);
            context.lineTo(0, size * 0.42);
            context.lineTo(-size * 0.72, size * 0.8);
            context.closePath();
            context.fillStyle = color;
            context.strokeStyle = 'rgba(22, 18, 14, 0.95)';
            context.lineWidth = 3;
            context.stroke();
            context.fill();
        }
        else {
            context.beginPath();
            context.arc(0, 0, size, 0, Math.PI * 2);
            context.fillStyle = 'rgba(37, 31, 23, 0.92)';
            context.fill();
            context.strokeStyle = selected ? '#fff1b1' : 'rgba(242, 226, 179, 0.9)';
            context.lineWidth = selected ? 4 : 2;
            context.stroke();

            context.fillStyle = color;
            context.font = `${marker.kind === 'landmark' ? 13 : 11}px Minecraftia, monospace`;
            context.textAlign = 'center';
            context.textBaseline = 'middle';
            context.fillText(markerGlyph(marker.kind), 0, 1);
        }

        if (selected) {
            context.beginPath();
            context.arc(0, 0, size + 7, 0, Math.PI * 2);
            context.strokeStyle = 'rgba(255, 240, 170, 0.85)';
            context.lineWidth = 2;
            context.stroke();
        }

        context.restore();

        markerHitTargets.push({
            marker,
            x: point.x,
            y: point.y,
            radius: size + 9
        });
    }

    function drawMap() {
        if (!openState) return;

        context.clearRect(0, 0, canvas.width, canvas.height);
        context.fillStyle = '#cdb88a';
        context.fillRect(0, 0, canvas.width, canvas.height);

        if (terrainReady) {
            context.globalAlpha = 0.92;
            context.drawImage(
                terrainCanvas,
                0,
                0,
                canvas.width,
                canvas.height
            );
            context.globalAlpha = 1;
        }

        context.fillStyle = 'rgba(107, 84, 48, 0.08)';
        for (let x = 0; x < canvas.width; x += 48) {
            context.fillRect(x, 0, 1, canvas.height);
        }
        for (let y = 0; y < canvas.height; y += 48) {
            context.fillRect(0, y, canvas.width, 1);
        }

        markerHitTargets = [];
        for (const marker of gatherMarkers()) {
            drawMarker(marker);
        }

        const playerProfile = getTerrainProfile(
            Math.round(player.position.x),
            Math.round(player.position.z)
        );

        if (coordinates) {
            coordinates.textContent =
                `X ${Math.round(player.position.x)}  •  Z ${Math.round(player.position.z)}`;
        }

        if (biomeLabel) {
            biomeLabel.textContent =
                normalizeBiomeName(playerProfile?.biome?.id);
        }
    }

    function updatePoiCache() {
        const bounds = worldBounds();
        pointsOfInterest = getMapPointsOfInterestInBounds(
            bounds.minX,
            bounds.maxX,
            bounds.minZ,
            bounds.maxZ
        );
    }

    function buildTerrain() {
        terrainBuildToken++;
        const token = terrainBuildToken;
        terrainReady = false;
        updatePoiCache();

        if (terrainRequestFrame) {
            cancelAnimationFrame(terrainRequestFrame);
            terrainRequestFrame = 0;
        }

        const image = terrainContext.createImageData(MAP_GRID_SIZE, MAP_GRID_SIZE);
        const data = image.data;
        const bounds = worldBounds();
        let row = 0;

        if (loading) {
            loading.hidden = false;
            loading.textContent = 'Cartografando região...';
        }

        function processRows() {
            if (token !== terrainBuildToken || !openState) return;

            const endRow = Math.min(MAP_GRID_SIZE, row + TERRAIN_ROWS_PER_FRAME);

            for (; row < endRow; row++) {
                for (let column = 0; column < MAP_GRID_SIZE; column++) {
                    const u = column / (MAP_GRID_SIZE - 1);
                    const v = row / (MAP_GRID_SIZE - 1);
                    const worldX = Math.round(bounds.minX + u * worldSpan);
                    const worldZ = Math.round(bounds.minZ + v * worldSpan);
                    const profile = getTerrainProfile(worldX, worldZ);
                    const color = shadeTerrainColor(
                        getTerrainColor(profile),
                        profile,
                        worldX,
                        worldZ
                    );
                    const index = (row * MAP_GRID_SIZE + column) * 4;
                    data[index] = color[0];
                    data[index + 1] = color[1];
                    data[index + 2] = color[2];
                    data[index + 3] = 255;
                }
            }

            if (row < MAP_GRID_SIZE) {
                terrainRequestFrame = requestAnimationFrame(processRows);
                return;
            }

            terrainContext.putImageData(image, 0, 0);
            terrainReady = true;
            terrainRequestFrame = 0;

            if (loading) {
                loading.hidden = true;
            }

            drawMap();
        }

        processRows();
    }

    function setSelectedMarker(marker) {
        selectedMarkerId = marker?.id || null;

        if (!detailTitle || !detailText) {
            drawMap();
            return;
        }

        if (!marker) {
            const currentProfile = getTerrainProfile(
                Math.round(player.position.x),
                Math.round(player.position.z)
            );

            detailTitle.textContent = 'Região Atual';
            detailText.textContent =
                `${normalizeBiomeName(currentProfile?.biome?.id)} • X ${Math.round(player.position.x)} • Z ${Math.round(player.position.z)} • ${pointsOfInterest.length} pontos mapeados`;
            drawMap();
            return;
        }

        detailTitle.textContent = marker.label || 'Ponto de Interesse';
        detailText.textContent =
            `${describeMarker(marker)} X ${Math.round(marker.x)}  •  Y ${Math.round(marker.y || 0)}  •  Z ${Math.round(marker.z)}`;

        drawMap();
    }

    function recenterOnPlayer() {
        centerX = player.position.x;
        centerZ = player.position.z;
        setSelectedMarker(null);
        buildTerrain();
    }

    function setWorldSpan(nextSpan) {
        const clamped = Math.max(MIN_WORLD_SPAN, Math.min(MAX_WORLD_SPAN, Number(nextSpan) || DEFAULT_WORLD_SPAN));
        if (Math.abs(clamped - worldSpan) < 1) return;
        worldSpan = clamped;
        buildTerrain();
    }

    function open() {
        if (openState) return;
        if (
            document.body.classList.contains('pause-open') ||
            document.body.classList.contains('inventory-open') ||
            document.body.classList.contains('game-chat-open') ||
            document.body.classList.contains('multiplayer-chat-open')
        ) {
            return;
        }

        openState = true;
        document.body.classList.add('world-map-open');
        overlay.hidden = false;
        document.exitPointerLock?.();
        window.dispatchEvent(new CustomEvent('project-minecraft-input-reset'));
        centerX = player.position.x;
        centerZ = player.position.z;
        setSelectedMarker(null);
        buildTerrain();
    }

    function close({ restorePointer = true } = {}) {
        if (!openState) return;
        openState = false;
        terrainBuildToken++;
        if (terrainRequestFrame) {
            cancelAnimationFrame(terrainRequestFrame);
            terrainRequestFrame = 0;
        }
        overlay.hidden = true;
        document.body.classList.remove('world-map-open');
        dragState = null;

        if (
            restorePointer &&
            renderer?.domElement?.requestPointerLock &&
            document.pointerLockElement !== renderer.domElement &&
            !document.body.classList.contains('pause-open') &&
            !document.body.classList.contains('inventory-open') &&
            !document.body.classList.contains('game-chat-open')
        ) {
            try {
                const request = renderer.domElement.requestPointerLock();
                request?.catch?.(() => {});
            }
            catch {}
        }
    }

    function toggle() {
        if (openState) close();
        else open();
    }

    function onKeyDown(event) {
        if (event.repeat || isEditableTarget(event.target)) return;

        if (event.code === 'KeyM') {
            event.preventDefault();
            toggle();
            return;
        }

        if (event.code === 'Escape' && openState) {
            event.preventDefault();
            close({ restorePointer: false });
        }
    }

    function pointerPosition(event) {
        const rect = canvas.getBoundingClientRect();
        return {
            x: ((event.clientX - rect.left) / Math.max(1, rect.width)) * canvas.width,
            y: ((event.clientY - rect.top) / Math.max(1, rect.height)) * canvas.height
        };
    }

    function onPointerDown(event) {
        if (!openState || event.button !== 0) return;
        const point = pointerPosition(event);

        const hit = markerHitTargets
            .slice()
            .reverse()
            .find(target =>
                Math.hypot(point.x - target.x, point.y - target.y) <= target.radius
            );

        if (hit) {
            setSelectedMarker(hit.marker);
            return;
        }

        dragState = {
            pointerId: event.pointerId,
            startClientX: event.clientX,
            startClientY: event.clientY,
            startCenterX: centerX,
            startCenterZ: centerZ,
            moved: false
        };

        canvas.setPointerCapture?.(event.pointerId);
    }

    function onPointerMove(event) {
        if (!dragState || dragState.pointerId !== event.pointerId) return;
        const rect = canvas.getBoundingClientRect();
        const dx = event.clientX - dragState.startClientX;
        const dy = event.clientY - dragState.startClientY;

        if (Math.abs(dx) + Math.abs(dy) > 4) dragState.moved = true;

        centerX = dragState.startCenterX - (dx / Math.max(1, rect.width)) * worldSpan;
        centerZ = dragState.startCenterZ - (dy / Math.max(1, rect.height)) * worldSpan;
        drawMap();
    }

    function onPointerUp(event) {
        if (!dragState || dragState.pointerId !== event.pointerId) return;
        const moved = dragState.moved;
        dragState = null;
        canvas.releasePointerCapture?.(event.pointerId);
        if (moved) buildTerrain();
    }

    function onWheel(event) {
        if (!openState) return;
        event.preventDefault();
        const point = pointerPosition(event);
        const before = canvasToWorld(point.x, point.y);
        const factor = event.deltaY > 0 ? 1.22 : 1 / 1.22;
        const nextSpan = Math.max(MIN_WORLD_SPAN, Math.min(MAX_WORLD_SPAN, worldSpan * factor));

        if (Math.abs(nextSpan - worldSpan) < 1) return;

        worldSpan = nextSpan;
        const after = canvasToWorld(point.x, point.y);
        centerX += before.x - after.x;
        centerZ += before.z - after.z;
        buildTerrain();
    }

    function onFilterChange(event) {
        const key = event.currentTarget?.dataset?.mapFilter;
        if (!key || !(key in filters)) return;
        filters[key] = Boolean(event.currentTarget.checked);
        drawMap();
    }

    const filterInputs = Array.from(
        overlay.querySelectorAll('[data-map-filter]')
    );

    document.addEventListener('keydown', onKeyDown, true);
    closeButton?.addEventListener('click', () => close());
    zoomInButton?.addEventListener('click', () => setWorldSpan(worldSpan / 1.28));
    zoomOutButton?.addEventListener('click', () => setWorldSpan(worldSpan * 1.28));
    recenterButton?.addEventListener('click', recenterOnPlayer);
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerUp);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    filterInputs.forEach(input => input.addEventListener('change', onFilterChange));

    function update(delta = 0) {
        if (!openState) return;
        redrawTimer += Math.max(0, Number(delta) || 0) * 1000;
        if (redrawTimer >= PLAYER_REFRESH_MS) {
            redrawTimer = 0;
            drawMap();
        }
    }

    return {
        isOpen: () => openState,
        open,
        close,
        toggle,
        update,
        dispose() {
            close({ restorePointer: false });
            document.removeEventListener('keydown', onKeyDown, true);
            canvas.removeEventListener('pointerdown', onPointerDown);
            canvas.removeEventListener('pointermove', onPointerMove);
            canvas.removeEventListener('pointerup', onPointerUp);
            canvas.removeEventListener('pointercancel', onPointerUp);
            canvas.removeEventListener('wheel', onWheel);
            filterInputs.forEach(input => input.removeEventListener('change', onFilterChange));
        }
    };
}
