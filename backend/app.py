import base64
import io
import logging
import os
import re
import threading
from dataclasses import dataclass
from pathlib import Path

import torch

os.environ.setdefault("HF_HUB_DISABLE_XET", "1")

from flask import Flask, jsonify, request
from flask_cors import CORS
from PIL import Image, UnidentifiedImageError
from transformers import BlipForConditionalGeneration, BlipProcessor
from werkzeug.exceptions import RequestEntityTooLarge

LOGGER = logging.getLogger("visioncaption")
DEFAULT_MODEL_NAME = "Salesforce/blip-image-captioning-base"
ALLOWED_IMAGE_FORMATS = {"JPEG", "PNG", "WEBP", "GIF"}
DEFAULT_MAX_IMAGE_SIZE_MB = 5
DEFAULT_HOST = "0.0.0.0"
DEFAULT_PORT = 5000
CAPTION_MODE_SETTINGS = {
    "short": {
        "label": "Short caption",
        "description": "Concise one-line summary for quick scanning.",
        "generate_kwargs": {"max_new_tokens": 18, "num_beams": 4},
    },
    "detailed": {
        "label": "Detailed caption",
        "description": "Richer descriptive output with more visual detail.",
        "generate_kwargs": {
            "max_new_tokens": 40,
            "min_new_tokens": 14,
            "num_beams": 5,
            "length_penalty": 0.8,
            "repetition_penalty": 1.2,
        },
    },
    "alt": {
        "label": "Alt text",
        "description": "Accessibility-oriented caption for screen readers.",
        "generate_kwargs": {"max_new_tokens": 20, "num_beams": 5, "repetition_penalty": 1.2},
    },
}
SAMPLED_CANDIDATE_SETTINGS = {
    "seed": 11,
    "generate_kwargs": {
        "max_new_tokens": 42,
        "min_new_tokens": 14,
        "do_sample": True,
        "top_p": 0.92,
        "temperature": 0.9,
        "num_return_sequences": 4,
    },
}
ENV_FILE_PATH = Path(__file__).resolve().parent / ".env"
TEMPLATE_PREFIXES = (
    "a detailed description of",
    "an accessible description of",
    "a short caption of",
)
SCENE_COMPRESSION_REPLACEMENTS = (
    ("sitting on top of", "on"),
    ("standing on top of", "on"),
    ("sitting on", "on"),
    ("standing on", "on"),
    ("next to a body of water", "beside the water"),
    ("next to body of water", "beside the water"),
    ("near a body of water", "near the water"),
    ("by a body of water", "by the water"),
    ("beside a body of water", "beside the water"),
    ("a body of water", "the water"),
    ("body of water", "water"),
    ("next to a water", "beside the water"),
    ("next to water", "beside the water"),
    ("blue skies", "blue sky"),
)
SCENE_FEATURE_PATTERNS = {
    "water": re.compile(r"\b(?:water|ocean|sea|lake|river|waterfront)\b", re.IGNORECASE),
    "grass": re.compile(r"\b(?:grass|grassy|lawn|field)\b", re.IGNORECASE),
    "hill": re.compile(r"\b(?:hill|hillside|slope)\b", re.IGNORECASE),
    "sky": re.compile(r"\b(?:sky|skies)\b", re.IGNORECASE),
    "clouds": re.compile(r"\bclouds?\b", re.IGNORECASE),
    "blue": re.compile(r"\bblue\b", re.IGNORECASE),
    "buildings": re.compile(r"\b(?:building|buildings|house|houses)\b", re.IGNORECASE),
    "trees": re.compile(r"\btrees?\b", re.IGNORECASE),
    "beach": re.compile(r"\b(?:beach|sand|shore|shoreline)\b", re.IGNORECASE),
    "mountains": re.compile(r"\bmountains?\b", re.IGNORECASE),
    "road": re.compile(r"\b(?:road|street|path)\b", re.IGNORECASE),
}


class ApiError(Exception):
    def __init__(self, message, status_code, code, hint=None, details=None):
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.code = code
        self.hint = hint
        self.details = details


