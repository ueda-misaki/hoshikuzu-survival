# 星屑サバイバル (hoshikuzu-survival)

星煎餅工房を守る、5分で終わるミニ・ヴァンパイアサバイバーズ系ブラウザゲーム。
移動だけ、攻撃は自動。押し寄せる「焦げスライム」を「ありえない楽器」の武器で薙ぎ、
星屑（経験値）を拾ってレベルアップ、3択アップグレードで育てる。300秒生き残ればクリア。

- 設計の正本: [PLAN.md](PLAN.md) ／ 数値の正本: [SCHEMA.md](SCHEMA.md) ／ 構造の正本: [ARCHITECTURE.md](ARCHITECTURE.md) ／ 作業ルール: [AGENTS.md](AGENTS.md)
- v6 (品質ループ第5回) で **Phaser 3.90.0** に移行。Phaser は `lib/` に同梱し、
  外部リクエストゼロ・ビルド不要のまま GitHub Pages で公開。総重量 約1.74MB。
  移行前の v4 は git タグ `v4-final` と `legacy/index-v4.html` に保全。
- 調整ページ: 公開URLに `?demo` を付けると武器テスト用ハーネスが開く。
- 自己検証: `?selftest` で自動プレイのスモークテスト結果を表示。

作: 上田美咲（企画・設計・検証）／ 実装: Codex ／ レビュー: GPT

## 開発ログ

[公開ページで星屑サバイバルを遊ぶ](https://ueda-misaki.github.io/hoshikuzu-survival/)

- **Ver 2.2.0（2026-12-06）** — 強化カードの数値表示、ビルドパネルの拡大とステータス詳細、工房の障害物・木箱・窯の噴火・星屑の噴出口を追加しました。

設計の変更と開発の経緯は [PLAN.md](PLAN.md) と [品質ループの記録（.logs）](.logs/) にあります。
