2026-12-05: 第1回Codex実行は53分でSIGTERM・成果物なし。第2回で ?demo ハーネス先行に分割したら約7分で完了。以後のCodex実行は段階分割＋ログファイル出力にする。
2026-12-05: GPT (gpt-6.2-sol) 独立レビュー実施。全ファイル渡し。指摘8件は全て実ファイルで照合し実在と判定（バンドル不足由来は0件）。Codex へ修正を戻す。
2026-12-05: GPT修正（Codex第4回）完了→実ブラウザ再検証合格→Pages公開・バイト一致確認・作品索引追加まで完了。
2026-12-05: Issue #5 (iPhoneタップで NotFoundError → フリーズ) 修正。第5回Codexは read-only sandbox で patch 拒否 → 同一指示のまま workspace-write で再実行 (第6回) し適用。GPT (gpt-6.2-sol) レビューの実在指摘1件 (pointer残留) を第7回で追加修正。実ブラウザ回帰14項目 ALL PASS、?selftest / ?demo 無回帰。詳細は .logs/verification-fix-2026-12-05.md と .logs/gpt-review-fix-2026-12-05.md。
2026-12-05: 品質ループ第2回 (Issue #7)。run13=新規素材3点の GPT 生成+WebP化、run14=v3コンテンツ実装、run15=GPTレビュー Minor 4件+テスト強化の修正。GPT (gpt-6.2-sol) 独立レビュー実施 (41,214 tokens): Major 0、Minor 4件は全て実在を確認し修正、テスト不足2件も追加。実ブラウザ回帰 37項目 ALL PASS、?selftest 6シードで不変条件13件 全合格。詳細は .logs/quality-loop-2.md。