@dataclass(frozen=True)
class AppConfig:
    model_name: str
    max_image_size_mb: int
    host: str
    port: int
    cors_allowed_origins: tuple[str, ...]

    @property
    def max_image_size_bytes(self):
        return self.max_image_size_mb * 1024 * 1024

    @property
    def max_request_body_bytes(self):
        return int(self.max_image_size_bytes * 1.5) + 128 * 1024

    @classmethod
    def from_env(cls):
        model_name = os.getenv("CAPTION_MODEL_NAME", DEFAULT_MODEL_NAME).strip() or DEFAULT_MODEL_NAME
        max_image_size_mb = _read_int_env("MAX_IMAGE_SIZE_MB", DEFAULT_MAX_IMAGE_SIZE_MB)
        host = os.getenv("HOST", DEFAULT_HOST).strip() or DEFAULT_HOST
        port = _read_int_env("PORT", DEFAULT_PORT)
        origins = tuple(
            origin.strip()
            for origin in os.getenv("CORS_ALLOWED_ORIGINS", "").split(",")
            if origin.strip()
        )
        return cls(
            model_name=model_name,
            max_image_size_mb=max_image_size_mb,
            host=host,
            port=port,
            cors_allowed_origins=origins,
        )


class CaptionService:
    def __init__(self, model_name):
        self.model_name = model_name
        self._model = None
        self._processor = None
        self._state = "idle"
        self._last_error = ""
        self._load_lock = threading.Lock()
        self._loading_thread = None

    @property
    def loaded(self):
        return self._model is not None and self._processor is not None

    @property
    def status(self):
        if self.loaded:
            return "ready"
        return self._state

    @property
    def last_error(self):
        return self._last_error

    def start_loading(self):
        if self.loaded or self._state == "loading":
            return False

        with self._load_lock:
            if self.loaded or self._state == "loading":
                return False

            self._state = "loading"
            self._last_error = ""
            self._loading_thread = threading.Thread(
                target=self._load_model_resources,
                name="visioncaption-model-loader",
                daemon=True,
            )
            self._loading_thread.start()
            return True

    def _load_model_resources(self):
        LOGGER.info("Loading caption model '%s'.", self.model_name)
        try:
            processor = BlipProcessor.from_pretrained(self.model_name)
            model = BlipForConditionalGeneration.from_pretrained(self.model_name)
        except Exception as exc:
            self._state = "failed"
            self._last_error = str(exc)
            LOGGER.exception("Caption model load failed for '%s': %s", self.model_name, exc)
            return

        self._processor = processor
        self._model = model
        self._state = "ready"
        self._last_error = ""
        LOGGER.info("Caption model '%s' is ready.", self.model_name)

    def _ensure_loaded(self):
        if self.loaded:
            return

        if self._state == "failed":
            raise ApiError(
                "The caption model failed to load on the backend.",
                503,
                "MODEL_LOAD_FAILED",
                hint="Check the backend logs, then retry after the model download issue is resolved.",
                details=self._last_error,
            )

        self.start_loading()
        raise ApiError(
            "The caption model is still loading on the backend. The first startup may take several minutes.",
            503,
            "MODEL_LOADING",
            hint="Keep the backend running and retry after the BLIP model finishes loading.",
        )

    def generate_caption(self, image, mode):
        self._ensure_loaded()

        try:
            caption_context = self._build_caption_context(image)
            if mode == "short":
                caption = self._build_short_caption(caption_context)
            elif mode == "detailed":
                caption = self._build_detailed_caption(caption_context)
            else:
                caption = self._build_alt_text(caption_context)
        except Exception as exc:
            LOGGER.exception("Caption generation failed in mode '%s': %s", mode, exc)
            raise ApiError(
                "Caption generation failed.",
                500,
                "CAPTION_GENERATION_FAILED",
                hint="Check the backend logs for the model inference error.",
                details=str(exc),
            ) from exc

        if not caption:
            raise ApiError(
                "No caption was generated for this image.",
                500,
                "EMPTY_CAPTION",
                hint="Retry with a different image or caption mode.",
            )

        return caption

    def _build_caption_context(self, image):
        base_caption = self._compress_caption(
            self._generate_image_caption(image, CAPTION_MODE_SETTINGS["short"]["generate_kwargs"])
        )
        anchor_caption = self._compress_caption(
            self._generate_image_caption(image, CAPTION_MODE_SETTINGS["detailed"]["generate_kwargs"])
        )
        sampled_captions = self._generate_sampled_captions(image)
        evidence_captions = [base_caption, anchor_caption, *sampled_captions]
        feature_counts = _build_scene_feature_counts(evidence_captions)
        scene_phrases = _build_scene_phrases(feature_counts)
        return {
            "base_caption": base_caption,
            "anchor_caption": anchor_caption,
            "sampled_captions": sampled_captions,
            "feature_counts": feature_counts,
            "scene_phrases": scene_phrases,
        }

    def _generate_sampled_captions(self, image):
        torch.manual_seed(SAMPLED_CANDIDATE_SETTINGS["seed"])
        sampled_outputs = self._generate_image_captions(image, SAMPLED_CANDIDATE_SETTINGS["generate_kwargs"])

        cleaned_captions = []
        seen = set()
        for raw_caption in sampled_outputs:
            cleaned = self._compress_caption(raw_caption)
            normalized_key = cleaned.lower()
            if not cleaned or normalized_key in seen or _looks_low_quality_caption(cleaned):
                continue
            seen.add(normalized_key)
            cleaned_captions.append(cleaned)

        return cleaned_captions

    def _build_short_caption(self, caption_context):
        short_caption = _enrich_anchor_caption(
            caption_context["anchor_caption"], caption_context["scene_phrases"], max_phrases=2, max_words=22
        )
        return _to_sentence(short_caption)

    def _build_detailed_caption(self, caption_context):
        primary_sentence = _to_sentence(
            _enrich_anchor_caption(
                caption_context["anchor_caption"], caption_context["scene_phrases"], max_phrases=3, max_words=30
            )
        )
        sentences = [primary_sentence]

        support_sentence = _build_support_sentence(caption_context["feature_counts"])
        if support_sentence:
            sentences.append(support_sentence)

        background_sentence = _build_background_sentence(caption_context["feature_counts"])
        if background_sentence:
            sentences.append(background_sentence)

        return " ".join(sentences[:3])

    def _build_alt_text(self, caption_context):
        alt_caption = _enrich_anchor_caption(
            caption_context["anchor_caption"], caption_context["scene_phrases"], max_phrases=2, max_words=24
        )
        alt_caption = re.sub(r"^(?:a|an|the)\s+", "", alt_caption, flags=re.IGNORECASE)
        return _to_sentence(alt_caption)

    def _generate_image_caption(self, image, generate_kwargs):
        model_inputs = self._processor(images=image, return_tensors="pt")
        output = self._model.generate(**model_inputs, **generate_kwargs)
        return self._processor.decode(output[0], skip_special_tokens=True).strip()

    def _generate_image_captions(self, image, generate_kwargs):
        model_inputs = self._processor(images=image, return_tensors="pt")
        outputs = self._model.generate(**model_inputs, **generate_kwargs)
        return [self._processor.decode(output, skip_special_tokens=True).strip() for output in outputs]

    def _compress_caption(self, caption):
        return _compress_scene_caption(_clean_caption_text(caption))


