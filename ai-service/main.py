import base64
import io
import json
import math
import os
from typing import List, Optional

# Ensure Keras config directory is always writable inside the project workspace
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
KERAS_CACHE_DIR = os.path.join(BASE_DIR, ".keras")
os.makedirs(KERAS_CACHE_DIR, exist_ok=True)
os.environ.setdefault("KERAS_HOME", KERAS_CACHE_DIR)
os.environ.setdefault("TF_CPP_MIN_LOG_LEVEL", "2")

import cv2
import keras
import numpy as np
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from PIL import Image, ImageOps
from pydantic import BaseModel

MODEL_PATH = os.path.join(BASE_DIR, "models", "lfw_cnn_model.keras")
CLASS_NAMES_PATH = os.path.join(BASE_DIR, "models", "class_names.json")
YUNET_PATH = os.path.join(BASE_DIR, "models", "face_detection_yunet.onnx")

app = FastAPI(
    title="FaceTrack AI Face Recognition Service",
    description="Powered by trained lfw_cnn_model.keras (MobileNetV2 160x160) + OpenCV YuNet Face Detection",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Global loaded artifacts
CLASS_NAMES: List[str] = []
DUAL_MODEL: Optional[keras.Model] = None
FACE_DETECTOR = None


def load_artifacts() -> None:
    global CLASS_NAMES, DUAL_MODEL, FACE_DETECTOR

    if not os.path.exists(MODEL_PATH):
        raise FileNotFoundError(f"Trained Keras model not found at {MODEL_PATH}")
    if not os.path.exists(CLASS_NAMES_PATH):
        raise FileNotFoundError(f"class_names.json not found at {CLASS_NAMES_PATH}")

    with open(CLASS_NAMES_PATH, "r", encoding="utf-8") as f:
        CLASS_NAMES = json.load(f)

    full_model = keras.models.load_model(MODEL_PATH)
    # Layer [2] is global_average_pooling2d -> (None, 1280) face embedding
    gap_layer = full_model.layers[2]
    DUAL_MODEL = keras.Model(
        inputs=full_model.inputs,
        outputs=[gap_layer.output, full_model.outputs[0]],
    )

    if os.path.exists(YUNET_PATH) and hasattr(cv2, "FaceDetectorYN_create"):
        FACE_DETECTOR = cv2.FaceDetectorYN_create(
            YUNET_PATH,
            "",
            (320, 320),
            score_threshold=0.65,
            nms_threshold=0.3,
            top_k=10,
        )

    # Warm up inference once so first camera request is instant
    dummy = np.zeros((1, 160, 160, 3), dtype=np.float32)
    DUAL_MODEL.predict(dummy, verbose=0)


@app.on_event("startup")
def on_startup() -> None:
    load_artifacts()


def decode_base64_image(data_uri: str) -> Image.Image:
    if "," in data_uri and data_uri.strip().startswith("data:"):
        _, encoded = data_uri.split(",", 1)
    else:
        encoded = data_uri
    raw_bytes = base64.b64decode(encoded)
    img = Image.open(io.BytesIO(raw_bytes))
    img = ImageOps.exif_transpose(img)
    return img.convert("RGB")


def encode_pil_to_data_uri(pil_img: Image.Image, quality: int = 92) -> str:
    buf = io.BytesIO()
    pil_img.save(buf, format="JPEG", quality=quality)
    return "data:image/jpeg;base64," + base64.b64encode(buf.getvalue()).decode(
        "ascii"
    )


def detect_faces_and_crop(pil_img: Image.Image):
    """
    Returns (status, cropped_face_pil, num_faces)
    status in {"ok", "no_face", "multiple_faces"}
    """
    rgb = np.asarray(pil_img, dtype=np.uint8)
    h, w, _ = rgb.shape

    if FACE_DETECTOR is None:
        # Fallback center crop if detector unavailable
        side = min(w, h)
        left = (w - side) // 2
        top = (h - side) // 2
        return "ok", pil_img.crop((left, top, left + side, top + side)), 1

    bgr = cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR)

    # Resize very large frames (>960px) for fast YuNet detection while preserving face detail
    max_dim = 960
    scale = 1.0
    if max(w, h) > max_dim:
        scale = max_dim / float(max(w, h))
        det_w, det_h = int(w * scale), int(h * scale)
        det_bgr = cv2.resize(bgr, (det_w, det_h))
    else:
        det_w, det_h = w, h
        det_bgr = bgr

    FACE_DETECTOR.setInputSize((det_w, det_h))
    _, faces = FACE_DETECTOR.detect(det_bgr)

    # Retry with padded border for tightly pre-cropped portrait photos (like LFW 160x160 crops)
    if faces is None or len(faces) == 0:
        pad = int(max(det_w, det_h) * 0.25)
        padded = cv2.copyMakeBorder(
            det_bgr, pad, pad, pad, pad, cv2.BORDER_REPLICATE
        )
        ph, pw = padded.shape[:2]
        FACE_DETECTOR.setInputSize((pw, ph))
        _, p_faces = FACE_DETECTOR.detect(padded)
        if p_faces is not None and len(p_faces) > 0:
            adjusted = []
            for f in p_faces:
                fx, fy, fw, fh = f[:4]
                adjusted.append([fx - pad, fy - pad, fw, fh, f[-1]])
            faces = np.array(adjusted, dtype=np.float32)

    if faces is None or len(faces) == 0:
        return "no_face", None, 0

    # Filter detections by confidence and ignore tiny distant background faces (<22% of primary face area)
    boxes = []
    for f in faces:
        fx, fy, fw, fh = float(f[0]), float(f[1]), float(f[2]), float(f[3])
        score = float(f[-1])
        if score >= 0.60 and fw >= 14 and fh >= 14:
            boxes.append((fx / scale, fy / scale, fw / scale, fh / scale, score))

    if not boxes:
        return "no_face", None, 0

    boxes.sort(key=lambda b: b[2] * b[3], reverse=True)
    largest_area = boxes[0][2] * boxes[0][3]
    foreground_boxes = [
        b for b in boxes if (b[2] * b[3]) >= 0.22 * largest_area
    ]

    if len(foreground_boxes) > 1:
        return "multiple_faces", None, len(foreground_boxes)

    bx, by, bw, bh, _ = foreground_boxes[0]
    # Expand bounding box by 20% context margin to match LFW training crops
    margin_x = bw * 0.20
    margin_y = bh * 0.20
    x1 = max(0, int(bx - margin_x))
    y1 = max(0, int(by - margin_y))
    x2 = min(w, int(bx + bw + margin_x))
    y2 = min(h, int(by + bh + margin_y))

    face_crop = pil_img.crop((x1, y1, x2, y2))
    return "ok", face_crop, 1


