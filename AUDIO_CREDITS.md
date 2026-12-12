# AUDIO_CREDITS — Tower of Ascent

All sound effects and background music tracks bundled inside `public/audio/` are verified **CC0 1.0 Universal (Public Domain Dedication)** assets, permitting commercial use, distribution, and monetization on web game portals (CrazyGames, Poki, Standalone) with **no attribution legally required**. Credits are proudly documented below for full transparency and license auditing.

---

## 1. Sound Effects Library (`public/audio/sfx/` — 45 Files, 350.5 KB Total)

- **Creator / Source:** Kenney ([https://kenney.nl/assets](https://kenney.nl/assets))
- **Packs Used:**
  1. *Interface Sounds (1.0)* — `https://kenney.nl/assets/interface-sounds`
  2. *Impact Sounds (1.0)* — `https://kenney.nl/assets/impact-sounds`
  3. *Digital Audio (1.0)* — `https://kenney.nl/assets/digital-audio`
- **License:** **CC0 1.0 Universal (Public Domain)** — Verified via official `License.txt` inside each pack.

| Category | Project File(s) | Original Kenney Asset(s) | Usage |
| --- | --- | --- | --- |
| **Movement** | `sfx/movement/step_01..04.ogg` | `footstep_concrete_000..003.ogg` | Walking & Running multi-variation footsteps with random pitch |
| **Movement** | `sfx/movement/ladder_01..02.ogg` | `footstep_wood_000, 002.ogg` | Ladder climbing rung steps |
| **Movement** | `sfx/movement/jump.ogg` | `phaseJump2.ogg` | Player Jump takeoff |
| **Movement** | `sfx/movement/land_soft.ogg`, `land_heavy.ogg` | `impactGeneric_light_002.ogg`, `impactPlank_medium_001.ogg` | Impact-velocity-scaled landing |
| **Movement** | `sfx/movement/fall.ogg`, `respawn.ogg`, `bump.ogg` | `phaserDown3.ogg`, `phaserUp4.ogg`, `impactGeneric_light_004.ogg` | Fall, Respawn & Wall Bump |
| **Gameplay** | `sfx/gameplay/coin.ogg`, `coin_bonus.ogg` | `powerUp7.ogg`, `powerUp9.ogg` | Coin pickup (combo pitch) & 10-coin milestone |
| **Gameplay** | `sfx/gameplay/checkpoint.ogg`, `bounce.ogg` | `powerUp11.ogg`, `phaseJump4.ogg` | Checkpoint activation & Bounce Pads |
| **Gameplay** | `sfx/gameplay/hazard.ogg`, `portal.ogg`, `floor_up.ogg`, `victory.ogg` | `zapThreeToneDown.ogg`, `phaserUp6.ogg`, `threeTone2.ogg`, `powerUp12.ogg` | Hazards, Glass Slap Portal, Floor Up & Victory |
| **Obstacles** | `sfx/gameplay/gear_tick.ogg`, `blink_warn.ogg` | `impactMetal_light_002.ogg`, `tick_001.ogg` | Spatialized mechanical obstacles & blinking platform warnings |
| **Tools** | `sfx/tools/hook_launch/impact/release.ogg` | `laser4.ogg`, `impactMetal_medium_001.ogg`, `drop_002.ogg` | Grappling Hook launch, latch & release |
| **Tools** | `sfx/tools/carpet_takeoff/land.ogg` | `phaserUp2.ogg`, `footstep_carpet_002.ogg` | Flying Carpet takeoff & landing |
| **Tools (Slap)** | `sfx/tools/slap_swing/classic/thunder/ice/toxic/fire/rainbow.ogg` | `drop_004.ogg`, `impactPunch_heavy_001.ogg`, `zap2.ogg`, `impactGlass_heavy_002.ogg`, `spaceTrash3.ogg`, `lowDown.ogg`, `powerUp8.ogg` | Slap swing & all 6 Slap Collection impact styles |
| **UI** | `sfx/ui/hover/click/confirm/error/open/close/select/equip/buy/lock_on/lock_off.ogg` | `tick_001`, `click_002`, `confirmation_002`, `error_004`, `open_002`, `close_002`, `select_004`, `switch_004`, `twoTone2`, `maximize_004`, `minimize_004` | Complete UI sound feedback & Shift Lock cues |

---

## 2. Adaptive 7-State Background Music Library (`public/audio/music/`)

All tracks verified **CC0 1.0 Universal (Public Domain)** on [OpenGameArt.org](https://opengameart.org) and streamed lazily on demand with smooth 750ms crossfades (zero overlap):

| Music State | File | Track Title | Author | Source URL | License |
| --- | --- | --- | --- | --- | --- |
| **Main Menu** | `music/menu.mp3` | *A Start to Space* | Zelta | `https://opengameart.org/content/a-start-to-space` | **CC0 1.0** |
| **Lobby** | `music/lobby.mp3` | *A Place I Call Home* | Ragnar Random | `https://opengameart.org/content/a-place-i-call-home` | **CC0 1.0** |
| **Gameplay (Floors 1–8)** | `music/gameplay.mp3` | *Flowerbed Fields / Bouncin'* | Dylan_B | `https://opengameart.org/content/flowerbed-fields-loop` | **CC0 1.0** |
| **Final Floors (9–10)** | `music/final.mp3` | *Pixel Sprinter* | Zamoar | `https://opengameart.org/content/pixel-sprinter` | **CC0 1.0** |
| **Slap Zone Glass Room** | `music/slapzone.mp3` | *Invincibility Loop* | OpenGameArt Community | `https://opengameart.org/content/invincibility-loop` | **CC0 1.0** |
| **Item Shop** | `music/shop.mp3` | *Just in Time* | OpenGameArt Community | `https://opengameart.org/content/justin-time` | **CC0 1.0** |
| **Victory** | Built-in Fanfare + `sfx/gameplay/victory.ogg` | Triumph Fanfare | Kenney / Tower of Ascent | `https://kenney.nl/assets/digital-audio` | **CC0 1.0** |

---

## 3. Procedural Ambient & Fallback Layer

- **Sky Breeze Ambient Bed:** Synthesized in-browser via filtered Web Audio noise (controlled by `Ambient Volume` & `Audio Quality`).
- **Codec Fallback:** If a browser cannot decode `.ogg` buffers (e.g. legacy Safari), `AudioManager` transparently falls back to low-latency Web Audio synthesis so no sound ever fails silently.