def _normalize_spacing(text):
    return re.sub(r"\s+", " ", text).strip()


def _clean_caption_text(text):
    cleaned = _normalize_spacing(text)

    for prefix in TEMPLATE_PREFIXES:
        cleaned = re.sub(rf"^{re.escape(prefix)}\s+", "", cleaned, flags=re.IGNORECASE)

    cleaned = re.sub(r"\blight house\b", "lighthouse", cleaned, flags=re.IGNORECASE)
    cleaned = _normalize_spacing(cleaned.strip(" ,.;:-"))
    return cleaned


def _compress_scene_caption(text):
    compressed = _normalize_spacing(text)
    for source, target in SCENE_COMPRESSION_REPLACEMENTS:
        compressed = re.sub(rf"\b{re.escape(source)}\b", target, compressed, flags=re.IGNORECASE)
    return _normalize_spacing(compressed)


def _to_sentence(text):
    normalized = _normalize_spacing(text)
    if not normalized:
        return normalized

    sentence = normalized[0].upper() + normalized[1:]
    if sentence[-1] not in ".!?":
        sentence += "."
    return sentence


def _looks_low_quality_caption(text):
    lowered = text.lower()
    if " in color" in lowered:
        return True

    tokens = re.findall(r"[a-z]+", lowered)
    if len(tokens) >= 8 and len(set(tokens)) / len(tokens) < 0.55:
        return True

    return False