def extract_face_features(face_pil: Image.Image):
    """
    Runs trained lfw_cnn_model.keras on a 160x160 RGB [0..255] tensor.
    Returns (centered_l2_embedding_1280, top_lfw_predictions)
    """
    if DUAL_MODEL is None:
        raise RuntimeError("Model is not initialized")

    resized = face_pil.resize((160, 160), Image.Resampling.BILINEAR)
    # Trained on [0..255] float32 RGB tensors
    x = np.asarray(resized, dtype=np.float32)[None, ...]

    gap_out, probs_out = DUAL_MODEL.predict(x, verbose=0)
    raw_vec = gap_out[0].astype(np.float64)
    probs = probs_out[0].astype(np.float64)

    # Mean-center and L2-normalize the 1280-D GAP representation for sharp cosine discrimination
    centered = raw_vec - np.mean(raw_vec)
    norm = np.linalg.norm(centered)
    embedding = (centered / (norm + 1e-9)).astype(np.float32)

    top_indices = np.argsort(probs)[::-1][:3]
    top_lfw = [
        {
            "className": CLASS_NAMES[int(idx)]
            if int(idx) < len(CLASS_NAMES)
            else f"Class_{int(idx)}",
            "probability": round(float(probs[int(idx)]) * 100.0, 2),
        }
        for idx in top_indices
    ]

    return embedding, top_lfw


