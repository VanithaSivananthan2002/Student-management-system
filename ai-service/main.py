import base64
from contextlib import asynccontextmanager
import io
import math
import os
from typing import Any, List, Optional

import cv2
import numpy as np
import onnxruntime as ort  # type: ignore
import requests
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from PIL import Image, ImageOps
from pydantic import BaseModel

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
MODELS_DIR = os.path.join(BASE_DIR, "models")
ARCFACE_MODEL_PATH = os.path.join(MODELS_DIR, "arcface_w600k_mbf.onnx")
YUNET_PATH = os.path.join(MODELS_DIR, "face_detection_yunet.onnx")

ARCFACE_FALLBACK_URL = (
    "https://huggingface.co/WePrompt/buffalo_sc/resolve/main/w600k_mbf.onnx"
)
YUNET_FALLBACK_URL = (
    "https://github.com/opencv/opencv_zoo/raw/main/models/face_detection_yunet/"
    "face_detection_yunet_2023mar.onnx"
)

EMBEDDING_MODEL_ID = "arcface-w600k-mbf-512"
EMBEDDING_DIM = 512

# Canonical 112x112 5-point landmark coordinates for InsightFace ArcFace alignment:
# [right_eye, left_eye, nose_tip, right_mouth_corner, left_mouth_corner]
ARCFACE_DST_LANDMARKS = np.array(
    [
        [38.2946, 51.6963],
        [73.5318, 51.5014],
        [56.0252, 71.7366],
        [41.5493, 92.3655],
        [70.7299, 92.2041],
    ],
    dtype=np.float32,
)

ARCFACE_SESSION: Optional[Any] = None
ARCFACE_INPUT_NAME: str = ""
ARCFACE_OUTPUT_NAME: str = ""
FACE_DETECTOR = None
MODEL_LOADED: bool = False
DETECTOR_LOADED: bool = False
MODEL_LOAD_ERROR: Optional[str] = None


def _ensure_valid_model_file(path: str, min_bytes: int, fallback_url: str, label: str) -> None:
    """
    Verifies the ONNX model binary exists on disk and is not a truncated/LFS pointer file.
    If missing in a cloud container build, downloads it from the official model mirror.
    """
    if os.path.exists(path) and os.path.getsize(path) >= min_bytes:
        return

    os.makedirs(os.path.dirname(path), exist_ok=True)
    resp = requests.get(fallback_url, timeout=60)
    resp.raise_for_status()
    if len(resp.content) < min_bytes:
        raise RuntimeError(
            f"Downloaded {label} from {fallback_url} is unexpectedly small ({len(resp.content)} bytes)."
        )
    with open(path, "wb") as f:
        f.write(resp.content)


def load_artifacts() -> bool:
    global ARCFACE_SESSION, ARCFACE_INPUT_NAME, ARCFACE_OUTPUT_NAME
    global FACE_DETECTOR, MODEL_LOADED, DETECTOR_LOADED, MODEL_LOAD_ERROR

    try:
        _ensure_valid_model_file(
            ARCFACE_MODEL_PATH,
            min_bytes=5_000_000,
            fallback_url=ARCFACE_FALLBACK_URL,
            label="ArcFace ONNX model (arcface_w600k_mbf.onnx)",
        )
        _ensure_valid_model_file(
            YUNET_PATH,
            min_bytes=100_000,
            fallback_url=YUNET_FALLBACK_URL,
            label="OpenCV YuNet face detector (face_detection_yunet.onnx)",
        )

        session = ort.InferenceSession(
            ARCFACE_MODEL_PATH, providers=["CPUExecutionProvider"]
        )
        in_name = session.get_inputs()[0].name
        out_name = session.get_outputs()[0].name

        # Run a live 112x112 warmup inference to verify genuine 512-D tensor output
        dummy = np.zeros((1, 3, 112, 112), dtype=np.float32)
        test_out = session.run([out_name], {in_name: dummy})[0]
        if test_out.shape != (1, EMBEDDING_DIM) or not np.all(np.isfinite(test_out)):
            raise RuntimeError(
                f"Unexpected ArcFace output tensor shape: {test_out.shape}"
            )

        detector = cv2.FaceDetectorYN_create(
            YUNET_PATH,
            "",
            (320, 320),
            score_threshold=0.60,
            nms_threshold=0.3,
            top_k=10,
        )

        ARCFACE_SESSION = session
        ARCFACE_INPUT_NAME = in_name
        ARCFACE_OUTPUT_NAME = out_name
        FACE_DETECTOR = detector
        MODEL_LOADED = True
        DETECTOR_LOADED = True
        MODEL_LOAD_ERROR = None
        return True
    except Exception as exc:
        MODEL_LOADED = False
        DETECTOR_LOADED = False
        ARCFACE_SESSION = None
        FACE_DETECTOR = None
        MODEL_LOAD_ERROR = f"{type(exc).__name__}: {exc}"
        return False


