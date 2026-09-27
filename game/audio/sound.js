import {
    SOUND_REGISTRY
} from './sound_registry.js';

import {
    getBlockSoundType,
    getBlockFallbackSoundType
} from '../blocks/block_properties.js';

const audioCache =
    new Map();

let masterVolume = 1;
let musicVolume = 0.35;
let soundVolume = 1;

let soundEnabled = true;
let musicEnabled = true;

let currentMusic = null;
let currentMusicPath = null;

// Each playlist gets a shuffle bag so every track is heard once before the
// cycle repeats. The previous random picker could repeat the same few songs
// indefinitely even though all files were correctly registered.
const musicShuffleBags =
    new Map();

let weatherState = 'clear';
let currentWeatherAudio = null;
let currentWeatherPath = null;
let nextWeatherAudio = null;
let nextWeatherPath = null;
let weatherCrossfadeElapsed = 0;
let weatherRetryArmed = false;
let thunderCooldown = 0;
let weatherSkyExposure = 1;

const WEATHER_CROSSFADE_SECONDS = 0.42;
const WEATHER_CROSSFADE_LEAD_SECONDS = 0.56;

const lastPlayed =
    new Map();

function getRandomSound(
    sounds
) {
    if (
        !Array.isArray(sounds)
    ) {
        return null;
    }

    if (
        sounds.length === 0
    ) {
        return null;
    }

    if (
        sounds.length === 1
    ) {
        return sounds[0];
    }

    const last =
        lastPlayed.get(
            sounds
        );

    let sound;

    do {
        sound =
            sounds[
                Math.floor(
                    Math.random() *
                    sounds.length
                )
            ];
    }
    while (
        sound === last
    );

    lastPlayed.set(
        sounds,
        sound
    );

    return sound;
}

function shuffleArray(
    values
) {
    const output =
        Array.isArray(values)
            ? [...values]
            : [];

    for (
        let index = output.length - 1;
        index > 0;
        index--
    ) {
        const swapIndex =
            Math.floor(
                Math.random() *
                (index + 1)
            );

        [
            output[index],
            output[swapIndex]
        ] = [
            output[swapIndex],
            output[index]
        ];
    }

    return output;
}

function refillMusicShuffleBag(
    name,
    tracks
) {
    const queue =
        shuffleArray(
            tracks
        );

    // Avoid joining two cycles with the exact same track when possible.
    if (
        queue.length > 1 &&
        currentMusicPath &&
        queue[0] === currentMusicPath
    ) {
        const swapIndex =
            queue.findIndex(
                path =>
                    path !==
                    currentMusicPath
            );

        if (swapIndex > 0) {
            [
                queue[0],
                queue[swapIndex]
            ] = [
                queue[swapIndex],
                queue[0]
            ];
        }
    }

    musicShuffleBags.set(
        name,
        queue
    );

    return queue;
}

function getNextMusicTrack(
    name,
    tracks
) {
    if (
        !Array.isArray(tracks) ||
        tracks.length === 0
    ) {
        return null;
    }

    if (tracks.length === 1) {
        return tracks[0];
    }

    let queue =
        musicShuffleBags.get(
            name
        );

    // Rebuild if this playlist has never been used, finished a cycle, or its
    // registry changed while developing the project.
    const validTracks =
        new Set(tracks);

    const queueIsStale =
        !Array.isArray(queue) ||
        queue.length === 0 ||
        queue.some(
            path =>
                !validTracks.has(path)
        );

    if (queueIsStale) {
        queue =
            refillMusicShuffleBag(
                name,
                tracks
            );
    }

    return queue.shift() || null;
}

export function resetMusicShuffle(
    name = null
) {
    if (name) {
        musicShuffleBags.delete(
            name
        );
        return;
    }

    musicShuffleBags.clear();
}

function getAudio(
    path
) {
    if (
        audioCache.has(path)
    ) {
        return audioCache.get(
            path
        );
    }

    const audio =
        new Audio();

    audio.src = path;
    audio.preload = 'auto';

    audioCache.set(
        path,
        audio
    );

    return audio;
}

function clamp(
    value
) {
    return Math.max(
        0,
        Math.min(
            1,
            value
        )
    );
}

function playAudio(
    path,
    volume = 1,
    pitch = 1
) {
    if (
        !soundEnabled ||
        !path
    ) {
        return null;
    }

    const source =
        getAudio(path);

    const audio =
        source.cloneNode();

    audio.volume =
        clamp(
            volume *
            soundVolume *
            masterVolume
        );

    audio.playbackRate =
        pitch;

    audio.currentTime = 0;

    audio
        .play()
        .catch(
            error => {
                console.warn(
                    'Não foi possível reproduzir o som:',
                    path,
                    error
                );
            }
        );

    return audio;
}