class ExtractEmbeddingRequest(BaseModel):
    images: List[str]


class CandidateEmbedding(BaseModel):
    studentId: str
    embedding: List[float]


class IdentifyRequest(BaseModel):
    image: str
    threshold: float = 0.75
    candidates: List[CandidateEmbedding] = []


class PredictLfwRequest(BaseModel):
    image: str


class ValidateFaceRequest(BaseModel):
    image: str
    autoAlign: bool = False


@app.get("/health")
def health_check():
    return {
        "status": "online",
        "modelFile": "lfw_cnn_model.keras",
        "architecture": "MobileNetV2 (160x160 RGB)",
        "embeddingDim": 1280,
        "lfwClassesCount": len(CLASS_NAMES),
        "faceDetector": "OpenCV YuNet" if FACE_DETECTOR is not None else "CenterCrop",
    }


@app.post("/extract-embedding")
def extract_embedding(req: ExtractEmbeddingRequest):
    if not req.images:
        raise HTTPException(status_code=400, detail="At least one face image is required.")

    valid_embeddings = []
    sample_lfw = None

    for raw_img in req.images:
        try:
            pil_img = decode_base64_image(raw_img)
        except Exception:
            continue

        status, face_crop, _ = detect_faces_and_crop(pil_img)
        if status != "ok" or face_crop is None:
            continue

        emb, top_lfw = extract_face_features(face_crop)
        valid_embeddings.append(emb)
        if sample_lfw is None and top_lfw:
            sample_lfw = top_lfw[0]

    if not valid_embeddings:
        return {
            "status": "no_face",
            "message": "No clear single face detected in the provided sample(s). Please face the camera in good lighting.",
            "embedding": [],
            "validSamples": 0,
        }

    mean_vec = np.mean(np.stack(valid_embeddings, axis=0), axis=0)
    mean_norm = np.linalg.norm(mean_vec)
    centroid = (mean_vec / (mean_norm + 1e-9)).tolist()

    return {
        "status": "ok",
        "embedding": [round(float(v), 6) for v in centroid],
        "validSamples": len(valid_embeddings),
        "embeddingDim": len(centroid),
        "lfwClosestReference": sample_lfw,
    }


@app.post("/identify")
def identify_student(req: IdentifyRequest):
    try:
        pil_img = decode_base64_image(req.image)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid base64 image payload.")

    status, face_crop, face_count = detect_faces_and_crop(pil_img)

    if status == "multiple_faces":
        return {
            "status": "multiple_faces",
            "facesDetected": face_count,
            "message": "Multiple faces detected. Please capture only one student's face.",
        }

    if status == "no_face" or face_crop is None:
        return {
            "status": "no_face",
            "facesDetected": 0,
            "message": "No face detected in frame. Please position the student's face clearly inside the guide.",
        }

    query_emb, top_lfw = extract_face_features(face_crop)
    lfw_best = top_lfw[0] if top_lfw else None

    if not req.candidates:
        return {
            "status": "no_match",
            "confidence": 0.0,
            "lfwPrediction": lfw_best,
            "message": "No enrolled student face embeddings found in database yet. Register a student's face first.",
        }

    best_student_id: Optional[str] = None
    best_similarity: float = -1.0

    q = query_emb.astype(np.float64)
    q_norm = np.linalg.norm(q) + 1e-9

    for cand in req.candidates:
        if not cand.embedding or len(cand.embedding) != len(query_emb):
            continue
        c = np.asarray(cand.embedding, dtype=np.float64)
        sim = float(np.dot(q, c) / (q_norm * (np.linalg.norm(c) + 1e-9)))
        if sim > best_similarity:
            best_similarity = sim
            best_student_id = cand.studentId

    confidence_pct = round(max(0.0, best_similarity) * 100.0, 1)
    threshold_ratio = req.threshold if req.threshold <= 1.0 else (req.threshold / 100.0)

    if best_student_id and best_similarity >= threshold_ratio:
        return {
            "status": "matched",
            "studentId": best_student_id,
            "confidence": confidence_pct,
            "lfwPrediction": lfw_best,
        }

    return {
        "status": "no_match",
        "confidence": confidence_pct,
        "lfwPrediction": lfw_best,
        "message": "No matching student found. Please try again or search manually.",
    }