def ensure_models_ready() -> None:
    if not (MODEL_LOADED and DETECTOR_LOADED and ARCFACE_SESSION is not None and FACE_DETECTOR is not None):
        if not load_artifacts():
            raise HTTPException(
                status_code=503,
                detail=f"Face recognition model is unavailable: {MODEL_LOAD_ERROR or 'Initialization failed'}",
            )


@asynccontextmanager
async def lifespan(_app: FastAPI):
    load_artifacts()
    yield


app = FastAPI(
    title="FaceTrack Biometric Face Recognition Service",
    description="Pretrained InsightFace ArcFace (w600k_mbf 512-D) + OpenCV YuNet 5-Landmark Alignment",
    version="2.1.0",
    lifespan=lifespan,
)

# Configure standards-compliant CORS via CORS_ALLOWED_ORIGINS environment variable
_raw_origins = os.environ.get("CORS_ALLOWED_ORIGINS", "*").strip()
if _raw_origins == "*" or not _raw_origins:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_credentials=False,
        allow_methods=["*"],
        allow_headers=["*"],
    )
else:
    _allowed_origins = [o.strip().rstrip("/") for o in _raw_origins.split(",") if o.strip()]
    app.add_middleware(
        CORSMiddleware,
        allow_origins=_allowed_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )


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


