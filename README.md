# Yamaha Extended Control Plugin for Stream Deck

[![CI](https://github.com/hsrmy/yamaha-extended-control/actions/workflows/ci.yml/badge.svg)](https://github.com/hsrmy/yamaha-extended-control/actions/workflows/ci.yml)

A [Stream Deck](https://www.elgato.com/stream-deck) plugin that controls Yamaha AV receivers via the Yamaha Extended Control (YXC) API.

> 日本語版は [README.ja.md](README.ja.md) を参照してください。

---

## Features

| Action | Description |
|--------|-------------|
| **Power** | Turn the device on, off, or toggle standby |
| **Volume** | Increase or decrease volume, by the device's smallest step or a larger step (2, 5 or 10 times it) |
| **Volume Set** | Set the volume to a fixed value in dB or the displayed number (e.g. -30.5 dB) |
| **Mute** | Mute, unmute, or toggle mute |
| **Input** | Switch the input source; optionally without starting Net/USB playback (API 1.12 or later) |
| **Zone Feature** | Turn Direct, Pure Direct, Enhancer, 3D Surround, Clear Voice, Bass Extension, Extra Bass, Adaptive DRC, or the screen display on, off, or toggle it. Only the features the model has are listed |
| **Sleep** | Set the sleep timer (off, 30, 60, 90, 120 min) |
| **Sound Program** | Select a sound program |
| **Scene** | Recall a scene |
| **Sound Adjust** | Raise or lower balance, dialogue level/lift, subwoofer volume, bass, treble, or equalizer low/mid/high by one step |
| **Sound Mode** | Select the tone control mode, equalizer mode, audio select (input signal), surround decoder type, or the MusicCast Link settings (Link Control and Audio Delay). Bass, treble, and equalizer values only take effect when the mode is `manual` |
| **Playback** | Net/USB or CD: play, pause, play/pause, stop, previous, next, rewind / fast forward (while held), toggle or set repeat and shuffle modes, CD tray |
| **Tuner** | Change band (AM / FM / DAB), tune or seek up / down, tune directly to a frequency (FM in MHz, e.g. 82.5; AM in kHz, e.g. 594), next / previous preset, next / previous DAB service |
| **Preset** | Recall a tuner or Net/USB preset in a zone (this also switches the zone's input), or store what is playing now in a preset. The key and the preset list show each preset's name (station, item, or frequency) |
| **Remote** | Press a cursor or menu key of the remote control (up, down, enter, return, top menu, …) |
| **System Setting** | Turn Speaker A / B, HDMI OUT 1–3, Party Mode, Zone B volume sync, Auto Power Standby, Auto Play, or the IR sensor on, off, or toggle it |
| **Dimmer** | Set the front display brightness (or Auto) |
| **Speaker Pattern** | Switch to a stored speaker setting pattern |
| **Signal Info** | Show the format and sampling frequency of the audio signal coming into a zone (e.g. "DD+ / 48 kHz"; long format names are shortened to fit the key). Inputs without a digital signal, such as analog inputs and AirPlay, show "-". Press the key to read it again |

All actions support multi-zone devices (main, zone2, zone3, …).

### Key display

- Keys show the current state of the device: power, volume, input, playback status, tuner station, and so on.
- Power, Mute, Zone Feature, and System Setting keys switch between a bright "on" image and a dim "off" image. You can replace either image per state in Stream Deck.
- To stop a key from following the device, check **Don't show the device state** in its settings. You can then use your own title, and keys with on and off images keep the one chosen in **Image (state not shown)** (the on image by default).
- Zone, input, and sound program choices in the settings, and the Input and Sound Program keys, use the names set on the device (e.g. "Living Room", "BD Player").
- The plugin listens for YXC event notifications on UDP port **41100**, so keys follow changes made with the remote or other apps. The device must be able to send packets to your computer on that port.

### Settings

- Only the choices the device has are offered; features the model lacks are left out.
- When the device has none at all, the list shows "Not available on this device".
- When the device does not answer, the list shows "Could not reach the device". The lists load again when you change the IP address or port.

### When a key shows a check mark but nothing changes

A check mark means the device accepted the command. The device sometimes accepts a command without changing anything, for example:

- Enhancer does not change while Pure Direct is on.
- The screen display setting has no effect on HDMI inputs.
- Net Radio cannot be paused.
- Storing a preset while nothing is playing stores nothing.
- zone2 does not turn on when it is Zone B and no speakers are assigned to Zone B.

If this happens, check the device's current mode and input.

### AirPlay

- Fast forward and rewind have no effect.
- The device cannot report repeat and shuffle, so those keys show "-" instead of the mode.
- Repeat and Shuffle, which toggle, work. Keys that set a mode, such as Repeat One or Shuffle Off, are rejected by the device.

## Requirements

- Elgato Stream Deck software **7.1** or later
- macOS **12** or later / Windows **10** or later
- A Yamaha AV receiver with YXC (Extended Control) support on the local network

Tested with:

- Stream Deck MK.2, Stream Deck software 8.0.0 (24582)
- Yamaha RX-V4A, firmware 1.80

Not yet tested on a real device:

- zone2 (on the RX-V4A it is Zone B, which had no speakers assigned)
- AM seek (no AM antenna)
- Playback from USB and CD
- Features the RX-V4A does not have, such as DAB, Dimmer, Speaker Pattern, and zones other than zone2

## Installation

Download `xyz.emradc.yamaha-extended-control.streamDeckPlugin` from the latest [GitHub release](https://github.com/hsrmy/yamaha-extended-control/releases/latest) and double-click it — Stream Deck software will install it automatically.

To build it from source instead:

```bash
git clone https://github.com/hsrmy/yamaha-extended-control.git
cd yamaha-extended-control
npm install
npm run build
npm run package   # creates dist/xyz.emradc.yamaha-extended-control.streamDeckPlugin
```

## Configuration

Place any of the plugin's actions on a key, select the key, and enter the following in its settings. All keys share these values, so you only need to enter them once:

| Field | Description | Default |
|-------|-------------|---------|
| IP Address | Local IP address of your Yamaha receiver | — |
| Port | HTTP port of the YXC API | `80` |

Each action button has its own settings for **Zone** and **Action** type, which are populated automatically from the device.

## Development

### Prerequisites

- Node.js 24
- Elgato Stream Deck CLI (`@elgato/cli`)

### Setup

```bash
npm install
```

### Build

```bash
npm run build
```

### Build & watch (auto-reloads plugin)

```bash
npm run watch
```

Rollup compiles TypeScript sources under `src/` and outputs to `xyz.emradc.yamaha-extended-control.sdPlugin/bin/`. It also builds each Property Inspector page in `src/ui/` into `xyz.emradc.yamaha-extended-control.sdPlugin/ui/`, expanding `<!-- @include _name.html -->` lines with the shared parts (files starting with `_`).

### Test

```bash
npm test                # Run the Jest tests
npm run test:coverage   # Run the tests with a coverage report (coverage/)
npm run typecheck       # Type-check the sources and the tests
npm run lint            # Lint with ESLint (typescript-eslint)
npm run format          # Format with Prettier (npm run format:check only checks)
```

The tests run without a Stream Deck or an amplifier: `@elgato/streamdeck` is replaced by `test/__mocks__/`, and `fetch` and the UDP socket are replaced by fakes. Jest compiles the tests with SWC and does not check types, so run `npm run typecheck` too.

GitHub Actions (`.github/workflows/ci.yml`) runs the type check, the tests, the build, and `streamdeck validate` on every push to `main` and on every pull request. It also fails if the built Property Inspector pages in `xyz.emradc.yamaha-extended-control.sdPlugin/ui/` are not committed after a change in `src/ui/`.

Dependabot (`.github/dependabot.yml`) checks npm packages and the GitHub Actions versions every week and opens pull requests, which CI then tests. npm minor and patch updates come together in one pull request.

### Release

1. Update `Version` in `xyz.emradc.yamaha-extended-control.sdPlugin/manifest.json` (e.g. `0.6.0.0`) and merge it into `main`.
2. Tag that commit with `v` and the same version, and push the tag:

   ```bash
   git tag v0.6.0.0
   git push origin v0.6.0.0
   ```

GitHub Actions (`.github/workflows/release.yml`) then runs the checks, packages the plugin, and publishes a GitHub release with the `.streamDeckPlugin` file attached. It stops if the tag does not match the manifest version.

## Project Structure

```
src/
├── plugin.ts              # Entry point, registers all actions
├── actions/               # Stream Deck actions
│   ├── base.ts            # DeviceAction / ZoneAction: key title display and Property Inspector dropdowns
│   ├── power.ts           # Power action
│   ├── volume.ts          # Volume & Mute actions
│   ├── input.ts           # Input action
│   ├── zone-feature.ts    # Direct / Enhancer / etc. on, off, or toggle
│   ├── sleep.ts           # Sleep timer action
│   ├── sound-program.ts   # Sound program action
│   ├── scene.ts           # Scene action
│   ├── sound-adjust.ts    # Balance / dialogue / subwoofer / tone / equalizer step action
│   ├── sound-mode.ts      # Tone control / equalizer mode action
│   ├── playback.ts        # Net/USB and CD playback action
│   ├── tuner.ts           # Tuner band / tuning / preset switching action
│   ├── preset.ts          # Tuner and Net/USB preset recall / store action
│   ├── volume-set.ts      # Set the volume to a fixed value
│   ├── remote.ts          # Remote control cursor / menu keys
│   ├── system-setting.ts  # Device-wide on/off settings (speakers, HDMI out, …)
│   ├── dimmer.ts          # Front display brightness
│   ├── speaker-pattern.ts # Speaker setting pattern
│   ├── signal-info.ts     # Input audio signal format display
│   └── switch.ts          # Shared on / off / toggle logic
├── yxc/                   # Communication with the device
│   ├── client.ts          # HTTP client, features (zones, inputs, sources, scenes, presets, sound programs)
│   ├── command.ts         # Sends a control command and shows OK / Alert
│   ├── events.ts          # Receives YXC event notifications (UDP 41100), keeps subscription alive
│   ├── refresh.ts         # Reads the current state from the device into state.ts
│   └── state.ts           # Last known state of each zone, playback source and the system
├── libs/
│   ├── display.ts         # Shows zone / source state on keys
│   └── common.ts          # Utility functions (dropdown items, event names)
├── types/                 # TypeScript type definitions
└── ui/                    # Property Inspector pages; files starting with _ are shared parts (_connection.html: IP / port, _zone.html: zone, _state-display.html: device state display, _fixed-image.html: image while the state is not shown)
```

## License

MIT
