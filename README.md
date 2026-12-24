# Model Helper Luma

Luma is a browser-based 3D reference studio for artists. Pose a figure, inspect named muscle structures, study head planes and expressions, or build a lighting setup. Then export a still to draw from.

**[Open Luma](https://3dhelperluma.vercel.app/)** · Requires a browser with WebGL enabled.

[Pose](#1-pose-and-frame-a-figure) · [Muscle Study](#2-turn-on-muscles-and-identify-a-structure) · [Lights](#3-use-a-lighting-preset-then-tweak-it) · [Head studies](#4-study-the-head) · [Cloth Lab](#5-study-clothing-in-cloth-lab) · [Perspective](#6-set-up-a-perspective-study) · [Export](#7-export-a-drawing-reference)

The red numbers in the screenshots match the steps below. The screenshots are from the live app; the arrows are annotations.

## 1. Pose and frame a figure

![Luma’s Pose workspace, with arrows pointing to Pose, the section menu, Rotate model, and View](docs/images/01-pose-workspace.jpg)

1. **Pose** opens the figure controls. Choose **Female**, **Male**, **Hand**, or **Foot** under **Subject**. On a figure, select a joint or use a rig handle, then choose **Move** or **Rotate** and refine the result with the joint sliders. Drag empty canvas space to orbit rather than changing the pose.
2. **The panel title** is the section shortcut when a chevron appears next to it. You can also expand headings directly in the panel. **Mirror pose** swaps the pose left to right without moving the camera. Use **Save pose** to name a pose and reopen it later in the same browser.
3. **Rotate model** turns the entire subject around the X, Y, or Z axis. Unlike a joint control, it doesn’t change the pose itself; unlike **View**, it moves the model rather than the camera.
4. **View** changes how you look at the scene. Use a straight-on view to compare proportions or a three-quarter view to see how forms overlap. **Undo** reverses the last pose change.

## 2. Turn on muscles and identify a structure

![Muscle Study on the figure, with arrows pointing to the Muscles toggle, a colored muscle, its name label, and the named-structure list](docs/images/02-muscle-study.jpg)

1. In **Pose**, expand **Anatomy**, then click **Muscles**. Wait for the colored structures to load.
2. Click or tap directly on a **colored structure** on the figure. If two areas overlap, orbit the camera or zoom in to separate them in your view. Drag empty canvas space to orbit; use a joint handle when you want to pose the figure.
3. Read the **name label** on the canvas. The screenshot shows **Left Anterior deltoid** selected. The selected structure is highlighted and a leader line connects the label to it. Orbiting a little can help you see where the form sits relative to its neighbors.
4. Open **Choose a structure by name** if the area is hard to hit. Choose a visible structure from the list to highlight it without having to click the mesh. On supported views, **Zoom to right shin** is available for a closer look.

**Tip:** Start from **Reset pose** when comparing regions. Some shapes are verified at Rest but not for every joint angle; a structure can hide when its fit isn’t verified. Luma is a drawing reference, not a complete medical atlas.

## 3. Use a lighting preset, then tweak it

![Lights panel with arrows pointing to Lights, the Golden Hour preset, and Add light](docs/images/03-lighting-presets.jpg)

1. Open **Lights** to see the preset gallery and the individual light sources in your scene.
2. Choose an **editable lighting preset**. Try **Overcast** for soft transitions, **Hard Window** for crisp cast shadows, **Rembrandt** to study the cheek’s light triangle, or **Split** to see one side lit and the other in shadow. **Moonlight** and **Firelight** are useful for comparing cool and warm edge lighting. **Golden Hour**, shown here, gives you warm, low-angle light.
3. **Add light** adds an individual source to the current setup, up to **12 lights**. The preset buttons set up a scene; they don’t represent individual light slots. Select a numbered source to change its type, color, intensity, or direction. Drag its numbered handle on the canvas to aim it; turn a source off to see what it contributes without removing it.

## 4. Study the head

![Asaro Head with arrows pointing to Detailed, a three-quarter view, and Plane edges](docs/images/04-asaro-head.jpg)

1. In **Asaro Head**, choose **Simplified** for a head with simpler planes on one side and more detail on the other, or **Detailed** for detailed planes on both sides.
2. Use **Three-quarter**, **Profile**, or another view to compare how the forehead, cheek, and jaw planes turn.
3. Toggle **Plane edges** when you want to see the boundaries explicitly. Turn them off to practice reading the planes from light and shadow alone.

![Expression panel with arrows pointing to the Expression tool, Intensity, and Bold](docs/images/05-expression.jpg)

1. Open **Expression** and choose the Clay or Human head style.
2. Pick an expression from the grid and adjust **Intensity** to see how the same expression changes as it gets stronger.
3. **Soft**, **Natural**, **Bold**, and **Extreme** are intensity shortcuts. Try Natural first, then Bold, and watch which forms change around the eyes and mouth.

## 5. Study clothing in Cloth Lab

1. Open **Cloth Lab** from the workspace dock. It replaces Drapery Studio.
2. Choose **Tops** (shirt, coat, down jacket) or **Bottoms** (pleated skirt, long skirt, trousers), then adjust the pose, garment, lighting, wind and fabric. Drag fabric to study how it drapes and settles.
3. Choose **Back to Luma** to return to the same figure and pose. Cloth Lab uses its own reference mannequins and saved cloth poses; the main Luma scene remains mounted.

Live cloth simulation requires WebGL2 and WebGPU in a secure browser context. Cloth Lab adapts [HandRef](https://github.com/moayuisuda/handref) under Apache 2.0; the lower-body mesh is derived from MakeHuman CC0 assets. See [license and acknowledgments](dist/cloth-lab/credits/ATTRIBUTION.txt) and the [reproducible Cloth Lab source](cloth-lab-source/).

## 6. Set up a perspective study

![Perspective panel showing scene controls, floor guides, and the object picker](docs/images/07-perspective.jpg)

1. Open **Perspective**. In **Perspective floor**, toggle **Grid** for ground spacing, **Horizon** for eye level, or **Perspective** for convergence guides.
2. In **Scene**, use **Hide model** when you want to focus on the guides or objects. Under **Objects**, pick a category and a prop, then choose **Add object**. A bench can help you compare the figure’s scale and orientation against something familiar.

## 7. Export a drawing reference

![Export PNG dialog with arrows pointing to the preview dialog and Download PNG](docs/images/08-export.jpg)

1. Click **Export** in the top bar and check the image in the **Export PNG** dialog. If the angle or lighting needs work, close the dialog and adjust the scene first.
2. Choose **Download PNG**. On mobile, the dialog also offers the option to press and hold the preview image to save it.

## Pick a study to try

- **Anatomy:** Choose a front or three-quarter view of the figure at Rest. Name three structures by tapping them, then find those same names in the structure list.
- **Light and form:** Keep the camera and pose fixed while switching from Overcast to Hard Window. Compare the edge of the shadow and what happens to the unlit side.
- **Head planes:** Pick the same angle in Simplified and Detailed, then turn the plane edges on and off. Sketch which planes look lighter before checking the edges again.

## More ways to study

- **Studio:** Pick a subject or primitive shape, adjust its surface and environment, and set the camera for a form or lighting exercise.
- **Reference photos:** Use **Import photo** in Pose to compare a reference against the 3D figure. Saved poses and browser-local imports don’t sync between browsers.

## Run locally

Clone or download the repository, then run this from its root:

```sh
python -m http.server 8000 --directory dist
```

Open [localhost:8000](http://localhost:8000). On Windows, use `py` instead of `python` if needed. You can also serve the folder with VS Code Live Server and open `dist/`. No npm install or build is needed to serve the checked-in app. Use an HTTP server rather than opening the HTML file directly so model assets and JavaScript modules load correctly.

The app lives in [`dist/`](dist/), which is also the [Vercel output directory](vercel.json). The screenshots in this README are documentation assets and are not part of the app bundle.

## Credits

See the bundled notices for [Three.js](dist/THREE-LICENSE.txt), [Asaro Head](dist/asaro-credit.txt), [expression assets](dist/expression-credits.txt), [anatomy references](dist/muscle-sources.txt), and the [studio environment](dist/ENVIRONMENT.txt). Individual assets retain the terms in their respective notices.