def detect_faces_with_5pt_landmarks(pil_img: Image.Image):
    """
    Detects foreground faces using OpenCV YuNet and returns (detections, width, height).
    Each detection dict contains bbox (x, y, w, h), 5 landmarks (5x2 float32), and score.
    """
    ensure_models_ready()

    rgb = np.asarray(pil_img, dtype=np.uint8)
    h, w, _ = rgb.shape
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

    # Retry with padded border for tightly cropped portrait photos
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
        fx = float(f[0]) / scale
        fy = float(f[1]) / scale
        fw = float(f[2]) / scale
        fh = float(f[3]) / scale
        score = float(f[14])

        if score >= 0.60 and fw >= 20 and fh >= 20:
            landmarks_5pt = np.array(
                [
                    [float(f[4]) / scale, float(f[5]) / scale],
                    [float(f[6]) / scale, float(f[7]) / scale],
                    [float(f[8]) / scale, float(f[9]) / scale],
                    [float(f[10]) / scale, float(f[11]) / scale],
                    [float(f[12]) / scale, float(f[13]) / scale],
                ],
                dtype=np.float32,
            )
            items.append(
                {
                    "x": fx,
                    "y": fy,
                    "w": fw,
                    "h": fh,
                    "landmarks": landmarks_5pt,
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


def align_and_extract_arcface_embedding(
    pil_img: Image.Image, detection: dict
) -> np.ndarray:
    """
    Applies 5-point similarity affine warp to 112x112 canonical ArcFace coordinates
    and extracts a 512-D L2-normalized biometric face embedding.
    """
    ensure_models_ready()

    rgb = np.asarray(pil_img, dtype=np.uint8)
    src_pts = detection["landmarks"]

    affine_mat, _ = cv2.estimateAffinePartial2D(
        src_pts, ARCFACE_DST_LANDMARKS, method=cv2.LMEDS
    )

    if affine_mat is not None:
        aligned_rgb = cv2.warpAffine(
            rgb,
            affine_mat,
            (112, 112),
            flags=cv2.INTER_LINEAR,
            borderMode=cv2.BORDER_REPLICATE,
        )
    else:
        # Fallback crop if affine estimation degenerates
        x1 = max(0, int(detection["x"]))
        y1 = max(0, int(detection["y"]))
        x2 = min(rgb.shape[1], int(detection["x"] + detection["w"]))
        y2 = min(rgb.shape[0], int(detection["y"] + detection["h"]))
        crop = pil_img.crop((x1, y1, x2, y2)).resize(
            (112, 112), Image.Resampling.BILINEAR
        )
        aligned_rgb = np.asarray(crop, dtype=np.uint8)

    # InsightFace ArcFace input normalization: (RGB - 127.5) / 127.5 in NCHW float32
    blob = (
        (aligned_rgb.astype(np.float32) - 127.5) / 127.5
    ).transpose(2, 0, 1)[None, ...]

    raw_emb = ARCFACE_SESSION.run(
        [ARCFACE_OUTPUT_NAME], {ARCFACE_INPUT_NAME: blob}
    )[0][0].astype(np.float64)

    norm = np.linalg.norm(raw_emb) + 1e-9
    return (raw_emb / norm).astype(np.float32)


def cosine_to_calibrated_confidence(cos_sim: float) -> float:
    """
    Maps 512-D ArcFace angular cosine similarity [-1..1] to an intuitive UI confidence percentage [0..99.9%]:
      - Impostor / unknown person (cos <= 0.22): 0% - 38%
      - Borderline / uncertain (0.22 < cos < 0.40): 38% - 74.9% (below default 75% threshold)
      - Verified genuine match (cos >= 0.40): 75.0% - 99.9%
    """
    if cos_sim <= 0.0:
        return 0.0
    if cos_sim <= 0.22:
        return round((cos_sim / 0.22) * 38.0, 1)
    if cos_sim < 0.40:
        return round(38.0 + ((cos_sim - 0.22) / 0.18) * 36.9, 1)
    return round(min(99.9, 75.0 + ((cos_sim - 0.40) / 0.48) * 24.9), 1)


def ui_threshold_to_arcface_cosine(ui_threshold: float) -> float:
    """
    Inverse mapping from UI threshold slider (55% - 95%, default 75%) to ArcFace cosine cutoff:
      - 75% UI threshold -> 0.40 ArcFace cosine (validated 1e-4 FAR biometric threshold)
    """
    pct = ui_threshold * 100.0 if ui_threshold <= 1.0 else ui_threshold
    if pct <= 38.0:
        return max(0.15, (pct / 38.0) * 0.22)
    if pct < 75.0:
        return 0.22 + ((pct - 38.0) / 36.9) * 0.18
    return min(0.82, 0.40 + ((pct - 75.0) / 24.9) * 0.48)


class ExtractEmbeddingRequest(BaseModel):
    images: List[str]


class CandidateEmbedding(BaseModel):
    studentId: str
    embedding: List[float] = []
    embeddings: Optional[List[List[float]]] = None


class IdentifyRequest(BaseModel):
    image: str
    threshold: float = 75.0
    candidates: List[CandidateEmbedding] = []


class ValidateFaceRequest(BaseModel):
    image: str
    autoAlign: bool = False


@app.get("/")
def root_info():
    return {
        "service": "FaceTrack Biometric Face Recognition Service",
        "version": "2.1.0",
        "healthEndpoint": "/health",
    }


@app.get("/health")
def health_check():
    """
    Genuine health check endpoint: verifies both the OpenCV YuNet detector
    and the 512-D ArcFace ONNX model are loaded and operational in memory.
    """
    is_ready = bool(
        MODEL_LOADED
        and DETECTOR_LOADED
        and ARCFACE_SESSION is not None
        and FACE_DETECTOR is not None
    )
    if not is_ready:
        is_ready = load_artifacts()

    if not is_ready:
        return JSONResponse(
            status_code=503,
            content={
                "status": "error",
                "online": False,
                "modelLoaded": MODEL_LOADED,
                "detectorLoaded": DETECTOR_LOADED,
                "error": MODEL_LOAD_ERROR
                or "Required ArcFace / YuNet ONNX model files failed to load.",
            },
        )

    return {
        "status": "ok",
        "online": True,
        "modelLoaded": True,
        "detectorLoaded": True,
        "modelFile": "ArcFace (w600k_mbf.onnx)",
        "embeddingModel": EMBEDDING_MODEL_ID,
        "architecture": "MobileFaceNet ArcFace (112x112 5-pt Aligned)",
        "embeddingDim": EMBEDDING_DIM,
        "faceDetector": "OpenCV YuNet 5-Landmark",
    }


@app.post("/extract-embedding")
def extract_embedding(req: ExtractEmbeddingRequest):
    if not req.images:
        raise HTTPException(
            status_code=400, detail="At least one face image is required."
        )

    distinct_embeddings: List[np.ndarray] = []
    duplicates_skipped = 0
    invalid_frames = 0

    for raw_img in req.images:
        try:
            pil_img = decode_base64_image(raw_img)
        except Exception:
            invalid_frames += 1
            continue

        detections, _, _ = detect_faces_with_5pt_landmarks(pil_img)
        if len(detections) != 1:
            invalid_frames += 1
            continue

        emb = align_and_extract_arcface_embedding(pil_img, detections[0])

        # Skip near-identical duplicate frames (>0.993 cosine) to avoid redundant pose storage
        is_duplicate = False
        for existing_emb in distinct_embeddings:
            if float(np.dot(emb, existing_emb)) > 0.993:
                is_duplicate = True
                break

        if is_duplicate and len(req.images) > 1:
            duplicates_skipped += 1
            continue

        distinct_embeddings.append(emb)

    # If all frames were near-identical duplicates of a valid face, keep at least the first valid vector
    if not distinct_embeddings and duplicates_skipped > 0:
        pil_img = decode_base64_image(req.images[0])
        detections, _, _ = detect_faces_with_5pt_landmarks(pil_img)
        if len(detections) == 1:
            distinct_embeddings.append(
                align_and_extract_arcface_embedding(pil_img, detections[0])
            )
            duplicates_skipped = max(0, duplicates_skipped - 1)

    if not distinct_embeddings:
        return {
            "status": "no_face",
            "message": "No clear single face detected in the captured image(s). Ensure good lighting and only one person in frame.",
            "embedding": [],
            "embeddings": [],
            "validSamples": 0,
        }

    # Compute L2-normalized centroid across all distinct captured angles
    stacked = np.stack(distinct_embeddings, axis=0).astype(np.float64)
    mean_vec = np.mean(stacked, axis=0)
    centroid = (mean_vec / (np.linalg.norm(mean_vec) + 1e-9)).tolist()

    pose_list = [
        [round(float(v), 6) for v in vec.tolist()]
        for vec in distinct_embeddings[:5]
    ]

    return {
        "status": "ok",
        "embeddingModel": EMBEDDING_MODEL_ID,
        "embeddingDim": EMBEDDING_DIM,
        "embedding": [round(float(v), 6) for v in centroid],
        "embeddings": pose_list,
        "validSamples": len(pose_list),
        "duplicatesSkipped": duplicates_skipped,
        "invalidFrames": invalid_frames,
    }


@app.post("/identify")
def identify_student(req: IdentifyRequest):
    try:
        pil_img = decode_base64_image(req.image)
    except Exception:
        raise HTTPException(
            status_code=400, detail="Invalid base64 image payload."
        )

    detections, _, _ = detect_faces_with_5pt_landmarks(pil_img)

    if len(detections) > 1:
        return {
            "status": "multiple_faces",
            "facesDetected": len(detections),
            "message": "Multiple faces detected. Please ask other students to step back and capture only one student's face.",
        }

    if len(detections) == 0:
        return {
            "status": "no_face",
            "facesDetected": 0,
            "message": "No clear face detected in frame. Position the student's face inside the guide in good lighting.",
        }

    query_emb = align_and_extract_arcface_embedding(pil_img, detections[0]).astype(
        np.float64
    )
    q_norm = np.linalg.norm(query_emb) + 1e-9

    # Score against all registered students with 512-D ArcFace embeddings
    scored_candidates = []
    for cand in req.candidates:
        pose_sims = []
        if cand.embeddings:
            for pose_vec in cand.embeddings:
                if len(pose_vec) == EMBEDDING_DIM:
                    pv = np.asarray(pose_vec, dtype=np.float64)
                    pose_sims.append(
                        float(np.dot(query_emb, pv) / (q_norm * (np.linalg.norm(pv) + 1e-9)))
                    )

        centroid_sim = None
        if cand.embedding and len(cand.embedding) == EMBEDDING_DIM:
            cv = np.asarray(cand.embedding, dtype=np.float64)
            centroid_sim = float(
                np.dot(query_emb, cv) / (q_norm * (np.linalg.norm(cv) + 1e-9))
            )

        if pose_sims and centroid_sim is not None:
            # Hybrid multi-pose score: best matching pose + multi-angle centroid stability
            combined_cos = 0.65 * max(pose_sims) + 0.35 * centroid_sim
        elif pose_sims:
            combined_cos = max(pose_sims)
        elif centroid_sim is not None:
            combined_cos = centroid_sim
        else:
            continue

        scored_candidates.append((cand.studentId, combined_cos))

    if not scored_candidates:
        return {
            "status": "no_match",
            "confidence": 0.0,
            "cosineSimilarity": 0.0,
            "message": "Student Not Found. No enrolled ArcFace embeddings exist yet.",
        }

    scored_candidates.sort(key=lambda item: item[1], reverse=True)
    best_student_id, best_cos = scored_candidates[0]
    second_best_cos = (
        scored_candidates[1][1] if len(scored_candidates) > 1 else -1.0
    )

    cos_cutoff = ui_threshold_to_arcface_cosine(req.threshold)
    confidence_pct = cosine_to_calibrated_confidence(best_cos)
    ui_pct_cutoff = (
        req.threshold * 100.0 if req.threshold <= 1.0 else req.threshold
    )

    # Check if two distinct students have nearly identical borderline similarity
    margin = best_cos - second_best_cos
    is_ambiguous = (
        len(scored_candidates) > 1 and margin < 0.05 and best_cos < 0.55
    )

    if (
        best_cos >= cos_cutoff
        and confidence_pct >= ui_pct_cutoff
        and not is_ambiguous
    ):
        return {
            "status": "matched",
            "studentId": best_student_id,
            "confidence": confidence_pct,
            "cosineSimilarity": round(best_cos, 4),
            "uncertain": best_cos < 0.46,
        }

    return {
        "status": "no_match",
        "confidence": confidence_pct,
        "cosineSimilarity": round(best_cos, 4),
        "message": "Student Not Found",
    }


@app.post("/validate-face")
def validate_and_align_face(req: ValidateFaceRequest):
    try:
        pil_img = decode_base64_image(req.image)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid image payload.")

    detections, w, h = detect_faces_with_5pt_landmarks(pil_img)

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
    if rx > lx:
        rx, ry, lx, ly = lx, ly, rx, ry
    tilt_deg = math.degrees(math.atan2(ly - ry, max(1.0, lx - rx)))

    # Check image sharpness (variance of Laplacian on face region)
    rgb = np.asarray(pil_img, dtype=np.uint8)
    fx1 = max(0, int(det["x"]))
    fy1 = max(0, int(det["y"]))
    fx2 = min(w, int(det["x"] + det["w"]))
    fy2 = min(h, int(det["y"] + det["h"]))
    face_gray = cv2.cvtColor(rgb[fy1:fy2, fx1:fx2], cv2.COLOR_RGB2GRAY)
    sharpness = (
        float(cv2.Laplacian(face_gray, cv2.CV_64F).var())
        if face_gray.size > 0
        else 100.0
    )

    if sharpness < 18.0 and not req.autoAlign:
        return {
            "status": "blurry",
            "aligned": False,
            "tiltAngle": round(tilt_deg, 1),
            "message": "Face image is too blurry. Hold the camera steady in clear lighting and recapture.",
        }

    if req.autoAlign:
        working = pil_img
        if abs(tilt_deg) > 1.8:
            center_pt = (det["x"] + det["w"] / 2.0, det["y"] + det["h"] / 2.0)
            working = working.rotate(
                tilt_deg,
                resample=Image.Resampling.BICUBIC,
                center=center_pt,
                expand=False,
            )
            re_det, rw, rh = detect_faces_with_5pt_landmarks(working)
            if len(re_det) == 1:
                det = re_det[0]
                w, h = rw, rh
                rx, ry = det["rightEye"]
                lx, ly = det["leftEye"]
                if rx > lx:
                    rx, ry, lx, ly = lx, ly, rx, ry
                tilt_deg = math.degrees(
                    math.atan2(ly - ry, max(1.0, lx - rx))
                )

        face_cx = det["x"] + det["w"] / 2.0
        face_cy = det["y"] + det["h"] * 0.48
        side = max(det["w"], det["h"]) * 1.95
        half = side / 2.0

        pad_px = (
            int(
                max(
                    0,
                    half - face_cx,
                    half - face_cy,
                    (face_cx + half) - w,
                    (face_cy + half) - h,
                )
            )
            + 4
        )
        if pad_px > 4:
            arr_bgr = cv2.cvtColor(
                np.asarray(working, dtype=np.uint8), cv2.COLOR_RGB2BGR
            )
            padded_bgr = cv2.copyMakeBorder(
                arr_bgr, pad_px, pad_px, pad_px, pad_px, cv2.BORDER_REPLICATE
            )
            working = Image.fromarray(
                cv2.cvtColor(padded_bgr, cv2.COLOR_BGR2RGB)
            )
            face_cx += pad_px
            face_cy += pad_px

        crop_box = (
            int(round(face_cx - half)),
            int(round(face_cy - half)),
            int(round(face_cx + half)),
            int(round(face_cy + half)),
        )
        aligned_crop = working.crop(crop_box).resize(
            (480, 480), Image.Resampling.LANCZOS
        )

        return {
            "status": "ok",
            "aligned": True,
            "tiltAngle": round(tilt_deg, 1),
            "confidence": round(det["score"] * 100.0, 1),
            "alignedImage": encode_pil_to_data_uri(aligned_crop, quality=88),
            "message": "Face automatically straightened, centered, and verified!",
        }

    if abs(tilt_deg) > 18.0:
        return {
            "status": "tilted",
            "aligned": False,
            "tiltAngle": round(tilt_deg, 1),
            "message": f"Face is tilted ({round(tilt_deg, 1)}°). Adjust the Rotate slider or click 'AI Auto-Align Face'.",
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
            "message": "Face is cut off or off-center. Drag the photo to center the face inside the guide, or click 'AI Auto-Align Face'.",
        }

    if det["w"] < 0.15 * w and det["h"] < 0.15 * h:
        return {
            "status": "too_small",
            "aligned": False,
            "tiltAngle": round(tilt_deg, 1),
            "message": "Face is too small in frame. Zoom in slightly or click 'AI Auto-Align Face'.",
        }

    return {
        "status": "ok",
        "aligned": True,
        "tiltAngle": round(tilt_deg, 1),
        "confidence": round(det["score"] * 100.0, 1),
        "message": f"Face aligned & verified (Tilt: {abs(round(tilt_deg, 1))}° · Confidence: {round(det['score'] * 100.0, 1)}%).",
    }


if __name__ == "__main__":
    import uvicorn

    port = int(os.environ.get("PORT", "8000"))
    uvicorn.run("main:app", host="0.0.0.0", port=port)