function resolvePath(
    category,
    name
) {
    const categoryData =
        SOUND_REGISTRY[
            category
        ];

    if (!categoryData) {
        console.warn(
            `Categoria de som não encontrada: ${category}`
        );

        return null;
    }

    const parts =
        name.split('.');

    let current =
        categoryData;

    for (
        const part of
        parts
    ) {
        if (
            !current ||
            !current[part]
        ) {
            console.warn(
                `Som não encontrado: ${category}.${name}`
            );

            return null;
        }

        current =
            current[part];
    }

    if (
        Array.isArray(
            current
        )
    ) {
        return getRandomSound(
            current
        );
    }

    return null;
}

export function playSound(
    category,
    name,
    options = {}
) {
    const path =
        resolvePath(
            category,
            name
        );

    if (!path) {
        return null;
    }

    return playAudio(
        path,
        options.volume ?? 1,
        options.pitch ?? 1
    );
}

export function playBlockSound(
    blockType,
    action,
    options = {}
) {
    const soundType =
        getBlockSoundType(
            blockType
        );

    if (!soundType) {
        return null;
    }

    const block =
        SOUND_REGISTRY.blocks[
            soundType
        ];

    if (!block) {
        console.warn(
            `Material de bloco sem som: ${blockType} -> ${soundType}`
        );

        return null;
    }

    let sounds = block[action];

    if ((!Array.isArray(sounds) || sounds.length === 0) && action === 'place') {
        sounds = block.break;
    }

    if (!Array.isArray(sounds) || sounds.length === 0) {
        const fallbackType = getBlockFallbackSoundType(blockType);
        const fallback = fallbackType ? SOUND_REGISTRY.blocks[fallbackType] : null;
        sounds = fallback?.[action] || (action === 'place' ? fallback?.break : null);
    }

    if (!Array.isArray(sounds) || sounds.length === 0) return null;

    const path = getRandomSound(sounds);

    return playAudio(
        path,
        options.volume ?? 1,
        options.pitch ?? 1
    );
}

function getWeatherTargetVolume() {
    const shelterFactor =
        0.22 +
        0.78 *
            clamp(
                weatherSkyExposure
            );

    return clamp(
        0.52 *
        shelterFactor *
        soundVolume *
        masterVolume
    );
}

function promoteNextWeatherAudio() {
    if (!nextWeatherAudio) {
        return;
    }

    if (currentWeatherAudio) {
        currentWeatherAudio.pause();
        currentWeatherAudio.currentTime = 0;
    }

    currentWeatherAudio =
        nextWeatherAudio;
    currentWeatherPath =
        nextWeatherPath;

    nextWeatherAudio = null;
    nextWeatherPath = null;
    weatherCrossfadeElapsed = 0;

    currentWeatherAudio.volume =
        getWeatherTargetVolume();
}

function updateWeatherVolume(delta = 0) {
    const targetVolume =
        getWeatherTargetVolume();

    if (!currentWeatherAudio) {
        return;
    }

    if (!nextWeatherAudio) {
        currentWeatherAudio.volume =
            targetVolume;
        return;
    }

    weatherCrossfadeElapsed +=
        Math.max(
            0,
            Number(delta) || 0
        );

    const progress =
        clamp(
            weatherCrossfadeElapsed /
                WEATHER_CROSSFADE_SECONDS
        );

    currentWeatherAudio.volume =
        targetVolume *
        (1 - progress);

    nextWeatherAudio.volume =
        targetVolume *
        progress;

    if (
        progress >= 1 ||
        currentWeatherAudio.ended
    ) {
        promoteNextWeatherAudio();
    }
}

function stopWeatherAudio() {
    for (
        const audio of [
            currentWeatherAudio,
            nextWeatherAudio
        ]
    ) {
        if (!audio) {
            continue;
        }

        audio.pause();

        try {
            audio.currentTime = 0;
        }
        catch {
        }
    }

    currentWeatherAudio = null;
    currentWeatherPath = null;
    nextWeatherAudio = null;
    nextWeatherPath = null;
    weatherCrossfadeElapsed = 0;
}

function armWeatherRetry() {
    if (weatherRetryArmed) return;
    weatherRetryArmed = true;

    const retry = () => {
        weatherRetryArmed = false;
        if (weatherState === 'rain' || weatherState === 'thunder') {
            ensureRainAudio(true);
        }
    };

    window.addEventListener('pointerdown', retry, { once: true, capture: true });
    window.addEventListener('keydown', retry, { once: true, capture: true });
}