@app.post("/predict-lfw")
def predict_lfw_class(req: PredictLfwRequest):
    try:
        pil_img = decode_base64_image(req.image)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid image payload.")

    status, face_crop, _ = detect_faces_and_crop(pil_img)
    target = face_crop if (status == "ok" and face_crop is not None) else pil_img
    _, top_lfw = extract_face_features(target)
    return {
        "status": "ok",
        "faceDetected": status == "ok",
        "predictions": top_lfw,
    }


def _detect_raw_landmarks(pil_img: Image.Image):
    """Returns list of dicts with bbox + eye landmarks in original image coordinates."""
    rgb = np.asarray(pil_img, dtype=np.uint8)
    h, w, _ = rgb.shape
    if FACE_DETECTOR is None:
        return [], w, h

    bgr = cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR)
    max_dim = 960
    scale = 1.0
    if max(w, h) > max_dim:
        scale = max_dim / float(max(w, h))
        det_w, det_h = int(w * scale), int(h * scale)
        det_bgr = cv2.resize(bgr, (det_w, det_h))
    else:
        det_w, det_h = w, h
        det_bgr = bgr

    FACE_DETECTOR.setInputSize((det_w, det_h))
    _, faces = FACE_DETECTOR.detect(det_bgr)

    if faces is None or len(faces) == 0:
        pad = int(max(det_w, det_h) * 0.25)
        padded = cv2.copyMakeBorder(
            det_bgr, pad, pad, pad, pad, cv2.BORDER_REPLICATE
        )
        ph, pw = padded.shape[:2]
        FACE_DETECTOR.setInputSize((pw, ph))
        _, p_faces = FACE_DETECTOR.detect(padded)
        if p_faces is not None and len(p_faces) > 0:
            shifted = p_faces.copy()
            for idx_x in [0, 4, 6, 8, 10, 12]:
                shifted[:, idx_x] -= pad
            for idx_y in [1, 5, 7, 9, 11, 13]:
                shifted[:, idx_y] -= pad
            faces = shifted

    if faces is None or len(faces) == 0:
        return [], w, h

    items = []
    for f in faces:
        fx, fy, fw, fh = (
            float(f[0]) / scale,
            float(f[1]) / scale,
            float(f[2]) / scale,
            float(f[3]) / scale,
        )
        score = float(f[14])
        if score >= 0.60 and fw >= 16 and fh >= 16:
            items.append(
                {
                    "x": fx,
                    "y": fy,
                    "w": fw,
                    "h": fh,
                    "rightEye": (float(f[4]) / scale, float(f[5]) / scale),
                    "leftEye": (float(f[6]) / scale, float(f[7]) / scale),
                    "score": score,
                }
            )

    items.sort(key=lambda d: d["w"] * d["h"], reverse=True)
    if items:
        largest = items[0]["w"] * items[0]["h"]
        items = [d for d in items if (d["w"] * d["h"]) >= 0.22 * largest]
    return items, w, h


