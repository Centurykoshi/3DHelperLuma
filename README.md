# Luma Studio

[**Open Luma**](https://3dhelperluma.vercel.app/) · [Run locally](#run-locally) · [Credits](#credits)

Luma is a browser-based 3D drawing reference. Pose a figure, trace the planes of a face in changing light, or watch fabric settle into folds. Export a still to keep beside your sketch.

![Body workspace with numbered arrows pointing to the workspace switcher, shoulder rig, Anatomy panel and PNG export](docs/images/v15/start.jpg)

## Make your first reference

1. **Choose a workspace.** Use the icons at the top left to switch between **Body** and **Cloth**. Start in Body and open **Pose** from the bottom toolbar. Choose a full figure, a hand, or a foot.
2. **Pose the figure.** Drag a blue joint with **Move** or switch to **Rotate** to adjust its angle. Drag empty space to orbit the camera. Try **Quick poses** for a starting point, then use **Mirror pose** to reverse the gesture.
3. **Check the anatomy.** Expand **Anatomy** and choose **Muscles** to see how the forms overlap. Return to the regular figure and choose **Hide rig** for a clean silhouette.
4. **Export a still.** Use the download icon to open **Export PNG**, check the framing, then choose **Download PNG**. To edit the pose again later, use **Save pose** on the same device.

### Start from a photo

In **Pose → Subject**, choose a full figure and select **Import photo**. Pick a JPEG, PNG, or WebP, or paste an image. Check the estimated pose against the reference, especially where limbs cross. Use **Re-analyse photo** to retry, or adjust the joints by hand. **Import 3D Model** is a separate control for model files.

## Muscle study

![Muscle study with the figure rig and structure picker visible](docs/images/v15/muscles.jpg)

Select a colored structure to see its name. If the area is hard to select, use **Choose a structure by name**. Try finding the deltoid from the front, then orbit to see how it wraps around the shoulder.

Some structures are only available at certain joint angles. Use **Reset** to return to rest if a structure disappears. Luma is intended for drawing practice.

## Head planes and expressions

![Simplified Asaro head turned to show the cheek and jaw planes](docs/images/v15/AsaroView.jpg)

[See the front view](docs/images/v15/Asaro.jpg) to compare the simple and detailed planes on opposite sides of the **Asaro** head. Choose **Detailed** for matching detail on both sides. Switch to **Three-quarter** and sketch the cheek and jaw, then turn on **Plane edges** to check your drawing.

![Clay head with Smile selected at Bold intensity](docs/images/v15/ExpressionView.jpg)

In **Expression**, choose **Clay** or **Human** and select an expression. Switch between **Natural** and **Bold** while watching the eyelids and corners of the mouth.

## Light and perspective

![Three light handles around the Asaro head and controls for the selected sun light](docs/images/v15/LightsView.jpg)

Open **Lights** and compare **Overcast** with **Hard Window** from the same angle. Look at the edge of the shadow beneath the chin. Use **Add light** to add another source and drag its numbered handle to aim it.

![Perspective controls showing floor guides and the bench object picker](docs/images/v15/PerspectiveView.jpg)

In **Perspective**, turn on **Grid** for ground spacing, **Horizon** for eye level, and **Perspective** for convergence guides. Add a prop under **Objects** to judge scale against the figure. Use **Hide model** to practice drawing the scene on its own.

## Cloth

![Cloth workspace showing a long skirt on the standing mannequin beside the pose, fabric and wind controls](docs/images/v15/cloth-long-skirt.jpg)

*Bottoms → Long skirt → Stand, captured before the fabric settles.*

Select the shirt icon in the upper left. Choose **Tops**, **Bottoms**, or **Full body**, pick a garment, and adjust the pose or wind. Watch where folds bunch up as the fabric settles. Use **Back to Body** to return to your figure. Cloth uses its own mannequins and poses.

Live cloth simulation requires WebGL2 and WebGPU in a secure context such as HTTPS or localhost. If you see “No WebGPU adapter available,” check hardware acceleration and driver support, then choose **Retry**.

## Save the finished reference

![Export PNG preview of the smiling clay head with the Download PNG button](docs/images/v15/export.jpg)

Check the preview before choosing **Download PNG**. On mobile, you can also press and hold the preview to save it.
## Run locally

The repository includes the built app in [dist/](dist/). You need Git, Python 3, and a browser with WebGL enabled. No npm build is required.

```sh
git clone https://github.com/Centurykoshi/3DHelperLuma.git
cd 3DHelperLuma
python3 -m http.server 8000 --directory dist
```

Open [localhost:8000](http://localhost:8000). On Windows, replace `python3` with `py`. Serving the folder over HTTP lets the browser load JavaScript modules and model files.

[Vercel serves dist/](vercel.json). The [README screenshots](docs/images/v15/) were captured from the local V15 build. The red markers on the first image are guide annotations.

## Credits

Cloth Lab adapts [HandRef](https://github.com/moayuisuda/handref) under Apache 2.0. The lower-body mesh derives from MakeHuman CC0 assets. See the [attribution notes](dist/cloth-lab/credits/ATTRIBUTION.txt) and [Cloth Lab source](cloth-lab-source/).

See the bundled notices for [Three.js](dist/THREE-LICENSE.txt), [Asaro Head](dist/asaro-credit.txt), [expression assets](dist/expression-credits.txt), [anatomy references](dist/muscle-sources.txt), and the [studio environment](dist/ENVIRONMENT.txt). Individual assets retain the terms in their respective notices.
