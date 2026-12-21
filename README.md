# Model Helper Luma

Luma is a browser-based 3D reference studio for artists. Pose a figure, set up lighting and a camera angle, then export a still to use alongside your drawing. It's designed for studying form, anatomy, and light without needing to set up a full 3D scene.

**[Open Luma](https://3dhelperluma.vercel.app/)** · A browser with WebGL enabled is required.

## What you can do

| Tool | What it’s for |
| --- | --- |
| **Pose** | Adjust joints, try quick poses, mirror a pose, and save poses in this browser. Saved poses and browser-local imports don’t sync between browsers. You can bring in a reference photo to compare against your pose. |
| **Muscle Study** | Explore available muscle labels and overlays on the figures. Coverage varies by model and pose; it’s a drawing aid, not a complete anatomy atlas. |
| **Asaro Head & Expression** | Study simplified facial planes or use the expression controls to explore facial forms. |
| **Lights & Studio** | Set up as many as 12 individually adjustable lights. Change the subject, surface, environment, and camera for different studies. |
| **Cloth & Perspective** | Explore clothing and folds, and use perspective controls to study the scene’s construction. |

## Quick start

1. Open **Studio** to choose a subject, then use **Pose** to adjust it.
2. Use **View** to change the camera angle. When available, the rotation icon in a panel header turns the model itself without moving the camera.
3. Open **Lights** to shape the scene. Select **Export** when you’re ready to save a PNG.

## Run locally

Clone the repository, or download and extract it, then run this from its root:

```sh
python -m http.server 8000 --directory dist
```

On Windows, use `py` if `python` is not recognized. Open [localhost:8000](http://localhost:8000). You can also serve the folder with VS Code Live Server and open `dist/`. No npm install or build is required to serve the checked-in app. Use the local server rather than opening `index.html` as a file, so the browser can load the modules and model assets.

The browser app lives in [`dist/`](dist/), which is also the [Vercel output directory](vercel.json).

## Credits

See the bundled notices for [Three.js](dist/THREE-LICENSE.txt), [Asaro head](dist/asaro-credit.txt), [expression assets](dist/expression-credits.txt), [anatomy references](dist/muscle-sources.txt), and the [studio environment](dist/ENVIRONMENT.txt). Individual assets retain the terms in their respective notices.
