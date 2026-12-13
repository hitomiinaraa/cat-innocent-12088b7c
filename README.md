# One Image: The Cat Is Innocent

[![make.fun · u-ikancesi-one-image-the-cat-is-innocent-12088b7c](https://make.fun/badge/u-ikancesi-one-image-the-cat-is-innocent-12088b7c.svg)](https://make.fun/bounty/u-ikancesi-one-image-the-cat-is-innocent-12088b7c?utm_source=github&utm_medium=readme&utm_campaign=u-ikancesi-one-image-the-cat-is-innocent-12088b7c)
[![rank](https://make.fun/badge/u-ikancesi-one-image-the-cat-is-innocent-12088b7c/hitomiinaraa/cat-innocent-12088b7c/rank.svg)](https://make.fun/bounty/u-ikancesi-one-image-the-cat-is-innocent-12088b7c/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-ikancesi-one-image-the-cat-is-innocent-12088b7c)
[![reward](https://make.fun/badge/u-ikancesi-one-image-the-cat-is-innocent-12088b7c/hitomiinaraa/cat-innocent-12088b7c/reward.svg)](https://make.fun/bounty/u-ikancesi-one-image-the-cat-is-innocent-12088b7c?utm_source=github&utm_medium=readme&utm_campaign=u-ikancesi-one-image-the-cat-is-innocent-12088b7c)

Bounty: https://make.fun/bounty/u-ikancesi-one-image-the-cat-is-innocent-12088b7c

A plump orange tabby sits primly with closed eyes and one paw pressed to
its chest, the very picture of innocence. The red pawprints curving
across the floorboards from the spilled paint can tell a different story,
and so does the paw it forgot to wash.

The picture is painted by a small hand-rolled rasterizer in `main.ts`:
ellipses, polygons, and thick strokes on a supersampled canvas, encoded
as PNG with nothing but Node builtins. Every coordinate is fixed, so the
output is byte-for-byte the same on each run.

## Run it

```
node main.ts
```

This writes a 1024x1024 PNG to `/output/entry.png`.
