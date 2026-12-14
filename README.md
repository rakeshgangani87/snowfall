# Snowfall.js

Canvas snowfall with procedurally generated six-fold crystals. No dependencies, no CSS.

## Use

```html
<script src="snowfall.js"></script>
<script>
  const snow = new Snowfall();                                    // whole page
  const hero = new Snowfall('#hero', { clickToGrow: true });      // one element
</script>
```

Bundlers: `import './snowfall.js'` then use `window.Snowfall`. CommonJS: `const Snowfall = require('./snowfall.js')`.
Create instances in the browser only (after the target exists).

The canvas ignores pointer events, so links and buttons underneath keep working.

## Options

| Option | Default | Meaning |
|---|---|---|
| `density` | `1` | Flake count multiplier |
| `maxFlakes` | `500` | Upper limit on flakes |
| `speed` | `1` | Fall speed multiplier |
| `wind` | `0.3` | Starting wind (negative = left) |
| `color` / `glow` | `#f2f9ff` / `#9fd4ff` | Flake and glow colour |
| `accumulate` | `true` | Pile snow at the bottom |
| `maxPile` | `0.22` | Max pile height (fraction of target) |
| `pileColors` | `['#ffffff', '#a9c4e8']` | Pile gradient, top to bottom |
| `followPointer` | `true` | Pointer steers the wind |
| `clickToGrow` | `false` | Click drops a large crystal |
| `shakeKey` | `null` | Key code that clears the pile, e.g. `'Space'` |
| `zIndex` | `9999` | Stacking order for full-page snow |
| `respectReducedMotion` | `true` | Fewer flakes for reduced-motion users |

For a full-page overlay on a real site, `accumulate: false` keeps the pile from covering content.

## Methods

`start()`, `stop()`, `setWind(n)`, `grow(x, y)`, `shake()`, `destroy()`.
`followPointer` overrides `setWind` on pointer movement; turn it off to control wind yourself.

## Author

Rakesh Gangani