function createRainAudio(path) {
    const audio =
        new Audio(path);

    audio.preload = 'auto';
    audio.loop = false;

    return audio;
}

function queueNextRainClip() {
    if (
        nextWeatherAudio ||
        !currentWeatherAudio
    ) {
        return;
    }

    const path =
        getRandomSound(
            SOUND_REGISTRY.weather?.rain || []
        );

    if (!path) {
        return;
    }

    const audio =
        createRainAudio(
            path
        );

    nextWeatherAudio =
        audio;
    nextWeatherPath =
        path;
    weatherCrossfadeElapsed =
        0;

    audio.volume = 0;

    audio.play()
        .catch(
            () => armWeatherRetry()
        );
}

function attachCurrentRainEndedHandler(audio) {
    audio.addEventListener(
        'ended',
        () => {
            if (
                currentWeatherAudio !==
                audio
            ) {
                return;
            }

            if (nextWeatherAudio) {
                promoteNextWeatherAudio();
                return;
            }

            currentWeatherAudio = null;
            currentWeatherPath = null;

            if (
                weatherState === 'rain' ||
                weatherState === 'thunder'
            ) {
                ensureRainAudio(true);
            }
        }
    );
}

function ensureRainAudio(
    forceResume = false,
    delta = 0
) {
    if (
        !soundEnabled ||
        (
            weatherState !== 'rain' &&
            weatherState !== 'thunder'
        )
    ) {
        stopWeatherAudio();
        return;
    }

    if (
        !currentWeatherAudio ||
        currentWeatherAudio.ended
    ) {
        if (nextWeatherAudio) {
            promoteNextWeatherAudio();
        }
        else {
            const path =
                getRandomSound(
                    SOUND_REGISTRY.weather?.rain || []
                );

            if (!path) {
                return;
            }

            const audio =
                createRainAudio(
                    path
                );

            currentWeatherAudio =
                audio;
            currentWeatherPath =
                path;

            attachCurrentRainEndedHandler(
                audio
            );

            audio.volume =
                getWeatherTargetVolume();

            audio.play()
                .catch(
                    () => armWeatherRetry()
                );
        }
    }

    if (
        forceResume &&
        currentWeatherAudio?.paused
    ) {
        currentWeatherAudio
            .play()
            .catch(
                () => armWeatherRetry()
            );
    }

    const duration =
        Number(
            currentWeatherAudio?.duration
        );

    const currentTime =
        Number(
            currentWeatherAudio?.currentTime
        ) || 0;

    if (
        Number.isFinite(duration) &&
        duration > 0 &&
        duration - currentTime <=
            WEATHER_CROSSFADE_LEAD_SECONDS &&
        !nextWeatherAudio
    ) {
        queueNextRainClip();
    }

    updateWeatherVolume(
        delta
    );
}

export function updateWeatherAudio(weather, delta = 0, skyExposure = 1) {
    weatherSkyExposure =
        clamp(
            Number(skyExposure) || 0
        );

    const requested =
        String(weather || 'clear');

    const next =
        requested === 'thunder'
            ? 'thunder'
            : requested === 'rain'
                ? 'rain'
                : requested === 'snow_thunder'
                    ? 'snow_thunder'
                    : requested === 'snow'
                        ? 'snow'
                        : 'clear';

    const changed =
        next !== weatherState;

    weatherState =
        next;

    if (
        next === 'clear' ||
        next === 'snow' ||
        next === 'snow_thunder'
    ) {
        // Snow deliberately does not reuse the rain loop. Until a dedicated
        // blizzard/wind ambience is added, quiet snow sounds much more natural
        // than liquid rainfall in a frozen biome.
        stopWeatherAudio();

        if (next === 'snow_thunder') {
            thunderCooldown -=
                Math.max(
                    0,
                    Number(delta) || 0
                );

            if (
                changed ||
                thunderCooldown <= 0
            ) {
                const thunder =
                    getRandomSound(
                        SOUND_REGISTRY.weather?.thunder || []
                    );

                if (thunder) {
                    playAudio(
                        thunder,
                        0.78,
                        0.96
                    );
                }

                thunderCooldown =
                    10 +
                    Math.random() * 16;
            }
        }
        else {
            thunderCooldown = 0;
        }

        return;
    }

    ensureRainAudio(
        false,
        delta
    );

    if (next === 'thunder') {
        thunderCooldown -= Math.max(0, Number(delta) || 0);
        if (changed || thunderCooldown <= 0) {
            const thunder = getRandomSound(SOUND_REGISTRY.weather?.thunder || []);
            if (thunder) playAudio(thunder, 0.9, 1);
            thunderCooldown = 8 + Math.random() * 14;
        }
    }
    else {
        thunderCooldown = 0;
    }
}

