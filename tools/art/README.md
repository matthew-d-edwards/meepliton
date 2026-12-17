# Example art

Generators for the pictures the example games ship with. Every picture is drawn here (SVG in an HTML page, photographed
with headless Chromium), so it is original and can be regenerated.

```bash
npm install --no-save playwright        # once; or have `playwright` resolvable (NODE_PATH) with Chromium installed
node tools/art/crazy-eights.cjs         # -> src/Meepliton.Engine/Examples/art/crazy-eights/{deck,back}.png
node tools/art/hedgerows.cjs
node tools/art/ridge-lines.cjs
node tools/art/honeycomb-hollow.cjs
node tools/art/all.cjs                  # all of them
```

Output goes to `src/Meepliton.Engine/Examples/art/<gameId>/<name>.<ext>`. The file name (without the extension) is the asset
name in that example's `assets` list; the API seeder stores each file as that example's art and rewrites the manifest ids.
The generated files are committed, so running the generators is only needed to change the art.