def _build_scene_feature_counts(captions):
    feature_counts = {feature: 0 for feature in SCENE_FEATURE_PATTERNS}
    for caption in captions:
        for feature, pattern in SCENE_FEATURE_PATTERNS.items():
            if pattern.search(caption):
                feature_counts[feature] += 1
    return feature_counts


def _feature_supported(feature_counts, feature, minimum=2):
    return feature_counts.get(feature, 0) >= minimum


def _build_scene_phrases(feature_counts):
    phrases = []

    if _feature_supported(feature_counts, "grass") and _feature_supported(feature_counts, "hill"):
        phrases.append({"id": "grassy_hill", "text": "on a grassy hill", "features": {"grass", "hill"}})
    elif _feature_supported(feature_counts, "grass"):
        phrases.append({"id": "grassy_area", "text": "in a grassy area", "features": {"grass"}})
    elif _feature_supported(feature_counts, "hill"):
        phrases.append({"id": "hill", "text": "on a hill", "features": {"hill"}})

    if _feature_supported(feature_counts, "water"):
        phrases.append({"id": "water", "text": "beside the water", "features": {"water"}})

    if _feature_supported(feature_counts, "sky"):
        if _feature_supported(feature_counts, "blue", minimum=1) and _feature_supported(feature_counts, "clouds", minimum=1):
            phrases.append(
                {"id": "sky", "text": "under a blue sky with clouds", "features": {"sky", "blue", "clouds"}}
            )
        elif _feature_supported(feature_counts, "blue", minimum=1):
            phrases.append({"id": "sky", "text": "under a blue sky", "features": {"sky", "blue"}})
        elif _feature_supported(feature_counts, "clouds", minimum=1):
            phrases.append({"id": "sky", "text": "under a cloudy sky", "features": {"sky", "clouds"}})

    if _feature_supported(feature_counts, "buildings"):
        phrases.append(
            {"id": "buildings", "text": "with buildings in the background", "features": {"buildings"}}
        )
    if _feature_supported(feature_counts, "trees"):
        phrases.append({"id": "trees", "text": "with trees in the background", "features": {"trees"}})
    if _feature_supported(feature_counts, "beach"):
        phrases.append({"id": "beach", "text": "along the shoreline", "features": {"beach"}})

    return phrases


def _features_in_text(text):
    present_features = set()
    for feature, pattern in SCENE_FEATURE_PATTERNS.items():
        if pattern.search(text):
            present_features.add(feature)
    return present_features


def _enrich_anchor_caption(caption, scene_phrases, max_phrases, max_words):
    enriched = _compress_scene_caption(caption)
    present_features = _features_in_text(enriched)
    additions = 0

    for scene_phrase in scene_phrases:
        if scene_phrase["id"] == "grassy_hill" and "grass" not in present_features:
            updated = re.sub(
                r"\bon (?:a|the) (?:green )?(?:hill|hillside|slope)\b",
                "on a grassy hill",
                enriched,
                count=1,
                flags=re.IGNORECASE,
            )
            if updated != enriched and len(updated.split()) <= max_words:
                enriched = _normalize_spacing(updated)
                present_features = _features_in_text(enriched)
                additions += 1
                if additions >= max_phrases:
                    break
                continue

        if scene_phrase["features"].issubset(present_features):
            continue

        tentative = _normalize_spacing(f"{enriched} {scene_phrase['text']}")
        if len(tentative.split()) > max_words:
            continue

        enriched = tentative
        present_features = _features_in_text(enriched)
        additions += 1
        if additions >= max_phrases:
            break

    return enriched


