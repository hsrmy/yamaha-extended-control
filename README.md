# Yamaha Extended Control Plugin for Stream Deck

A [Stream Deck](https://www.elgato.com/stream-deck) plugin that controls Yamaha AV receivers via the [Yamaha Extended Control (YXC) API](https://developer.yamaha.com/api/).

> 日本語版は [README.ja.md](README.ja.md) を参照してください。

---

## Features

| Action | Description |
|--------|-------------|
| **Power** | Turn the device on, off, or toggle standby |
| **Volume** | Increase or decrease volume |
| **Mute** | Enable or disable mute |
| **Input** | Switch the input source |
| **Zone Feature** | Turn Direct, Pure Direct, Enhancer, 3D Surround, Clear Voice, or Bass Extension on, off, or toggle it |
| **Sleep** | Set the sleep timer (off, 30, 60, 90, 120 min) |
| **Sound Program** | Select a sound program |
| **Scene** | Recall a scene |
| **Sound Adjust** | Raise or lower balance, dialogue level/lift, subwoofer volume, bass, treble, or equalizer low/mid/high by one step |
| **Sound Mode** | Select the tone control or equalizer mode. Bass, treble, and equalizer values only take effect when the mode is `manual` |

All actions support multi-zone devices (main, zone2, zone3, …).

Power, Volume, Mute, and Input keys show the current state of the device. The plugin listens for YXC event notifications on UDP port **41100**, so the device must be able to send packets to your computer on that port.

## Requirements

- Elgato Stream Deck software **6.9** or later
- macOS **12** or later / Windows **10** or later
- A Yamaha AV receiver with YXC (Extended Control) support on the local network

## Installation

```bash
git clone https://github.com/hsrmy/yamaha-extended-control.git
cd yamaha-extended-control
npm install
npm run build
```

Then double-click the generated `.streamDeckPlugin` file — Stream Deck software will install it automatically.

## Configuration

Open the **Global Settings** panel (plugin icon in the Stream Deck category) and enter:

| Field | Description | Default |
|-------|-------------|---------|
| IP Address | Local IP address of your Yamaha receiver | — |
| Port | HTTP port of the YXC API | `80` |

Each action button has its own settings for **Zone** and **Action** type, which are populated automatically from the device.

## Development

### Prerequisites

- Node.js 20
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

Rollup compiles TypeScript sources under `src/` and outputs to `xyz.emradc.yamaha-extended-control.sdPlugin/bin/`.

## Project Structure

```
src/
├── plugin.ts              # Entry point, registers all actions
├── actions/               # Stream Deck actions
│   ├── base.ts            # ZoneAction: key title display and Property Inspector dropdowns
│   ├── power.ts           # Power action
│   ├── volume.ts          # Volume & Mute actions
│   ├── input.ts           # Input action
│   ├── zone-feature.ts    # Direct / Enhancer / etc. on, off, or toggle
│   ├── sleep.ts           # Sleep timer action
│   ├── sound-program.ts   # Sound program action
│   ├── scene.ts           # Scene action
│   ├── sound-adjust.ts    # Balance / dialogue / subwoofer / tone / equalizer step action
│   └── sound-mode.ts      # Tone control / equalizer mode action
├── yxc/                   # Communication with the device
│   ├── client.ts          # HTTP client, features (zones, inputs, scenes, sound programs)
│   ├── command.ts         # Sends a control command and shows OK / Alert
│   ├── events.ts          # Receives YXC event notifications (UDP 41100), keeps subscription alive
│   └── state.ts           # Last known zone state
├── libs/
│   ├── display.ts         # Shows zone state on keys
│   └── common.ts          # Utility functions (dropdown items, event names)
├── types/                 # TypeScript type definitions
└── ui/                    # Property Inspector HTML/TS
```

## License

MIT
