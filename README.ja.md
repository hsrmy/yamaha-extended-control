# Yamaha Extended Control プラグイン（Stream Deck用）

Yamaha AVアンプを Yamaha Extended Control (YXC) API 経由で操作する [Stream Deck](https://www.elgato.com/stream-deck) プラグインです。

> English version: [README.md](README.md)

---

## 機能

| アクション | 説明 |
|-----------|------|
| **Power** | 電源のオン・オフ・トグル |
| **Volume** | 音量の上げ下げ |
| **Mute** | ミュートのオン・オフ |
| **Input** | 入力ソースの切り替え |
| **Zone Feature** | Direct、Pure Direct、Enhancer、3D Surround、Clear Voice、Bass Extension をオン・オフ・トグル |
| **Sleep** | スリープタイマーの設定（オフ、30、60、90、120 分） |
| **Sound Program** | サウンドプログラムの選択 |
| **Scene** | シーンの呼び出し |
| **Sound Adjust** | バランス、ダイアログレベル・リフト、サブウーファー音量、低音・高音、イコライザー（Low / Mid / High）を1段階ずつ上げ下げ |
| **Sound Mode** | トーンコントロール、イコライザーのモードを選択。低音・高音・イコライザーの値は、モードが `manual` のときのみ有効 |
| **Playback** | Net/USB・CD の再生、一時停止、再生/一時停止、停止、前の曲、次の曲、巻き戻し・早送り（押している間）、リピート、シャッフル、CD トレイ |
| **Tuner** | バンド切替（AM / FM / DAB）、周波数の上下・シーク、プリセットの前後 |
| **Preset** | Tuner・Net/USB のプリセットをゾーンで呼び出し（ゾーンの入力も切り替わります） |

マルチゾーン対応（main、zone2、zone3 など）。

ボタンには、アンプの現在の状態（電源、音量、入力、再生状態、受信中の局など）が表示されます。プラグインは YXC のイベント通知を UDP ポート **41100** で受信するため、アンプからこのポートへパケットを届けられる必要があります。

## 動作要件

- Elgato Stream Deck ソフトウェア **7.1** 以降
- macOS **12** 以降 / Windows **10** 以降
- ローカルネットワーク上にYXC対応のYamaha AVアンプ

## インストール

```bash
git clone https://github.com/hsrmy/yamaha-extended-control.git
cd yamaha-extended-control
npm install
npm run build
```

生成された `.streamDeckPlugin` ファイルをダブルクリックすると、Stream Deck ソフトウェアが自動的にインストールします。

## 設定

Stream Deckカテゴリのプラグインアイコンから **グローバル設定** を開き、以下を入力してください：

| 項目 | 説明 | デフォルト |
|------|------|-----------|
| IPアドレス | Yamaha アンプのローカル IP アドレス | — |
| ポート | YXC API の HTTP ポート | `80` |

各アクションボタンには **ゾーン** と **アクション種別** の個別設定があり、デバイスから自動取得されます。

## 開発

### 前提条件

- Node.js 24
- Elgato Stream Deck CLI（`@elgato/cli`）

### セットアップ

```bash
npm install
```

### ビルド

```bash
npm run build
```

### ウォッチビルド（プラグイン自動リロード）

```bash
npm run watch
```

Rollup が `src/` 以下の TypeScript をコンパイルし、`xyz.emradc.yamaha-extended-control.sdPlugin/bin/` へ出力します。

### テスト

```bash
npm test                # Jest のテストを実行
npm run test:coverage   # カバレッジレポート付きで実行（coverage/ に出力）
npm run typecheck       # ソースとテストの型チェック
```

テストは Stream Deck やアンプがなくても動きます。`@elgato/streamdeck` は `test/__mocks__/` のモックに置き換わり、`fetch` と UDP ソケットも偽物に差し替えています。Jest は SWC でテストを変換するだけで型はチェックしないので、`npm run typecheck` も合わせて実行してください。

## プロジェクト構成

```
src/
├── plugin.ts              # エントリポイント、全アクションを登録
├── actions/               # Stream Deck のアクション
│   ├── base.ts            # DeviceAction / ZoneAction：ボタンの状態表示とプロパティインスペクターの選択肢
│   ├── power.ts           # 電源アクション
│   ├── volume.ts          # 音量・ミュートアクション
│   ├── input.ts           # 入力切替アクション
│   ├── zone-feature.ts    # Direct / Enhancer など、オン・オフ・トグル
│   ├── sleep.ts           # スリープタイマーアクション
│   ├── sound-program.ts   # サウンドプログラムアクション
│   ├── scene.ts           # シーンアクション
│   ├── sound-adjust.ts    # バランス・ダイアログ・サブウーファー・トーン・イコライザーの1段階調整
│   ├── sound-mode.ts      # トーンコントロール・イコライザーのモード切替
│   ├── playback.ts        # Net/USB・CD の再生操作
│   ├── tuner.ts           # チューナーのバンド・選局・プリセット切替
│   └── preset.ts          # Tuner・Net/USB のプリセット呼び出し
├── yxc/                   # アンプとの通信
│   ├── client.ts          # HTTPクライアント、機能情報（ゾーン、入力、ソース、シーン、プリセット、サウンドプログラム）
│   ├── command.ts         # 操作コマンドを送信し、OK / Alert を表示
│   ├── events.ts          # YXC イベント通知を受信（UDP 41100）し、購読を維持
│   └── state.ts           # ゾーンと再生ソースの最新状態を保持
├── libs/
│   ├── display.ts         # ボタンにゾーン・ソースの状態を表示
│   └── common.ts          # ユーティリティ関数（選択肢の生成、イベント名の取得）
├── types/                 # TypeScript 型定義
└── ui/                    # プロパティインスペクター HTML/TS
```

## ライセンス

MIT