def _build_support_sentence(feature_counts):
    parts = []

    if _feature_supported(feature_counts, "grass") and _feature_supported(feature_counts, "hill"):
        parts.append("Green grass covers the hill")
    elif _feature_supported(feature_counts, "grass"):
        parts.append("Grass fills the foreground")
    elif _feature_supported(feature_counts, "hill"):
        parts.append("The hill shapes the setting")

    if _feature_supported(feature_counts, "sky"):
        if _feature_supported(feature_counts, "blue", minimum=1) and _feature_supported(feature_counts, "clouds", minimum=1):
            parts.append("a blue sky with clouds opens above")
        elif _feature_supported(feature_counts, "blue", minimum=1):
            parts.append("a blue sky opens above")
        elif _feature_supported(feature_counts, "clouds", minimum=1):
            parts.append("clouds hang above the scene")

    if _feature_supported(feature_counts, "water"):
        parts.append("the water sits nearby")

    if not parts:
        return ""

    if len(parts) == 1:
        return _to_sentence(parts[0])

    return _to_sentence(f"{parts[0]}, and {parts[1]}")


def _build_background_sentence(feature_counts):
    parts = []

    if _feature_supported(feature_counts, "buildings"):
        parts.append("Buildings appear in the background")
    if _feature_supported(feature_counts, "trees"):
        parts.append("Trees frame the background")
    if _feature_supported(feature_counts, "beach"):
        parts.append("Shoreline details add more setting context")
    if _feature_supported(feature_counts, "mountains"):
        parts.append("Mountains rise in the distance")
    if _feature_supported(feature_counts, "road"):
        parts.append("Road or path details appear around the scene")

    if not parts:
        return ""

    return _to_sentence(parts[0])


def _read_int_env(name, default):
    raw_value = os.getenv(name)
    if raw_value is None or not raw_value.strip():
        return default

    try:
        parsed = int(raw_value)
    except ValueError as exc:
        raise ValueError(f"Environment variable {name} must be an integer.") from exc

    if parsed <= 0:
        raise ValueError(f"Environment variable {name} must be greater than zero.")

    return parsed


def load_local_env(env_path=ENV_FILE_PATH):
    if not env_path.exists():
        return

    for raw_line in env_path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue

        key, value = line.split("=", 1)
        os.environ.setdefault(key.strip(), value.strip())


def configure_logging():
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")


def configure_cors(app, config):
    cors_resources = {r"/api/*": {"origins": config.cors_allowed_origins or "*"}}
    cors_resources[r"/caption"] = {"origins": config.cors_allowed_origins or "*"}
    CORS(app, resources=cors_resources)


def register_error_handlers(app):
    @app.errorhandler(ApiError)
    def handle_api_error(error):
        response = {"error": error.message, "code": error.code}
        if error.hint:
            response["hint"] = error.hint
        if error.details:
            response["details"] = error.details
        return jsonify(response), error.status_code

    @app.errorhandler(RequestEntityTooLarge)
    def handle_request_too_large(_error):
        return (
            jsonify(
                {
                    "error": "The uploaded image is larger than the configured limit.",
                    "code": "IMAGE_TOO_LARGE",
                }
            ),
            413,
        )

    @app.errorhandler(Exception)
    def handle_unexpected_error(error):
        LOGGER.exception("Unexpected server error: %s", error)
        return jsonify({"error": "An unexpected server error occurred.", "code": "INTERNAL_SERVER_ERROR"}), 500


