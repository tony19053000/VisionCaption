```text
██╗   ██╗██╗███████╗██╗ ██████╗ ███╗   ██╗ ██████╗ █████╗ ██████╗ ████████╗██╗ ██████╗ ███╗   ██╗
██║   ██║██║██╔════╝██║██╔═══██╗████╗  ██║██╔════╝██╔══██╗██╔══██╗╚══██╔══╝██║██╔═══██╗████╗  ██║
██║   ██║██║███████╗██║██║   ██║██╔██╗ ██║██║     ███████║██████╔╝   ██║   ██║██║   ██║██╔██╗ ██║
╚██╗ ██╔╝██║╚════██║██║██║   ██║██║╚██╗██║██║     ██╔══██║██╔═══╝    ██║   ██║██║   ██║██║╚██╗██║
 ╚████╔╝ ██║███████║██║╚██████╔╝██║ ╚████║╚██████╗██║  ██║██║        ██║   ██║╚██████╔╝██║ ╚████║
  ╚═══╝  ╚═╝╚══════╝╚═╝ ╚═════╝ ╚═╝  ╚═══╝ ╚═════╝╚═╝  ╚═╝╚═╝        ╚═╝   ╚═╝ ╚═════╝ ╚═╝  ╚═══╝
```

<div align="center">

**Turn a single image into concise captions, richer descriptions, and accessibility-focused alt text.**

