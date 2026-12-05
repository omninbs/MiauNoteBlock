#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""分析 NBS 音色 OGG 与 FluidR3 GM program 采样，做音高归一化后的音色匹配。

背景 / 目标:
    MIDI 导入的「音色拟合」需要把 128 个 GM program 映射到 Minecraft NBS
    的 20 种音色。早期版本用 5 个粗糙特征做匹配，且 **把 GM program 号直接
    当作 SF2 phdr 索引**（FluidR3 的 phdr 是乱序的），导致采样取错、匹配结果
    严重偏离听感（钢琴被判成 Pling）。

本脚本修正:
    1) 通过 preset 号 -> phdr 索引的正确映射取采样；
    2) 音高归一化：把 SF2 采样按 rootKey 重采样到 MIDI 66（= NBS pitch 45
       原速基准），NBS OGG 保持原速，使两者在同一基频下比较音色；
    3) 特征改为「mel 频带能量分布 (32 band) + 包络形状」，更贴近听感；
    4) 支持 2~3 个 NBS 音色混音后的组合匹配，输出单音色/组合及相似度。

用法:
    python tools/analyze_nbs.py

依赖: Python 标准库 + numpy + soundfile。
输出: 控制台摘要 + tools/nbs_timbre_report.json + src/static/data/gm_timbre_match.json
"""

from __future__ import annotations

import itertools
import json
import math
import sys
from pathlib import Path

import numpy as np
import soundfile as sf

TOOLS_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = TOOLS_DIR.parent
sys.path.insert(0, str(TOOLS_DIR))

from analyze_sf2 import Sf2File, _first, GEN_SAMPLE_ID  # noqa: E402

SOUNDS_DIR = PROJECT_ROOT / "src" / "static" / "sounds"
SF2_PATH = PROJECT_ROOT / ".trae" / "FluidR3_GM.sf2"
OUT_PATH = TOOLS_DIR / "nbs_timbre_report.json"
# 旧版纯 DSP 结果单独保存, 避免覆盖 analyze_nbs_embed.py 生成的
# src/static/data/gm_timbre_match.{json,js} (前端实际消费的数据)。
MATCH_OUT_PATH = TOOLS_DIR / "nbs_timbre_match_dsp.json"

# NBS 乐器编号 -> OGG 文件名 (与 nbs_client.js INSTRUMENT_NAMES 对应)
NBS_INSTRUMENTS = [
    (0, "harp", "Harp"),
    (1, "dbass", "Double Bass"),
    (2, "bdrum", "Bass Drum"),
    (3, "sdrum", "Snare Drum"),
    (4, "click", "Click"),
    (5, "guitar", "Guitar"),
    (6, "flute", "Flute"),
    (7, "bell", "Bell"),
    (8, "icechime", "Chime"),
    (9, "xylobone", "XYlophone"),
    (10, "iron_xylophone", "Iron Xylophone"),
    (11, "cow_bell", "Cow Bell"),
    (12, "didgeridoo", "Didgeridoo"),
    (13, "bit", "Bit(Chip)"),
    (14, "banjo", "Banjo"),
    (15, "pling", "Pling"),
    (16, "copper", "Copper Horn"),
    (17, "copper_exposed", "Copper Horn (Exposed)"),
    (18, "copper_weathered", "Copper Horn (Weathered)"),
    (19, "copper_oxidized", "Copper Horn (Oxidized)"),
]
# 参与 GM 匹配的旋律类乐器 (鼓/打击噪声不参与)
MELODIC_IDS = {0, 1, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19}

# NBS 音色 -> 用于「带音量延音」包络的语义对应 GM program。
# 不能用纯频谱/包络匹配: NBS 采样本身都很短促, 纯包络会误配到打击乐;
# 同时 flute/strings 等持续型乐器的采样虽短, 延音仍应保持。
# 这里按 MC 音色的乐器语义取代表 program, 包络取自 FluidR3 对应 program。
NBS_SUSTAIN_PROGRAM = {
    0: 0,     # Harp (MC 钢琴) -> Acoustic Grand Piano (衰减)
    1: 34,    # Double Bass      -> Electric Bass (finger)
    2: 117,   # Bass Drum        -> Melodic Tom
    3: 118,   # Snare Drum       -> Synth Drum
    4: 115,   # Click            -> Woodblock
    5: 25,    # Guitar           -> Acoustic Guitar (steel)
    6: 73,    # Flute            -> Flute (持续)
    7: 14,    # Bell             -> Tubular Bells (衰减)
    8: 9,     # Chime            -> Glockenspiel
    9: 13,    # Xylophone        -> Xylophone
    10: 11,   # Iron Xylophone   -> Vibraphone
    11: 113,  # Cow Bell         -> Agogo
    12: 111,  # Didgeridoo       -> Shanai (持续)
    13: 80,   # Bit (Chip)       -> Lead 1 (square, 持续)
    14: 105,  # Banjo            -> Banjo
    15: 4,    # Pling (电钢)      -> Electric Piano 1
    16: 56,   # Copper Horn      -> Trumpet (持续)
    17: 59,   # Copper exposed   -> Muted Trumpet
    18: 57,   # Copper weathered -> Trombone
    19: 58,   # Copper oxidized  -> Tuba
}

# ---- 特征参数 ----
SR_ANALYSIS = 22050          # 统一分析采样率
N_FFT = 2048
HOP = 512
N_MELS = 32
MEL_FMIN = 50.0
MEL_FMAX = 8000.0
TARGET_MIDI = 66             # NBS pitch 45 的原速基准音高 (F#4)
BUCKET_MS = 20
DECAY_CAP_MS = 8000
DECAY_FLOOR_MS = 40
ATTACK_FLOOR_MS = 2
ATTACK_CAP_MS = 2000

# ---- 距离权重 ----
W_MEL = 0.72        # mel 频带形状（音色主体）
W_ENV = 0.28        # 包络（起音/衰减）
W_SEMANTIC = 0.70   # 语义先验（乐器族内排序）
W_ACOUSTIC = 0.30   # 声学细化
COMBO_PENALTY = 0.08  # 每多一个音色槽的复杂度惩罚（保证单音色优先）

# GM program -> 候选 NBS 音色（按听感优先级从高到低）。
# 语义先验来自 MIDI 官方乐器族 + Minecraft 音色听感共识，声学特征只在族内细化排序。
# 注意: NBS 的 0 号 harp 实际是 Minecraft 的钢琴采样, 15 号 pling 是明亮电钢,
#       因此钢琴族首位必须是 harp —— 这正是旧版按纯频谱误判为 pling 的地方。
FAMILY_RANGES = [
    (0, 7, [0, 15, 5]),          # Piano 钢琴族: Harp(MC钢琴) > Pling(亮电钢) > Guitar
    (8, 8, [8, 7, 9]),           # Celesta
    (9, 9, [7, 8]),              # Glockenspiel
    (10, 10, [8, 7]),            # Music Box
    (11, 11, [10, 7]),           # Vibraphone
    (12, 12, [9, 10]),           # Marimba
    (13, 13, [9, 10]),           # Xylophone
    (14, 14, [7, 8]),            # Tubular Bells
    (15, 15, [0, 14, 5]),        # Dulcimer
    (16, 21, [13, 6, 0]),        # Organ
    (22, 22, [6, 16, 13]),       # Harmonica (簧片口琴 -> 长笛类)
    (23, 23, [13, 6, 16]),       # Bandoneon
    (24, 31, [5, 14, 0]),        # Guitar
    (32, 39, [1, 12, 5]),        # Bass
    (40, 47, [0, 6, 16]),        # Strings
    (48, 51, [0, 6, 13, 16]),    # Ensemble
    (52, 54, [6, 13, 0]),        # Choir / Voice / Synth Voice (人声 -> 长笛类)
    (55, 55, [16, 17, 18, 19, 13]),  # Orchestra Hit (乐队强奏 -> 铜号角)
    (56, 63, [16, 17, 18, 19, 13]),  # Brass 铜号角族
    (64, 71, [6, 16, 13]),       # Reed
    (72, 79, [6, 13, 7]),        # Pipe
    (80, 87, [13, 15, 14]),      # Synth Lead
    (88, 95, [0, 6, 13, 16]),    # Synth Pad
    (90, 90, [13, 0, 6]),        # Polysynth (方波合成 -> Bit)
    (96, 96, [0, 7, 13]),        # FX 1 rain
    (97, 97, [0, 6, 13]),        # FX 2 soundtrack
    (98, 98, [8, 7, 13]),        # FX 3 crystal
    (99, 99, [0, 7, 13]),        # FX 4 atmosphere
    (100, 100, [7, 8, 13]),      # FX 5 brightness
    (101, 101, [13, 6, 16]),     # FX 6 goblins
    (102, 102, [0, 7, 13]),      # FX 7 echoes
    (103, 103, [13, 7, 0]),      # FX 8 sci-fi
    (104, 104, [14, 5]),         # Sitar
    (105, 105, [14, 5]),         # Banjo
    (106, 106, [14, 5]),         # Shamisen
    (107, 107, [0, 14]),         # Koto
    (108, 108, [15, 8, 7]),      # Kalimba
    (109, 109, [12, 6, 16]),     # Bag pipe
    (110, 110, [0, 6]),          # Fiddle
    (111, 111, [6, 16]),         # Shanai
    (112, 112, [7, 8]),          # Tinkle Bell
    (113, 113, [11, 7]),         # Agogo
    (114, 114, [10, 15]),        # Steel Drums
    (115, 115, [4]),             # Woodblock
    (116, 116, [2]),             # Taiko
    (117, 117, [2, 9]),          # Melodic Tom
    (118, 118, [3, 2]),          # Synth Drum
    (119, 119, [3, 8]),          # Reverse Cymbal
]


def build_program_candidates() -> dict[int, list[int]]:
    """返回 program -> 有序候选 NBS 音色列表。未覆盖的音效类返回空列表。"""
    cands: dict[int, list[int]] = {}
    for lo, hi, ids in FAMILY_RANGES:
        for prog in range(lo, hi + 1):
            cands[prog] = list(ids)
    return cands


# ---------- 重采样 / 音高归一化 ----------

def _resample(pcm: np.ndarray, rate: float) -> np.ndarray:
    """线性插值重采样。rate>1 升高音高（样本变少），rate<1 降低音高。"""
    if abs(rate - 1.0) < 1e-6 or pcm.size < 2:
        return pcm
    n = max(2, int(round(pcm.size / rate)))
    x = np.linspace(0.0, pcm.size - 1.0, n)
    return np.interp(x, np.arange(pcm.size, dtype=np.float64), pcm)


def _mono(pcm: np.ndarray) -> np.ndarray:
    pcm = np.asarray(pcm, dtype=np.float64)
    if pcm.ndim > 1:
        pcm = pcm.mean(axis=1)
    peak = float(np.max(np.abs(pcm))) if pcm.size else 0.0
    if peak > 1e-9:
        pcm = pcm / peak
    return pcm


def estimate_f0(pcm: np.ndarray, sr: int, fmin: float = 55.0, fmax: float = 1600.0) -> float:
    """自相关估计基频 (取能量最强 200ms 帧)。失败返回 0。"""
    x = np.asarray(pcm, dtype=np.float64)
    x = x - np.mean(x)
    if x.size < 64:
        return 0.0
    w = min(x.size, int(sr * 0.2))
    # 找能量最强的窗口
    step = max(1, w // 2)
    best_s, best_e = 0, -1.0
    for s in range(0, x.size - w + 1, step):
        e = float(np.sum(x[s:s + w] ** 2))
        if e > best_e:
            best_e, best_s = e, s
    seg = x[best_s:best_s + w]
    seg = seg * np.hanning(seg.size)
    ac = np.correlate(seg, seg, "full")[seg.size - 1:]
    if ac.size == 0 or ac[0] <= 1e-12:
        return 0.0
    ac = ac / ac[0]
    lo = max(1, int(sr / fmax))
    hi = min(ac.size - 1, int(sr / fmin))
    if hi <= lo:
        return 0.0
    peak = lo + int(np.argmax(ac[lo:hi]))
    return float(sr / peak) if peak > 0 else 0.0


def normalize_pitch(pcm: np.ndarray, sr: int, root_midi: float) -> tuple[np.ndarray, int]:
    """把采样音高对齐到 TARGET_MIDI，并统一到 SR_ANALYSIS。

    优先用自相关实测基频对齐 (SF2 的 original_pitch 常与实际不符)；
    估计失败时退回 root_midi (SF2: shdr.original_pitch；NBS: TARGET_MIDI)。
    """
    out = _resample(pcm, sr / float(SR_ANALYSIS)) if sr != SR_ANALYSIS else pcm
    f0 = estimate_f0(out, SR_ANALYSIS)
    target_f0 = 440.0 * 2.0 ** ((TARGET_MIDI - 69) / 12.0)
    if 55.0 < f0 < 1600.0:
        rate = target_f0 / f0
    else:
        rate = 2.0 ** ((TARGET_MIDI - root_midi) / 12.0)
    out = _resample(out, rate)
    return out, SR_ANALYSIS


# ---------- mel 频带 / 包络特征 ----------

def _hz_to_mel(f):
    return 2595.0 * np.log10(1.0 + f / 700.0)


def _mel_to_hz(m):
    return 700.0 * (10.0 ** (m / 2595.0) - 1.0)


def mel_filterbank(sr: int, n_fft: int, n_mels: int, fmin: float, fmax: float) -> np.ndarray:
    n_bins = n_fft // 2 + 1
    freqs = np.fft.rfftfreq(n_fft, 1.0 / sr)
    mel_pts = np.linspace(_hz_to_mel(fmin), _hz_to_mel(max(fmax, fmin + 1)), n_mels + 2)
    hz_pts = _mel_to_hz(mel_pts)
    fb = np.zeros((n_mels, n_bins))
    for m in range(1, n_mels + 1):
        lo, ce, hi = hz_pts[m - 1], hz_pts[m], hz_pts[m + 1]
        for k, f in enumerate(freqs):
            if lo <= f <= ce and ce > lo:
                fb[m - 1, k] = (f - lo) / (ce - lo)
            elif ce < f <= hi and hi > ce:
                fb[m - 1, k] = (hi - f) / (hi - ce)
    # 归一化各带能量，避免低频带主导
    fb /= np.maximum(fb.sum(axis=1, keepdims=True), 1e-9)
    return fb


def mel_profile(pcm: np.ndarray, sr: int) -> np.ndarray | None:
    """计算有声帧的平均 log-mel 能量（归一化为概率分布），长度 N_MELS。"""
    if pcm.size < N_FFT:
        pcm = np.pad(pcm, (0, N_FFT - pcm.size))
    win = np.hanning(N_FFT)
    frames = np.lib.stride_tricks.sliding_window_view(pcm, N_FFT)[::HOP]
    if frames.shape[0] == 0:
        return None
    if frames.shape[0] > 300:
        frames = frames[:: frames.shape[0] // 300 + 1]
    spec = np.abs(np.fft.rfft(frames * win, axis=1)) ** 2
    frame_rms = np.sqrt(np.mean(frames ** 2, axis=1))
    voiced = frame_rms > 0.08 * float(frame_rms.max() + 1e-12)
    if not voiced.any():
        voiced = np.ones(spec.shape[0], dtype=bool)
    spec = spec[voiced].mean(axis=0)
    fb = mel_filterbank(sr, N_FFT, N_MELS, MEL_FMIN, MEL_FMAX)
    band = fb @ spec
    logband = np.log1p(band * 1000.0)
    total = float(logband.sum())
    if total < 1e-9:
        return None
    return logband / total


def envelope_profile(pcm: np.ndarray, sr: int) -> dict:
    bucket = max(1, int(round(sr * BUCKET_MS / 1000.0)))
    if pcm.size < bucket:
        pcm = np.pad(pcm, (0, bucket - pcm.size))
    n = max(1, pcm.size // bucket)
    rms = np.sqrt(np.mean(pcm[: n * bucket].reshape(n, bucket) ** 2, axis=1))
    peak = float(rms.max())
    if not np.isfinite(peak) or peak < 1e-6:
        return {"env": [0.0] * 8, "attack_ms": 0, "decay_ms": 0, "tail": 0.0, "sustained": False}
    norm = rms / peak
    peak_idx = int(np.argmax(rms))
    duration_ms = pcm.size * 1000.0 / sr

    rise = np.nonzero(norm[: peak_idx + 1] >= 0.9)[0]
    hit = np.nonzero(norm[: peak_idx + 1] >= 0.1)[0]
    attack = int((rise[0] - hit[0]) * BUCKET_MS) if rise.size and hit.size else 0
    attack = min(max(attack, ATTACK_FLOOR_MS), ATTACK_CAP_MS)

    after = norm[peak_idx:]
    below = np.nonzero(after <= 0.1)[0]
    decay = int(below[0] * BUCKET_MS) if below.size else int(min(DECAY_CAP_MS, duration_ms))
    decay = max(min(decay, DECAY_CAP_MS), DECAY_FLOOR_MS)

    # 8 点包络 (峰值后 3s)
    window = min(3000.0, max(BUCKET_MS, duration_ms - peak_idx * BUCKET_MS))
    ts = np.linspace(0.0, window, 8) / BUCKET_MS
    env = np.interp(ts, np.arange(norm.size), norm).tolist()
    env[0] = 1.0
    tail_n = max(1, int(round(150.0 / BUCKET_MS)))
    tail = float(np.sqrt(np.mean(rms[-tail_n:] ** 2)))
    sustained = bool(tail >= 0.5 or decay >= 3000)
    return {"env": env, "attack_ms": attack, "decay_ms": decay,
            "tail": round(tail, 4), "sustained": sustained,
            # env 是峰值后 window 毫秒内等距 8 点; 前端/匹配脚本按绝对时间取值
            "env_window_ms": round(float(window), 1),
            "env_step_ms": round(float(window) / max(1, len(env) - 1), 1)}


def full_features(pcm: np.ndarray, sr: int, root_midi: float) -> dict | None:
    pcm = _mono(pcm)
    if pcm.size < 256 or float(np.max(np.abs(pcm))) < 1e-6:
        return None
    pcm, sr = normalize_pitch(pcm, sr, root_midi)
    mel = mel_profile(pcm, sr)
    if mel is None:
        return None
    env = envelope_profile(pcm, sr)
    return {"mel": mel, **env}


# ---------- 距离 ----------

def mel_distance(a: np.ndarray, b: np.ndarray) -> float:
    """两个 mel 能量分布的余弦距离 (0=完全一致, 2=相反)。"""
    na = a / max(np.linalg.norm(a), 1e-12)
    nb = b / max(np.linalg.norm(b), 1e-12)
    return float(1.0 - np.dot(na, nb))


def env_distance(a: dict, b: dict) -> float:
    ea = np.asarray(a["env"])
    eb = np.asarray(b["env"])
    shape = float(np.mean(np.abs(ea - eb)))
    att = abs(math.log10(max(a["attack_ms"], 1)) - math.log10(max(b["attack_ms"], 1))) / 3.0
    dec = abs(math.log10(max(a["decay_ms"], 1)) - math.log10(max(b["decay_ms"], 1))) / 4.0
    sus = 0.0 if a["sustained"] == b["sustained"] else 1.0
    return 0.4 * shape + 0.2 * att + 0.25 * dec + 0.15 * sus


def feature_distance(target: dict, cand: dict) -> float:
    return W_MEL * mel_distance(target["mel"], cand["mel"]) + W_ENV * env_distance(target, cand)


def combo_features(a: dict, b: dict, wa: float) -> dict:
    """两个音色按能量比例 wa : (1-wa) 混合（近似同时发声的平均频谱）。"""
    mel = wa * a["mel"] + (1.0 - wa) * b["mel"]
    # 包络近似取主导层（能量较大者）的包络
    dom = a if wa >= 0.5 else b
    return {"mel": mel, "env": list(dom["env"]), "attack_ms": dom["attack_ms"],
            "decay_ms": dom["decay_ms"], "sustained": a["sustained"] or b["sustained"]}


# ---------- 主流程 ----------

def load_nbs_features() -> dict[int, dict]:
    nbs = {}
    for iid, fname, label in NBS_INSTRUMENTS:
        path = SOUNDS_DIR / (fname + ".ogg")
        if not path.is_file():
            print("警告: 缺少 %s" % path.name)
            continue
        pcm, sr = sf.read(str(path), always_2d=False)
        # NBS 采样原速即 TARGET_MIDI 基准
        feats = full_features(np.asarray(pcm, dtype=np.float64), sr, TARGET_MIDI)
        if feats is None:
            print("警告: %s 解析失败" % path.name)
            continue
        feats["id"] = iid
        feats["label"] = label
        nbs[iid] = feats
    return nbs


def load_gm_features() -> dict[int, dict]:
    """按 preset 号 -> phdr 索引的正确映射读取 128 个 GM program 采样。"""
    sf2 = Sf2File(SF2_PATH)
    gm = {}
    try:
        # 正确映射: preset 号 -> (phdr 索引, preset)，同号优先 bank 0
        presets = {}
        for idx in range(len(sf2.phdr) - 1):
            p = sf2.phdr[idx]
            if p["preset"] > 127:
                continue
            if p["preset"] not in presets or p["bank"] == 0:
                presets[p["preset"]] = (idx, p)

        for prog in range(128):
            entry = presets.get(prog)
            if entry is None:
                continue
            phdr_idx, preset = entry
            inst_index = sf2.preset_instrument(phdr_idx)
            gens = sf2.instrument_zone(inst_index) if inst_index is not None else None
            sid = _first(gens, GEN_SAMPLE_ID, -1) if gens else -1
            if gens is None or not (0 <= sid < len(sf2.shdr) - 1):
                continue
            pcm, sr, _looped, _loop_rel = sf2.read_sample(sid, gens)
            if pcm is None or pcm.size == 0:
                continue
            root = sf2.shdr[sid]["original_pitch"] or 60
            feats = full_features(pcm, sr, root)
            if feats is None:
                continue
            feats["program"] = prog
            feats["name"] = preset["name"]
            gm[prog] = feats
    finally:
        sf2.close()
    return gm


def load_current_main() -> dict[int, int]:
    """从 nbs_client.js 源码解析 GM_TIMBRE_MAP 的 [name, main, ...] 列。"""
    src = (PROJECT_ROOT / "src" / "static" / "js" / "nbs_client.js").read_text(encoding="utf-8")
    start = src.index("var GM_TIMBRE_MAP = [")
    end = src.index("];", start)
    body = src[start:end]
    result: dict[int, int] = {}
    prog = 0
    for line in body.splitlines():
        line = line.strip()
        if not line.startswith("[") or prog > 127:
            continue
        try:
            parts = [p.strip() for p in line[1: line.index("]")].split(",")]
            result[prog] = int(parts[1])
        except (ValueError, IndexError):
            pass
        prog += 1
    return result


def main():
    if not SOUNDS_DIR.is_dir():
        raise SystemExit("找不到音色目录: %s" % SOUNDS_DIR)
    if not SF2_PATH.is_file():
        raise SystemExit("找不到 SF2 文件: %s" % SF2_PATH)

    nbs = load_nbs_features()
    gm = load_gm_features()
    melodic = [nbs[i] for i in sorted(nbs) if i in MELODIC_IDS]
    current_main = load_current_main()

    print("=" * 78)
    print("NBS 音色特征 (mel 32 维 + 包络):")
    for f in melodic:
        print("  [%2d] %-12s sustained=%-5s decay=%5dms attack=%4dms"
              % (f["id"], f["label"], f["sustained"], f["decay_ms"], f["attack_ms"]))
    print("-" * 78)

    candidates = build_program_candidates()
    nbs_by_id = {f["id"]: f for f in nbs.values()}

    def prior_of(prog: int, inst: int) -> float:
        """族内语义先验: 候选列表第 k 位 -> 0.10*k (首pos0)。非候选 -> 0.6。"""
        pool = candidates.get(prog, [])
        return 0.10 * pool.index(inst) if inst in pool else 0.6

    def mix_features(layers: list[dict], weights: list[float]) -> dict:
        mel = sum(w * f["mel"] for f, w in zip(layers, weights))
        dom = layers[int(np.argmax(weights))]
        return {"mel": mel, "env": list(dom["env"]), "attack_ms": dom["attack_ms"],
                "decay_ms": dom["decay_ms"], "sustained": any(f["sustained"] for f in layers)}

    def combo_score(prog: int, target: dict, insts: list[int], weights: list[float]) -> float:
        layers = [nbs_by_id[i] for i in insts]
        acoustic = feature_distance(target, mix_features(layers, weights))
        sem = sum(w * prior_of(prog, i) for i, w in zip(insts, weights)) + COMBO_PENALTY * (len(insts) - 1)
        return W_SEMANTIC * sem + W_ACOUSTIC * acoustic

    # 各档最优组合的穷举权重
    W2 = [(0.5, 0.5), (0.6, 0.4), (0.4, 0.6), (0.7, 0.3), (0.3, 0.7)]
    W3 = [(1 / 3, 1 / 3, 1 / 3), (0.5, 0.3, 0.2), (0.4, 0.35, 0.25)]

    by_program = {}
    mismatches = []
    for prog in sorted(gm):
        target = gm[prog]
        pool = [i for i in candidates.get(prog, []) if i in nbs_by_id]
        if not pool:
            continue

        # 单槽: 族内按 score 排序
        single_rank = sorted(
            pool, key=lambda i: W_SEMANTIC * prior_of(prog, i) + W_ACOUSTIC * feature_distance(target, nbs_by_id[i])
        )
        best_single = single_rank[0]
        single_score = round(W_SEMANTIC * prior_of(prog, best_single)
                             + W_ACOUSTIC * feature_distance(target, nbs_by_id[best_single]), 4)

        def best_combo(n: int):
            if len(pool) < n:
                return None
            best = None
            for combo in itertools.combinations(pool, n):
                for w in (W2 if n == 2 else W3):
                    s = combo_score(prog, target, list(combo), list(w))
                    if best is None or s < best[0]:
                        best = (s, list(combo), list(w))
            return {"layers": best[1], "weights": [round(x, 2) for x in best[2]],
                    "score": round(best[0], 4)} if best else None

        bc2 = best_combo(2)
        bc3 = best_combo(3)

        # 每档独立最优; 候选不足时回退到较小档
        few = [best_single]
        moderate = bc2["layers"] if bc2 else few
        many = bc3["layers"] if bc3 else (bc2["layers"] if bc2 else few)

        main_now = current_main.get(prog)
        rank_now = single_rank.index(main_now) + 1 if main_now in single_rank else None
        rec_weights = {
            "few": [1.0],
            "moderate": (bc2["weights"] if bc2 else [1.0]),
            "many": (bc3["weights"] if bc3 else ((bc2["weights"] if bc2 else [1.0]))),
        }
        by_program[str(prog)] = {
            "name": target["name"],
            "best_single": {"inst": best_single, "label": nbs_by_id[best_single]["label"],
                            "score": single_score,
                            "rank": [{"inst": i, "label": nbs_by_id[i]["label"],
                                      "score": round(W_SEMANTIC * prior_of(prog, i)
                                                     + W_ACOUSTIC * feature_distance(target, nbs_by_id[i]), 4)}
                                     for i in single_rank]},
            "best_combo2": bc2,
            "best_combo3": bc3,
            "recommend": {"few": few, "moderate": moderate, "many": many},
            "recommend_weights": rec_weights,
            "current_main": main_now,
            "current_rank": rank_now,
        }
        if rank_now is not None and main_now != best_single:
            mismatches.append((prog, main_now, best_single))

    print("与旧版主音色不一致的 program (旧 -> 新):")
    if mismatches:
        for prog, old, new in mismatches:
            print("  [%3d] %-22s %s -> %s"
                  % (prog, gm[prog]["name"][:22],
                     nbs_by_id[old]["label"] if old in nbs_by_id else str(old),
                     nbs_by_id[new]["label"]))
    else:
        print("  无 — 全部与旧版一致")
    print("=" * 78)

    # 关键抽查
    for prog in (0, 4, 6, 11, 24, 40, 56, 73, 46, 108):
        if prog in by_program:
            e = by_program[str(prog)]
            print("prog %3d %-20s 单=%s | 2槽=%s | 3槽=%s"
                  % (prog, e["name"][:20], nbs_by_id[e["best_single"]["inst"]]["label"],
                     e["best_combo2"]["layers"] if e["best_combo2"] else None,
                     e["best_combo3"]["layers"] if e["best_combo3"] else None))

    payload = {
        "meta": {"generated_by": "tools/analyze_nbs.py", "version": 2,
                 "target_midi": TARGET_MIDI, "n_mels": N_MELS},
        "nbs_features": {str(k): {**v, "mel": [round(float(x), 5) for x in v["mel"]]} for k, v in nbs.items()},
        "by_program": by_program,
        "sustain_program": {str(k): v for k, v in sorted(NBS_SUSTAIN_PROGRAM.items())},
        "mismatch_programs": [m[0] for m in mismatches],
    }
    with open(OUT_PATH, "w", encoding="utf-8") as fh:
        json.dump(payload, fh, ensure_ascii=False, indent=2)
        fh.write("\n")

    # 前端消费的精简数据
    match_payload = {
        "meta": {"generated_by": "tools/analyze_nbs.py", "version": 2,
                 "target_midi": TARGET_MIDI},
        "programs": {k: {
            "name": v["name"],
            "best_single": {"inst": v["best_single"]["inst"], "score": v["best_single"]["score"]},
            "best_combo2": v["best_combo2"],
            "best_combo3": v["best_combo3"],
            "recommend": v["recommend"],
            "recommend_weights": v["recommend_weights"],
        } for k, v in by_program.items()},
        # NBS 音色 -> 延音包络使用的 GM program (供前端「带音量延音」使用)
        "sustain_program": {str(k): v for k, v in sorted(NBS_SUSTAIN_PROGRAM.items())},
    }
    with open(MATCH_OUT_PATH, "w", encoding="utf-8") as fh:
        json.dump(match_payload, fh, ensure_ascii=False, indent=2)
        fh.write("\n")
    print("已写出: %s" % OUT_PATH)
    print("已写出: %s" % MATCH_OUT_PATH)


if __name__ == "__main__":
    main()
