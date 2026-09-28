import { CLASSIC_BLOCK_SOUNDS, FOLDER_BLOCK_SOUNDS, WEATHER_SOUNDS } from './sound_manifest.js';

export const SOUND_REGISTRY = {
    ui: {
        click: [
            '/audio/hub/ui1.wav'
        ],

        clickStereo: [
            '/audio/hub/ui2.wav'
        ]
    },

    blocks: Object.freeze({
        ...CLASSIC_BLOCK_SOUNDS,
        ...FOLDER_BLOCK_SOUNDS
    }),

    player: {
        // Slot reservado para o som personalizado de dano do jogador.
        // Adicione o caminho do arquivo aqui quando o asset for fornecido.
        damage: [],

        attack: {
            weak: [
                '/sounds/entity/player/attack/weak1.ogg',
                '/sounds/entity/player/attack/weak2.ogg',
                '/sounds/entity/player/attack/weak3.ogg',
                '/sounds/entity/player/attack/weak4.ogg'
            ],

            strong: [
                '/sounds/entity/player/attack/strong1.ogg',
                '/sounds/entity/player/attack/strong2.ogg',
                '/sounds/entity/player/attack/strong3.ogg',
                '/sounds/entity/player/attack/strong4.ogg',
                '/sounds/entity/player/attack/strong5.ogg',
                '/sounds/entity/player/attack/strong6.ogg'
            ],

            sweep: [
                '/sounds/entity/player/attack/sweep1.ogg',
                '/sounds/entity/player/attack/sweep2.ogg',
                '/sounds/entity/player/attack/sweep3.ogg',
                '/sounds/entity/player/attack/sweep4.ogg',
                '/sounds/entity/player/attack/sweep5.ogg',
                '/sounds/entity/player/attack/sweep6.ogg',
                '/sounds/entity/player/attack/sweep7.ogg'
            ],

            crit: [
                '/sounds/entity/player/attack/crit1.ogg',
                '/sounds/entity/player/attack/crit2.ogg',
                '/sounds/entity/player/attack/crit3.ogg'
            ],

            knockback: [
                '/sounds/entity/player/attack/knockback1.ogg',
                '/sounds/entity/player/attack/knockback2.ogg',
                '/sounds/entity/player/attack/knockback3.ogg',
                '/sounds/entity/player/attack/knockback4.ogg'
            ]
        }
    },

    mobs: {
        zombie: {
            // Slots preparados para os efeitos próprios do zumbi.
            // Arrays vazios são intencionais: playSound() simplesmente não toca
            // nada até que os arquivos sejam adicionados ao registro.
            ambient: [],
            attack: [],
            hurt: [],
            death: []
        }
    },

    ambient: {
        cave: [
            '/sounds/ambient/cave/cave1.ogg',
            '/sounds/ambient/cave/cave2.ogg',
            '/sounds/ambient/cave/cave3.ogg',
            '/sounds/ambient/cave/cave4.ogg',
            '/sounds/ambient/cave/cave5.ogg',
            '/sounds/ambient/cave/cave6.ogg',
            '/sounds/ambient/cave/cave7.ogg',
            '/sounds/ambient/cave/cave8.ogg',
            '/sounds/ambient/cave/cave9.ogg',
            '/sounds/ambient/cave/cave10.ogg',
            '/sounds/ambient/cave/cave11.ogg',
            '/sounds/ambient/cave/cave12.ogg',
            '/sounds/ambient/cave/cave13.ogg',
            '/sounds/ambient/cave/cave14.ogg',
            '/sounds/ambient/cave/cave15.ogg',
            '/sounds/ambient/cave/cave16.ogg',
            '/sounds/ambient/cave/cave17.ogg',
            '/sounds/ambient/cave/cave18.ogg',
            '/sounds/ambient/cave/cave19.ogg',
            '/sounds/ambient/cave/cave20.ogg',
            '/sounds/ambient/cave/cave21.ogg',
            '/sounds/ambient/cave/cave22.ogg',
            '/sounds/ambient/cave/cave23.ogg'
        ]
    },

    weather: WEATHER_SOUNDS,

    music: {
        game: [
            '/sounds/music/game/minecraft.ogg',
            '/sounds/music/game/sweden.ogg',
            '/sounds/music/game/mice_on_venus.ogg',
            '/sounds/music/game/subwoofer_lullaby.ogg',
            '/sounds/music/game/wet_hands.ogg',
            '/sounds/music/game/living_mice.ogg',
            '/sounds/music/game/haggstrom.ogg',
            '/sounds/music/game/key.ogg',
            '/sounds/music/game/clark.ogg',
            '/sounds/music/game/ancestry.ogg',
            '/sounds/music/game/an_ordinary_day.ogg',
            '/sounds/music/game/below_and_above.ogg',
            '/sounds/music/game/broken_clocks.ogg',
            '/sounds/music/game/bromeliad.ogg',
            '/sounds/music/game/comforting_memories.ogg',
            '/sounds/music/game/crescent_dunes.ogg',
            '/sounds/music/game/danny.ogg',
            '/sounds/music/game/deeper.ogg',
            '/sounds/music/game/dry_hands.ogg',
            '/sounds/music/game/ebb.ogg',
            '/sounds/music/game/echo_in_the_wind.ogg',
            '/sounds/music/game/eld_unknown.ogg',
            '/sounds/music/game/endless.ogg',
            '/sounds/music/game/featherfall.ogg',
            '/sounds/music/game/fireflies.ogg',
            '/sounds/music/game/floating_dream.ogg',
            '/sounds/music/game/home.ogg',
            '/sounds/music/game/infinite_amethyst.ogg',
            '/sounds/music/game/komorebi.ogg',
            '/sounds/music/game/left_to_bloom.ogg',
            '/sounds/music/game/lilypad.ogg',
            '/sounds/music/game/memories.ogg',
            '/sounds/music/game/nightly.ogg',
            '/sounds/music/game/one_more_day.ogg',
            '/sounds/music/game/os_piano.ogg',
            '/sounds/music/game/oxygene.ogg',
            '/sounds/music/game/pokopoko.ogg',
            '/sounds/music/game/puzzlebox.ogg',
            '/sounds/music/game/shores.ogg',
            '/sounds/music/game/stand_tall.ogg',
            '/sounds/music/game/watcher.ogg',
            '/sounds/music/game/wending.ogg',
            '/sounds/music/game/yakusoku.ogg'
        ],

        menu: [
            '/audio/hub/mainn.mp3'
        ]
    }
};