[🔴 Live Demo](https://visioncaption.vercel.app/) **·** [📦 Source Code](https://github.com/tony19053000/VisionCaption)

---

*Upload once. Get the right kind of description for the context.*

</div>

---

## Why One Caption Is Never Enough

Every image-captioning demo on the internet does the same thing: you upload a photo, a model spits out a single sentence, and the page calls it done.

> "A dog sitting on a bench in a park."

That's fine for proving a model works. It's not fine for anything else.

In practice, different contexts demand completely different outputs from the same image. A **gallery thumbnail** needs a tight, scannable label. A **product page** or **portfolio entry** needs a richer sentence that captures what's actually happening in the scene. An **accessibility workflow** needs clean, factual alt text that screen readers can deliver without confusion — no flourish, no editorializing, just what's in the frame.

One generic caption doesn't serve any of those well. It's either too short for detail, too vague for accessibility, or too bland for a portfolio.

**VisionCaption handles all three from a single upload.**

You drop in an image, pick the output mode — short caption, detailed caption, or alt text — and the system returns a result shaped for that specific use case. Same image, three meaningfully different outputs, each tuned for where it's actually going to be used.

---

## How It Works

```text
   ┌───────────────────────┐
   │   Upload an Image      │
   └──────────┬────────────┘
              │
              ▼
   ┌───────────────────────┐
   │  Frontend Preview UI   │
   │  → drag & drop upload  │
   │  → select output mode  │
   └──────────┬────────────┘
              │
              ▼
   ┌──────────────────────────────┐
   │  Flask API Backend            │
   │  → validate image format      │
   │  → route by selected mode     │
   └──────────┬───────────────────┘
              │
              ▼
   ┌──────────────────────────────┐
   │  BLIP Image Caption Model     │
   │  → grounded image captioning  │
   │  → mode-aware output shaping  │
   └──────────┬───────────────────┘
              │
              ▼
   ┌──────────────────────────────┐
   │  Final Output                 │
   │  → Short Caption              │
   │  → Detailed Caption           │
   │  → Alt Text                   │
   └──────────────────────────────┘
```

The user uploads an image and picks a mode. The Flask backend validates the file, routes it through Salesforce BLIP with mode-specific shaping, and returns a cleaned result. The frontend displays it inline with options to copy, retry, or upload a new image. The whole round-trip takes seconds.

---

## Features

VisionCaption is intentionally narrow. One workflow, done well:

**`Three Caption Modes`** — Generate a short caption, a detailed description, or accessibility alt text from the same image. Each mode produces meaningfully different output, not the same sentence with minor rewording.

**`Clean Upload Experience`** — Drag-and-drop upload with instant preview, a remove/retry flow, and compact result presentation. The UI stays out of the way and lets the output speak.

**`Grounded Caption Generation`** — Uses image-first captioning through BLIP instead of fragile prompt-echo patterns. The output stays tied to what's actually in the image, not to artifacts from the input pipeline.

**`Mode-Aware Output Shaping`** — The backend doesn't just call the model three times with different prompts. It separates the generation logic so concise captions, richer descriptions, and accessibility-style output each follow their own formatting rules.

**`Health Endpoint`** — Includes a `/api/health` route for deployment checks, uptime monitoring, and cold-start verification.

**`Independent Deployment`** — Frontend and backend are fully decoupled. Each can be deployed, scaled, and updated independently using environment-based API configuration.

---

## Tech Stack

```text
┌────────────────────────────────────────────┐
│            VisionCaption Stack             │
├──────────────┬─────────────────────────────┤
│  Frontend    │  React, Vite, Tailwind CSS  │
│  Backend     │  Flask, Python              │
│  AI Model    │  Salesforce BLIP            │
│  Inference   │  Transformers, PyTorch      │
│  Deployment  │  Vercel + Hugging Face      │
└──────────────┴─────────────────────────────┘
```

The frontend is a React app bundled with Vite and styled with Tailwind — fast builds, minimal config, clean UI. The backend is a Flask API that handles image validation, mode routing, and model inference. Salesforce BLIP powers the actual captioning through Hugging Face Transformers and PyTorch. The two halves deploy independently: frontend on Vercel, backend on Hugging Face Spaces (or any Python host with enough RAM for BLIP inference). Environment variables wire the two together at deploy time.

---

## Local Setup

Run the project locally in two terminals.

**Clone the repository:**

```bash
git clone https://github.com/tony19053000/VisionCaption.git
cd VisionCaption
```

**Start the backend** (terminal 1):

```bash
cd backend
python -m venv venv
source venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
python app.py
```

**Start the frontend** (terminal 2):

```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```

Open [http://localhost:5173](http://localhost:5173) and upload an image. Backend health check lives at [http://127.0.0.1:5000/api/health](http://127.0.0.1:5000/api/health).

---

## Environment Variables

**Frontend:**

```env
VITE_API_BASE_URL=http://127.0.0.1:5000
```

**Backend:**

```env
HOST=0.0.0.0
PORT=5000
MODEL_NAME=Salesforce/blip-image-captioning-base
MAX_IMAGE_SIZE_MB=5
CORS_ALLOWED_ORIGINS=http://localhost:5173
```

---

## Deployment

The frontend deploys to **Vercel** — point it at the `frontend` directory and set `VITE_API_BASE_URL` to your backend's production URL. The backend deploys separately as a Python inference service. **Hugging Face Spaces** is the easiest option for model-serving, though any host with sufficient RAM for BLIP inference will work.

One thing to know: the first request after a cold start can be slow because the model needs to download and initialize before it can serve captions. Subsequent requests are fast.

---

## Why This Project Matters

The surface-level read on VisionCaption is "it connects a captioning model to a frontend." That undersells what's actually going on.

The real engineering work was in making the system behave like a product instead of a demo. The output had to be split into three distinct modes that produce genuinely different results — not just the same caption at three different lengths. Prompt-echo bugs in the captioning pipeline had to be identified and fixed so outputs stayed grounded in the actual image. The upload flow had to be designed as a real UX with preview, retry, and error states — not a bare file input with a submit button. And the deployment had to account for real constraints: model memory limits, cold-start latency, and a split architecture where frontend and backend live on different platforms.

That combination — frontend product design, backend API engineering, multimodal AI integration, accessibility-aware output shaping, and real deployment problem-solving — is what makes VisionCaption a stronger portfolio piece than a one-page inference demo. It shows the ability to take a model and turn it into something someone would actually use.

---

## License & Attribution

This project is distributed under the **MIT License**. See the [`LICENSE`](LICENSE) file for details.

VisionCaption is adapted and customized from earlier MIT-licensed open-source work. Required license and attribution materials have been preserved in this repository.

---

<div align="center">

**One image. Three usable outputs.**

[Launch VisionCaption →](https://visioncaption.vercel.app/)

</div>
