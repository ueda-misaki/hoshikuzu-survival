# 指示 20: 演出素材6点の GPT 生成（品質ループ第4回 / Issue #9）

リポジトリの PLAN.md (v5) / SCHEMA.md（「演出 (v5)」節）/ AGENTS.md を先に読むこと。
範囲は画像生成6点と assets/ への配置（透過化・WebP化を含む）だけ。**index.html は変更しない。**

## 生成ルール（第1〜3回と同一）
- 画像生成は Codex 組み込み imagegen で1枚ずつ。失敗したら同一指示で再試行し、
  勝手に別手法・別生成器へ替えない。
- 原画はセッションフォルダに残し、コピーを assets/src/ に下記ファイル名で置く
  （SHA-256 一致を確認して報告に書く）。
- 背景は完全一様な不透明マゼンタ (#FF00FF)。色距離キーイング＋デスピルで透過化し
  WebP 化する。被写体の連結成分は全て保持し、背景マゼンタのみ除去する。

## 共通スタイルアンカー（全プロンプトに毎回含める、第1回と同一）
"Cute flat Japanese game illustration, thick clean outlines in dark ink brown (#3a2f2a),
soft palette: cream #f7f0e1, muted pink #d98a9e, sage green #9caf88, star gold #d9a441.
Simple bold shapes, readable when shrunk to 48 pixels. No text, no letters, no watermark."
加えてキャラクター系は、既存の assets/src/player.png / assets/src/enemy-slime.png と
**同一キャラクター・同一画風**であることをプロンプトで明示する
（「the exact same character as the reference design」相当の文言を含める）。

## 生成リスト（6点）
1. assets/src/player-pose2.png → assets/player-pose2.webp
   プレイヤー（星型せんべいマスコット、くすみピンクのリボン）の第2ポーズ。
   がんばり顔（眉を寄せた決意の表情）で武器を振りかぶる/構えるポーズ。
   体の形・色・リボンは assets/src/player.png と同一に。
2. assets/src/enemy-slime-pose2.png → assets/enemy-slime-pose2.webp
   焦げスライムの第2ポーズ。横に広がってつぶれた形（縦 0.7 倍相当）、顔は同一に。
3. assets/src/fx-note.png → assets/fx-note.webp
   小さな金色〜ピンクの音符（八分音符）1つ。マリンバの弾のトレイル用。
   小さく表示しても音符と読めること。キャラクターは入れない。
4. assets/src/face-normal.png → assets/face-normal.webp
   美咲の表情アイコン（通常）: 若い女性のちびキャラ顔アイコン。短い黒髪ボブ、
   大きな濃茶の目、口元左下のほくろ、色控えめな花柄キャミソールワンピースの肩口まで。
   穏やかな笑顔。円形アイコンとして使えるよう顔を中央に大きく。
5. assets/src/face-damage.png → assets/face-damage.webp
   同一キャラクターの被弾顔: 目をぎゅっと閉じ、口をへの字にした「いたっ」顔。
6. assets/src/face-happy.png → assets/face-happy.webp
   同一キャラクターの歓喜顔: 目を細めた満面の笑み、頬にピンクの赤み強め。

- 各 WebP は 40KB 以下を目標にする（超えたら寸法を落として再変換する）。
  表情アイコンは表示サイズが小さい（約40px）ので寸法は 256px 四方程度でよい。
- 目視確認: 48px に縮小しても読めるか、マゼンタの縁残りがないか、
  キャラクターの同一性（別人化していないか）を報告に書く。

## 報告に含めること
- 使った生成プロンプト全文（素材ごと）
- 原画の保存先と SHA-256 一致の確認結果、原画バイト数
- 透過化の方法、最終 WebP のバイト数と寸法
- 目視確認の所見（同一性・可読性・マゼンタ残り）。別人化があれば正直に書くこと
- コードは一切変更していないことの明言