@app.post("/validate-face")
def validate_and_align_face(req: ValidateFaceRequest):
    try:
        pil_img = decode_base64_image(req.image)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid image payload.")

    detections, w, h = _detect_raw_landmarks(pil_img)

    if len(detections) == 0:
        return {
            "status": "no_face",
            "aligned": False,
            "message": "No clear face detected in this view. Drag/zoom the photo so the full face is visible inside the guide.",
        }

    if len(detections) > 1:
        return {
            "status": "multiple_faces",
            "aligned": False,
            "facesDetected": len(detections),
            "message": f"Detected {len(detections)} faces. Zoom in or crop so only one student's face is inside the frame.",
        }

    det = detections[0]
    rx, ry = det["rightEye"]
    lx, ly = det["leftEye"]
    tilt_deg = math.degrees(math.atan2(ly - ry, lx - rx))

    if req.autoAlign:
        working = pil_img
        if abs(tilt_deg) > 1.8:
            center_pt = (det["x"] + det["w"] / 2.0, det["y"] + det["h"] / 2.0)
            # PIL rotate is counter-clockwise in degrees; rotating by +tilt_deg levels the eyes
            working = working.rotate(
                tilt_deg,
                resample=Image.Resampling.BICUBIC,
                center=center_pt,
                expand=False,
            )
            re_det, rw, rh = _detect_raw_landmarks(working)
            if len(re_det) == 1:
                det = re_det[0]
                w, h = rw, rh
                rx, ry = det["rightEye"]
                lx, ly = det["leftEye"]
                tilt_deg = math.degrees(math.atan2(ly - ry, lx - rx))

        # Build a clean centered portrait square around the detected face
        face_cx = det["x"] + det["w"] / 2.0
        face_cy = det["y"] + det["h"] * 0.48
        side = max(det["w"], det["h"]) * 1.95
        half = side / 2.0

        # Pad image cleanly with edge replication if crop extends slightly past image border
        pad_px = int(max(0, half - face_cx, half - face_cy, (face_cx + half) - w, (face_cy + half) - h)) + 4
        if pad_px > 4:
            arr_bgr = cv2.cvtColor(np.asarray(working, dtype=np.uint8), cv2.COLOR_RGB2BGR)
            padded_bgr = cv2.copyMakeBorder(
                arr_bgr, pad_px, pad_px, pad_px, pad_px, cv2.BORDER_REPLICATE
            )
            working = Image.fromarray(cv2.cvtColor(padded_bgr, cv2.COLOR_BGR2RGB))
            face_cx += pad_px
            face_cy += pad_px

        crop_box = (
            int(round(face_cx - half)),
            int(round(face_cy - half)),
            int(round(face_cx + half)),
            int(round(face_cy + half)),
        )
        aligned_crop = working.crop(crop_box).resize(
            (640, 640), Image.Resampling.LANCZOS
        )

        return {
            "status": "ok",
            "aligned": True,
            "tiltAngle": round(tilt_deg, 1),
            "confidence": round(det["score"] * 100.0, 1),
            "alignedImage": encode_pil_to_data_uri(aligned_crop, quality=92),
            "message": "Face automatically straightened, centered, and verified!",
        }

    # Verify manual frame alignment: check eye level tilt, edge cutoff, and centering
    if abs(tilt_deg) > 18.0:
        return {
            "status": "tilted",
            "aligned": False,
            "tiltAngle": round(tilt_deg, 1),
            "message": f"Face is tilted ({round(tilt_deg, 1)}°). Adjust the Rotate slider or click 'Auto-Align Face'.",
        }

    face_cx = det["x"] + det["w"] / 2.0
    face_cy = det["y"] + det["h"] / 2.0
    cut_off = (
        det["x"] < 0.015 * w
        or det["y"] < 0.015 * h
        or (det["x"] + det["w"]) > 0.985 * w
        or (det["y"] + det["h"]) > 0.985 * h
    )
    too_far_off_center = (
        abs(face_cx - 0.5 * w) > 0.27 * w or abs(face_cy - 0.5 * h) > 0.27 * h
    )

    if cut_off or too_far_off_center:
        return {
            "status": "off_center",
            "aligned": False,
            "tiltAngle": round(tilt_deg, 1),
            "message": "Face is cut off or off-center. Drag the photo so the full face sits inside the center guide, or click 'Auto-Align Face'.",
        }

    if det["w"] < 0.16 * w and det["h"] < 0.16 * h:
        return {
            "status": "too_small",
            "aligned": False,
            "tiltAngle": round(tilt_deg, 1),
            "message": "Face is too far away in the frame. Zoom in slightly or click 'Auto-Align Face'.",
        }

    return {
        "status": "ok",
        "aligned": True,
        "tiltAngle": round(tilt_deg, 1),
        "confidence": round(det["score"] * 100.0, 1),
        "message": f"Face aligned & verified (Tilt: {abs(round(tilt_deg, 1))}° · Confidence: {round(det['score'] * 100.0, 1)}%).",
    }