def decode_base64_image(encoded_image, max_size_bytes):
    raw_value = encoded_image.strip()
    if "," in raw_value:
        raw_value = raw_value.split(",", 1)[1]

    try:
        image_bytes = base64.b64decode(raw_value, validate=True)
    except Exception as exc:
        raise ApiError("The uploaded payload is not valid base64 image data.", 400, "INVALID_IMAGE_DATA") from exc

    if not image_bytes:
        raise ApiError("The uploaded image is empty.", 400, "EMPTY_IMAGE")

    if len(image_bytes) > max_size_bytes:
        raise ApiError("The uploaded image exceeds the maximum allowed size.", 400, "IMAGE_TOO_LARGE")

    return image_bytes


def load_image(image_bytes):
    try:
        with Image.open(io.BytesIO(image_bytes)) as source_image:
            image_format = (source_image.format or "").upper()
            if image_format not in ALLOWED_IMAGE_FORMATS:
                allowed_formats = ", ".join(sorted(ALLOWED_IMAGE_FORMATS))
                raise ApiError(
                    f"Unsupported image format. Allowed formats: {allowed_formats}.",
                    400,
                    "UNSUPPORTED_IMAGE_FORMAT",
                )

            prepared_image = source_image.convert("RGB").copy()
    except ApiError:
        raise
    except UnidentifiedImageError as exc:
        raise ApiError("The uploaded file is not a readable image.", 400, "INVALID_IMAGE_FILE") from exc
    except Exception as exc:
        raise ApiError("The server could not process the uploaded image.", 400, "IMAGE_PROCESSING_FAILED") from exc

    return prepared_image, image_format


def parse_caption_request(payload, config):
    if not isinstance(payload, dict):
        raise ApiError("Request body must be valid JSON.", 400, "INVALID_JSON")

    encoded_image = payload.get("image", "")
    if not isinstance(encoded_image, str) or not encoded_image.strip():
        raise ApiError("The 'image' field is required.", 400, "MISSING_IMAGE")

    mode = payload.get("mode", "short")
    if not isinstance(mode, str):
        raise ApiError("Caption mode must be a string.", 400, "INVALID_MODE")

    normalized_mode = mode.strip().lower()
    if normalized_mode not in CAPTION_MODE_SETTINGS:
        supported_modes = ", ".join(CAPTION_MODE_SETTINGS.keys())
        raise ApiError(
            f"Unsupported caption mode. Choose one of: {supported_modes}.",
            400,
            "UNSUPPORTED_MODE",
        )

    image_bytes = decode_base64_image(encoded_image, config.max_image_size_bytes)
    image, image_format = load_image(image_bytes)

    return image, image_format, normalized_mode


def create_app(config=None):
    configure_logging()
    load_local_env()

    resolved_config = config or AppConfig.from_env()
    caption_service = CaptionService(resolved_config.model_name)
    caption_service.start_loading()

    app = Flask(__name__)
    app.config["MAX_CONTENT_LENGTH"] = resolved_config.max_request_body_bytes
    configure_cors(app, resolved_config)
    register_error_handlers(app)

    @app.get("/api/health")
    def health_check():
        return jsonify(
            {
                "status": "ok",
                "model": resolved_config.model_name,
                "modelLoaded": caption_service.loaded,
                "modelStatus": caption_service.status,
                "modelError": caption_service.last_error or None,
                "supportedModes": list(CAPTION_MODE_SETTINGS.keys()),
                "maxImageSizeMb": resolved_config.max_image_size_mb,
            }
        )

    @app.post("/api/caption")
    @app.post("/caption")
    def caption_image():
        payload = request.get_json(silent=True)
        image, image_format, mode = parse_caption_request(payload, resolved_config)
        caption = caption_service.generate_caption(image, mode)

        return jsonify(
            {
                "caption": caption,
                "mode": mode,
                "model": resolved_config.model_name,
                "imageFormat": image_format,
            }
        )

    return app


app = create_app()


if __name__ == "__main__":
    runtime_config = AppConfig.from_env()
    app.run(host=runtime_config.host, port=runtime_config.port, debug=False)