export function stopWeatherAudioSystem() {
    weatherState = 'clear';
    stopWeatherAudio();
    thunderCooldown = 0;
}

export function playMusic(
    name = 'game',
    options = {}
) {
    if (!musicEnabled) {
        return null;
    }

    const music =
        SOUND_REGISTRY.music[
            name
        ];

    if (!music) {
        console.warn(
            `Playlist de música não encontrada: ${name}`
        );

        return null;
    }

    const path =
        options.path ||
        getNextMusicTrack(
            name,
            music
        );

    if (!path) {
        return null;
    }

    if (
        currentMusic &&
        currentMusicPath ===
            path &&
        !currentMusic.paused
    ) {
        return currentMusic;
    }

    stopMusic();

    const audio =
        new Audio(path);

    audio.preload =
        'auto';

    audio.loop =
        options.loop ??
        false;

    audio.volume =
        clamp(
            (
                options.volume ??
                1
            ) *
            musicVolume *
            masterVolume
        );

    currentMusic =
        audio;

    currentMusicPath =
        path;

    audio.addEventListener(
        'ended',
        () => {
            if (
                currentMusic !==
                audio
            ) {
                return;
            }

            currentMusic = null;
            currentMusicPath = null;

            if (
                options.loop !==
                    true &&
                musicEnabled
            ) {
                playMusic(
                    name,
                    options
                );
            }
        }
    );

    audio
        .play()
        .catch(
            error => {
                console.warn(
                    'A música aguardará uma interação do jogador:',
                    error
                );
            }
        );

    return audio;
}

export function playGameMusic(
    options = {}
) {
    return playMusic(
        'game',
        {
            volume:
                options.volume ??
                1,

            loop:
                options.loop ??
                false,

            path:
                options.path
        }
    );
}

export function stopMusic() {
    if (!currentMusic) {
        return;
    }

    currentMusic.pause();

    currentMusic.currentTime =
        0;

    currentMusic = null;
    currentMusicPath = null;
}

export function pauseMusic() {
    if (
        currentMusic &&
        !currentMusic.paused
    ) {
        currentMusic.pause();
    }
}

export function resumeMusic() {
    if (
        currentMusic &&
        currentMusic.paused
    ) {
        currentMusic
            .play()
            .catch(
                () => {}
            );
    }
}

export function setMasterVolume(
    volume
) {
    masterVolume =
        clamp(volume);

    updateMusicVolume();
    updateWeatherVolume();
}

export function getMasterVolume() {
    return masterVolume;
}

export function setSoundVolume(
    volume
) {
    soundVolume =
        clamp(volume);

    updateWeatherVolume();
}

export function getSoundVolume() {
    return soundVolume;
}

export function setMusicVolume(
    volume
) {
    musicVolume =
        clamp(volume);

    updateMusicVolume();
}

export function getMusicVolume() {
    return musicVolume;
}

function updateMusicVolume() {
    if (!currentMusic) {
        return;
    }

    currentMusic.volume =
        clamp(
            musicVolume *
            masterVolume
        );
}

export function setSoundEnabled(
    enabled
) {
    soundEnabled =
        Boolean(enabled);

    if (!soundEnabled) {
        stopWeatherAudio();
    }
    else if (weatherState === 'rain' || weatherState === 'thunder') {
        ensureRainAudio(true);
    }
}

export function isSoundEnabled() {
    return soundEnabled;
}

export function setMusicEnabled(
    enabled
) {
    musicEnabled =
        Boolean(enabled);

    if (!musicEnabled) {
        stopMusic();
    }
}

export function isMusicEnabled() {
    return musicEnabled;
}

export function preloadSound(
    path
) {
    if (!path) {
        return;
    }

    const audio =
        getAudio(path);

    audio.load();
}

export function preloadSounds(
    sounds
) {
    if (
        !Array.isArray(
            sounds
        )
    ) {
        return;
    }

    for (
        const sound of
        sounds
    ) {
        preloadSound(
            sound
        );
    }
}

export function stopAllSounds() {
    for (
        const audio of
        audioCache.values()
    ) {
        audio.pause();

        audio.currentTime =
            0;
    }

    stopMusic();
}

export function getCurrentMusic() {
    return currentMusic;
}
