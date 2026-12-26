# The opening film

The film was rendered once with blank screens. The pages go in afterwards, so it can keep up with the site without rendering anything.

## After changing the site

```sh
npm run opening
```

It photographs the five sides of the cube, puts them into the film, and remakes the live cube's small pictures: the glow behind the text, the puzzle's stickers and the little cube on the ring. It takes a few minutes on the Mac and needs `uv`, `ffmpeg` and Chrome. `compose.py` also turns down what the glass reflects, so the ring never glares over the text.

`npm run opening -- --pictures` skips the film and takes under a minute. It also runs on the Oven, which has no graphics card and needs a good ten minutes.

Sound is in `sound.py` and the color grade is in `grade.py`. Both can change without rendering.

## When it does need rendering

Only when something solid changes: which panes a page has or their sizes, the kitchen, Pepper, the camera, or the cube itself. `npm run opening` stops and says so if the panes have moved.

The big files are not in Git. They live in `~/Developer/hewillcook-film` (or `FILM_DIR`):

| File | What it is |
| --- | --- |
| `frames/` | The film with blank screens, and a mask of where they show |
| `quads.npz` | Where every pane sits in every frame |
| `counter.exr` | The counter before the net lands on it |
| `boom.blend`, `dog3d.npz`, `pose*.f32`, `face*.png` | The scene |

To render again, copy `film/scene/*.py` next to those files. `band.png`, the band on Pepper's helmet, is only needed from the blast on: any small picture will do for the frames before it. Then, from that folder:

```sh
cook grill run --name "Portfolio opening: pane positions" blender -b boom.blend -P blank.py -- quads
cook grill run --name "Portfolio opening: blank screens, full quality" blender -b boom.blend -P blank.py -- 0-411 1 128 frames
```

The frames before the blast (0 to 191) can be rendered alone, because its light hides the join. That is how the counter got its planks.

If the counter itself changed, also render the empty one with `-P bare.py -- 0 1 128 bare` and save it as `counter.exr`.

The first takes a few minutes, the second about an hour and a half. Then run `slim.py` on the frames to save space. If the panes moved, change `PG` in `boom.py` first, build `boom.blend` again, and update `scene/panes.json`.

| Script | What it does |
| --- | --- |
| `boom.py` | Builds the explosion from the kitchen, and holds the render settings |
| `dogfilm.py` | Adds Pepper |
| `counter.py` | The start: the net folds on the counter |
| `bare.py` | That counter with nothing on it |
| `blank.py` | The version with blank screens |
