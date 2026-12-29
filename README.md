---
title: PrivyVision
emoji: 🔒
colorFrom: gray
colorTo: red
sdk: docker
app_port: 7860
pinned: false
---

# PrivyVision

PrivyVision finds faces and number plates in photos and short videos, lets you check each detection, and blurs, pixelates, or covers them before you share the file. It runs on your own machine, so the files never leave your computer.

## What it does

1. Upload a JPEG, PNG, MP4, or MOV, or record one with your webcam.
2. Choose what to detect: faces, number plates, or both.
3. Review the detections. For photos, click a box to keep or skip it, or drag to add one the model missed. The redacted preview updates as you change things.
4. For videos, pick a style and watch the redacted version next to the original.
5. Download the result.

Metadata is removed from every output. Videos also lose their audio. Uploaded and processed files are deleted 10 minutes after upload, or 5 minutes after you download them.

## How it works

Detection uses pretrained YOLO models, running on the GPU on Apple Silicon (MPS) and falling back to the CPU elsewhere. Redaction always starts from the original upload, so changing the style never stacks blur on blur.

Videos are processed in two steps. The first step runs the models and saves the boxes for every frame. The second step draws the chosen style onto those saved boxes and encodes the result. Changing the style therefore doesn't run the models again. A faster mode detects every tenth frame and follows the boxes in between with an OpenCV tracker.

## Setup

You need Python 3.14, [uv](https://docs.astral.sh/uv/), Node.js 18 or newer, and ffmpeg (`brew install ffmpeg` on macOS).

The model weights aren't in the repository. Download them and place them in `backend/models/`:

| File                       | Used for      | Source                                                                                                                                                             |
| -------------------------- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `yolov8n-face.pt`          | Faces         | [akanametov/yolo-face](https://github.com/akanametov/yolo-face)                                                                                                    |
| `yolov11-license-plate.pt` | Number plates | [morsetechlab/yolov11-license-plate-detection](https://huggingface.co/morsetechlab/yolov11-license-plate-detection), file `license-plate-finetune-v1l.pt`, renamed |

The face weights come from akanametov/yolo-face, released under the GPL-3.0 license. Distributing them, or software that includes them, is subject to that license. The plate weights come from morsetechlab, so check their model page for its license.

Check each model's license before you reuse the code for anything beyond personal study.

Start the backend:

```bash
cd backend
uv sync
uv run uvicorn app.main:app --reload
```

In a second terminal, start the frontend:

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173.

To run the production build in a container, which serves the app on port 7860:

```bash
docker build -t privyvision .
docker run -p 7860:7860 privyvision
```

## License

This project's code is released under the MIT License. See [LICENSE](LICENSE).

The pretrained model weights are not covered by this license. The face weights are under GPL-3.0, as noted above, and the plate weights have the license listed on their model page. The evaluation datasets have their own licenses, which should be checked before reuse.

## Contributors

Found a bug? Fixed a typo? PRs are always welcome!
