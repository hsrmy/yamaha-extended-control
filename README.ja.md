# Yamaha Extended Control プラグイン（Stream Deck用）

[![CI](https://github.com/hsrmy/yamaha-extended-control/actions/workflows/ci.yml/badge.svg)](https://github.com/hsrmy/yamaha-extended-control/actions/workflows/ci.yml)

Yamaha AVアンプを Yamaha Extended Control (YXC) API 経由で操作する [Stream Deck](https://www.elgato.com/stream-deck) プラグインです。

> English version: [README.md](README.md)

---

## 機能

| アクション | 説明 |
|-----------|------|
| **Power** | 電源のオン・オフ・トグル |
| **Volume** | 音量の上げ下げ。1回の幅は、本体の最小幅か、その 2・5・10 倍から選べます |
| **Volume Set** | 音量を dB または表示値で指定（例: -30.5 dB） |
| **Mute** | ミュートのオン・オフ・トグル |
| **Input** | 入力ソースの切り替え。Net/USB 系の入力で自動再生しないようにもできます（API 1.12 以降） |
| **Zone Feature** | Direct、Pure Direct、Enhancer、3D Surround、Clear Voice、Bass Extension、Extra Bass、Adaptive DRC、画面表示をオン・オフ・トグル。選択肢には機種が対応している機能だけを表示 |
| **Sleep** | スリープタイマーの設定（オフ、30、60、90、120 分） |
| **Sound Program** | サウンドプログラムの選択 |
| **Scene** | シーンの呼び出し |
| **Sound Adjust** | バランス、ダイアログレベル・リフト、サブウーファー音量、低音・高音、イコライザー（Low / Mid / High）を1段階ずつ上げ下げ |
| **Sound Mode** | トーンコントロール・イコライザーのモード、オーディオセレクト (入力信号)、サラウンドデコーダーの種類、MusicCast Link の設定 (Link Control と Audio Delay) を選択。低音・高音・イコライザーの値は、モードが `manual` のときのみ有効 |
| **Playback** | Net/USB・CD の再生、一時停止、再生/一時停止、停止、前の曲、次の曲、巻き戻し・早送り（押している間）、リピート・シャッフル（トグルまたはモード指定）、CD トレイ |
| **Tuner** | バンド切替（AM / FM / DAB）、周波数の上下・シーク、周波数の直接指定 (FM は MHz で 82.5、AM は kHz で 594 のように入力)、プリセットの前後、DAB サービスの前後 |
| **Preset** | Tuner・Net/USB のプリセットをゾーンで呼び出し（ゾーンの入力も切り替わります）、または再生中の内容をプリセットに登録。ボタンとプリセットの選択肢に、プリセット名（局名・項目名・周波数）を表示 |
| **Remote** | リモコンのカーソル・メニューキーを押す（上下、決定、戻る、トップメニューなど） |
| **System Setting** | Speaker A / B、HDMI OUT 1〜3、パーティーモード、Zone B 音量連動、オートパワースタンバイ、オートプレイ、リモコン受光部をオン・オフ・トグル |
| **Dimmer** | 本体表示の明るさを設定（Auto を含む） |
| **Speaker Pattern** | 保存済みのスピーカー設定パターンに切り替え |
| **Signal Info** | ゾーンに入力されている音声信号の形式とサンプリング周波数を表示 (例:「DD+ / 48 kHz」。長い形式名は、ボタンに収まるように略して表示)。アナログ入力や AirPlay のようにデジタル信号がない入力では「-」を表示。ボタンを押すと読み直す |

マルチゾーン対応 (main、zone2、zone3 など)。

### ボタンの表示

- ボタンには、アンプの現在の状態 (電源、音量、入力、再生状態、受信中の局など) が表示されます。
- Power、Mute、Zone Feature、System Setting のボタンは、オンのときは明るい画像、オフのときは暗い画像に切り替わります。どちらの画像も Stream Deck 側で状態ごとに差し替えられます。
- ボタンの表示をアンプの状態に連動させたくないときは、ボタンの設定画面で **Don't show the device state** にチェックを入れてください。自分で付けたタイトルを使えるようになり、オンとオフの画像があるボタンは **Image (state not shown)** で選んだ方の画像を常に表示します (初期値はオン)。
- 設定画面のゾーン・入力・サウンドプログラムの選択肢と、Input・Sound Program のボタンには、アンプで付けた名前 (「Living Room」「BD Player」など) を表示します。
- プラグインは YXC のイベント通知を UDP ポート **41100** で受信するので、リモコンや他のアプリで操作したときもボタンの表示が追従します。アンプからこのポートへパケットを届けられる必要があります。

### 設定画面

- 選択肢には、アンプにあるものだけを出します。機種が対応していない機能などは出ません。
- 1つもない場合は「Not available on this device」と表示します。
- アンプが応答しない場合は「Could not reach the device」と表示します。IP アドレスやポートを変更すると、一覧を読み込み直します。

### チェックマークが出ても何も変わらないとき

チェックマークは、アンプがコマンドを受け付けたことを示します。ただし、アンプは受け付けても何も変えないことがあります。たとえば次のような場合です。

- Pure Direct がオンの間は、Enhancer が変わらない
- HDMI 入力では、画面表示の設定が効かない
- Net Radio は一時停止できない
- 何も再生していないときにプリセットを登録しても、何も保存されない
- zone2 が Zone B のとき、スピーカーを割り当てていないと電源が入らない

このようなときは、アンプの今のモードや入力を確認してください。

### AirPlay

- 早送りと巻き戻しは効きません。
- アンプがリピートとシャッフルの状態を返さないので、そのボタンには状態の代わりに「-」を表示します。
- 切り替えの Repeat と Shuffle は使えます。Repeat One や Shuffle Off のようにモードを指定するキーは、アンプに拒否されます。

## 動作要件

- Elgato Stream Deck ソフトウェア **7.1** 以降
- macOS **12** 以降 / Windows **10** 以降
- ローカルネットワーク上にYXC対応のYamaha AVアンプ

動作を確認した環境:

- Stream Deck MK.2、Stream Deck ソフトウェア 8.0.0 (24582)
- Yamaha RX-V4A、ファームウェア 1.80

実機でまだ確認していないもの:

- zone2 (RX-V4A では Zone B で、スピーカーを割り当てていなかった)
- AM の自動選局 (AM アンテナなし)
- USB と CD の再生
- RX-V4A にない機能 (DAB、Dimmer、Speaker Pattern、zone2 以外のゾーンなど)

## インストール

[GitHub の最新リリース](https://github.com/hsrmy/yamaha-extended-control/releases/latest)から `xyz.emradc.yamaha-extended-control.streamDeckPlugin` をダウンロードし、ダブルクリックしてください。Stream Deck ソフトウェアが自動的にインストールします。

ソースからビルドする場合:

```bash
git clone https://github.com/hsrmy/yamaha-extended-control.git
cd yamaha-extended-control
npm install
npm run build
npm run package   # dist/xyz.emradc.yamaha-extended-control.streamDeckPlugin を作成
```

## 設定

このプラグインのアクションをどれか1つキーに配置し、そのキーの設定画面で以下を入力してください。値はすべてのキーで共通なので、入力は1回だけで済みます。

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

Rollup が `src/` 以下の TypeScript をコンパイルし、`xyz.emradc.yamaha-extended-control.sdPlugin/bin/` へ出力します。あわせて `src/ui/` のプロパティインスペクターを `xyz.emradc.yamaha-extended-control.sdPlugin/ui/` に生成します。その際、`<!-- @include _name.html -->` の行を共通部品（`_` で始まるファイル）の中身に置き換えます。

### テスト

```bash
npm test                # Jest のテストを実行
npm run test:coverage   # カバレッジレポート付きで実行（coverage/ に出力）
npm run typecheck       # ソースとテストの型チェック
npm run lint            # ESLint (typescript-eslint) でチェック
npm run format          # Prettier で整形 (npm run format:check はチェックのみ)
```

テストは Stream Deck やアンプがなくても動きます。`@elgato/streamdeck` は `test/__mocks__/` のモックに置き換わり、`fetch` と UDP ソケットも偽物に差し替えています。Jest は SWC でテストを変換するだけで型はチェックしないので、`npm run typecheck` も合わせて実行してください。

`main` への push とプルリクエストのたびに、GitHub Actions（`.github/workflows/ci.yml`）が型チェック、テスト、ビルド、`streamdeck validate` を実行します。`src/ui/` を変更したのに、生成した `xyz.emradc.yamaha-extended-control.sdPlugin/ui/` のページをコミットし忘れた場合も失敗します。

Dependabot（`.github/dependabot.yml`）が毎週、npm パッケージと GitHub Actions のバージョンを確認し、更新があればプルリクエストを作ります。そのプルリクエストは CI がテストします。npm のマイナー・パッチ更新は、1つのプルリクエストにまとめられます。

### リリース

1. `xyz.emradc.yamaha-extended-control.sdPlugin/manifest.json` の `Version` を上げ（例: `0.6.0.0`）、`main` にマージします。
2. そのコミットに `v` + 同じバージョンのタグを付けて push します。

   ```bash
   git tag v0.6.0.0
   git push origin v0.6.0.0
   ```

すると GitHub Actions（`.github/workflows/release.yml`）がチェックを実行し、プラグインをパッケージにして、`.streamDeckPlugin` を添付した GitHub リリースを公開します。タグとマニフェストのバージョンが一致しない場合は、そこで止まります。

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
│   ├── preset.ts          # Tuner・Net/USB のプリセット呼び出し・登録
│   ├── volume-set.ts      # 音量の値指定
│   ├── remote.ts          # リモコンのカーソル・メニューキー
│   ├── system-setting.ts  # 本体全体のオン・オフ設定（スピーカー、HDMI 出力など）
│   ├── dimmer.ts          # 本体表示の明るさ
│   ├── speaker-pattern.ts # スピーカー設定パターン
│   ├── signal-info.ts     # 入力音声信号のフォーマット表示
│   └── switch.ts          # オン・オフ・トグルの共通処理
├── yxc/                   # アンプとの通信
│   ├── client.ts          # HTTPクライアント、機能情報（ゾーン、入力、ソース、シーン、プリセット、サウンドプログラム）
│   ├── command.ts         # 操作コマンドを送信し、OK / Alert を表示
│   ├── events.ts          # YXC イベント通知を受信（UDP 41100）し、購読を維持
│   ├── refresh.ts         # アンプから現在の状態を読み取り、state.ts に反映
│   └── state.ts           # ゾーン・再生ソース・本体全体の最新状態を保持
├── libs/
│   ├── display.ts         # ボタンにゾーン・ソースの状態を表示
│   └── common.ts          # ユーティリティ関数（選択肢の生成、イベント名の取得）
├── types/                 # TypeScript 型定義
└── ui/                    # プロパティインスペクター。_ で始まるファイルは共通部品 (_connection.html：IP・ポート欄、_zone.html：ゾーン選択欄、_state-display.html：状態表示の設定、_fixed-image.html：状態を表示しないときの画像)
```

## ライセンス

MIT
