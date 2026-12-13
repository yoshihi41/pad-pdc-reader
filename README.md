# PDCリーダー

PDC（パズドラダメージ計算）の編成画像を読み取るWebツールです。サーバー不要、解析はすべて端末内で行います。

## できること
- QRコードから、アシストの図鑑番号を取り出してスペース区切りでコピー（マルチ・3YはA/B/Cごと）
- 画像は最大5枚まで読み込み、タブで切り替え
- 編成下のテキストを文字認識（OCR）してまとめてコピー
- 読み取ったキャラの詳細確認と、名前・図鑑番号で引ける図鑑
- 図鑑はコラボ・季節イベント・シリーズの複数選択で絞り込み可能
- モンスター（本体は全員）の図鑑番号もチームごとにコピー（コピーする番号の重複は1つにまとめる）
- チームごとの最大火力（カンスト理論値）。スキル・潜在覚醒の上限アップを反映
- キャラ詳細に進化ツリー（進化の種類・武器・最終形態を表示）
- 画像はファイル選択のほか、コピーした画像の貼り付け（ボタン、PCはCtrl+Vも可）やドラッグ＆ドロップでも読み込み可能
- 変身後のキャラは、ゲーム内の図鑑で表示できる変身前の番号に置き換えてコピー

## 公開方法
GitHub の Settings → Pages → 「Deploy from a branch」で `main` / `(root)` を選びます。

## 図鑑データ
`data/cards.json` は GitHub Actions（`.github/workflows/update-data.yml`）が毎日更新します。
手動更新: `node tools/build-data.mjs`

## テスト
`node --test`

## クレジット
- モンスターデータ・アイコン画像: [Mapaler/PADDashFormation](https://github.com/Mapaler/PADDashFormation)（アイコンは同サイトから表示）
- 文字認識: [PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR) PP-OCRv5 (Apache-2.0)、ONNX Runtime Web (MIT)
- QRコード: zxing-wasm (MIT)
- 非公式のファンツールです。ゲーム内の画像・データの権利はガンホー・オンライン・エンターテイメント社に帰属します。
