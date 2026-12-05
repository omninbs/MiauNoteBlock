#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""NBS 音色 ↔ GM 音色全量组合匹配（音频嵌入模型 + 声学特征 + 真实混音验证）。

本版相对旧版的变化:
    1. 不再用乐器族候选池限制搜索范围，穷举全部 NBS 音色的
       单音色 / 2 音色 / 3 音色组合；
    2. 权重按 0.1 步长搜索；粗排用 embedding/DSP 的加权平均，
       每档 Top-N 再真实时域混音、重新提取 embedding 验证；
    3. 输出四个推荐：
         few      = 单音色最优
         moderate = 2 音色最优
         many     = 3 音色最优
         smart    = 三档中全局分数最高（无视等级，只追求最像）
       每个档位只保留该音符数量下的最优解；
    4. 三档分类推荐带「语义锚点」：
         GM 表主音色 +0.25，乐器族候选 +0.10，
         底鼓/军鼓/Click 不进入副槽组合（-0.20 惩罚）。
       这样全量搜索仍会遍历所有组合，但钢琴/吉他等主音色不会
       被纯声学相似度带到完全无关的音色。
       智能（smart）不加任何先验，是纯模型/声学的全局最优。
    5. 每个推荐同时给出:
         weights      = 带音量权重（主槽归一化为 100，副槽按比例）
         flat_weights = 不带音量权重（全 1，所有槽 100）

依赖 (只生成数据, 不进入浏览器包):
    python -m venv tools/.venv
    tools/.venv/Scripts/python -m pip install torch --index-url https://download.pytorch.org/whl/cpu
    tools/.venv/Scripts/python -m pip install transformers soundfile numpy
    # 国内网络建议使用镜像 (脚本已默认):
    set HF_ENDPOINT=https://hf-mirror.com

用法:
    tools/.venv/Scripts/python tools/analyze_nbs_embed.py
    tools/.venv/Scripts/python tools/analyze_nbs_embed.py --limit 4 --top 4   # 快速调试

输出:
    tools/nbs_timbre_embed_report.json
    src/static/data/gm_timbre_match.json
    src/static/data/gm_timbre_match.js
"""

from __future__ import annotations

import argparse
import itertools
import json
import os
import sys
from datetime import date
from pathlib import Path

import numpy as np
import soundfile as sf

os.environ.setdefault("HF_ENDPOINT", "https://hf-mirror.com")

TOOLS_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = TOOLS_DIR.parent
sys.path.insert(0, str(TOOLS_DIR))

from analyze_sf2 import Sf2File, _first, GEN_SAMPLE_ID  # noqa: E402
from analyze_nbs import (  # noqa: E402
    NBS_INSTRUMENTS,
    SOUNDS_DIR,
    SF2_PATH,
    TARGET_MIDI,
    _resample,
    build_program_candidates,
    estimate_f0,
    load_current_main,
    mel_filterbank,
)

OUT_PATH = TOOLS_DIR / "nbs_timbre_embed_report.json"
MATCH_JSON_PATH = PROJECT_ROOT / "src" / "static" / "data" / "gm_timbre_match.json"
MATCH_JS_PATH = PROJECT_ROOT / "src" / "static" / "data" / "gm_timbre_match.js"

MODEL_ID = "laion/clap-htsat-unfused"
SR_EMB = 48000
CLIP_MS = 2600
CLIP_N = int(SR_EMB * CLIP_MS / 1000)
BATCH = 16

# 组合权重（0.1 步长；三音色用若干代表性分配，覆盖均分/主音色主导）
W2 = [(round(x, 2), round(1.0 - x, 2)) for x in np.arange(0.1, 0.91, 0.1)]
W3 = [
    (1 / 3, 1 / 3, 1 / 3),
    (0.5, 0.3, 0.2),
    (0.6, 0.25, 0.15),
    (0.7, 0.2, 0.1),
    (0.4, 0.35, 0.25),
    (0.5, 0.25, 0.25),
    (0.6, 0.3, 0.1),
    (0.5, 0.4, 0.1),
    (0.7, 0.15, 0.15),
    (0.4, 0.4, 0.2),
]

TOP_VERIFY = 6        # 每档真实混音验证的候选数（pure/anchored 各取 Top-N）
W_AUDIO = 0.5
W_DSP = 0.5

# 语义锚点先验（只用于三档分类推荐；智能推荐纯模型、不加先验）
PRIOR_MAIN = 0.45     # GM 表主音色
PRIOR_POOL = 0.12     # GM 乐器族候选
# 底鼓/军鼓/Click 不参与分类推荐的副槽组合（它们仍可参与智能推荐的单音色搜索）
PERCUSSION_NBS = {2, 3, 4}
PERCUSSION_PENALTY = 0.20


# ---------------------------------------------------------------------------
# 音频准备
# ---------------------------------------------------------------------------

def _to_mono(pcm: np.ndarray) -> np.ndarray:
    pcm = np.asarray(pcm, dtype=np.float64)
    if pcm.ndim > 1:
        pcm = pcm.mean(axis=1)
    if pcm.size:
        pcm = pcm - float(np.mean(pcm))
    return pcm


def _resample_to(pcm: np.ndarray, sr: int, target_sr: int) -> np.ndarray:
    if sr == target_sr:
        return pcm
    return _resample(pcm, float(sr) / float(target_sr))


def _fix_length(pcm: np.ndarray, n: int) -> np.ndarray:
    if pcm.size >= n:
        out = pcm[:n].copy()
        fade = min(n, int(SR_EMB * 0.03))
        if fade > 1:
            out[-fade:] *= np.linspace(1.0, 0.0, fade)
        return out
    return np.pad(pcm, (0, n - pcm.size))


def _peak_normalize(pcm: np.ndarray, peak: float = 0.25) -> np.ndarray:
    m = float(np.max(np.abs(pcm))) if pcm.size else 0.0
    if m > 1e-9:
        pcm = pcm / m * peak
    return np.asarray(pcm, dtype=np.float32)


def prepare_clip(pcm: np.ndarray, sr: int, root_midi: float, align_peak: bool) -> np.ndarray | None:
    pcm = _to_mono(pcm)
    if pcm.size < 256 or float(np.max(np.abs(pcm))) < 1e-6:
        return None
    pcm = _resample_to(pcm, sr, SR_EMB)
    if pcm.size < 1024:
        return None

    f0 = estimate_f0(pcm, SR_EMB, fmin=40.0, fmax=2000.0)
    target_f0 = 440.0 * 2.0 ** ((TARGET_MIDI - 69) / 12.0)
    if 40.0 < f0 < 2000.0:
        rate = target_f0 / f0
    else:
        rate = 2.0 ** ((TARGET_MIDI - float(root_midi)) / 12.0)
    if abs(rate - 1.0) > 1e-4:
        pcm = _resample(pcm, rate)
    if pcm.size < 1024:
        return None

    if align_peak:
        peak_idx = int(np.argmax(np.abs(pcm)))
        start = max(0, peak_idx - int(SR_EMB * 0.03))
        pcm = pcm[start:]
    return _peak_normalize(_fix_length(pcm, CLIP_N), 0.25)


def load_nbs_clips() -> dict[int, np.ndarray]:
    clips: dict[int, np.ndarray] = {}
    for iid, fname, _label in NBS_INSTRUMENTS:
        path = SOUNDS_DIR / (fname + ".ogg")
        if not path.is_file():
            print("警告: 缺少 %s" % path.name)
            continue
        pcm, sr = sf.read(str(path), always_2d=False)
        clip = prepare_clip(pcm, sr, TARGET_MIDI, align_peak=False)
        if clip is not None:
            clips[iid] = clip
    return clips


def load_sf2_samples() -> tuple[Sf2File, dict[int, tuple[np.ndarray, int, float]]]:
    sf2 = Sf2File(SF2_PATH)
    presets: dict[int, tuple[int, dict]] = {}
    for idx in range(len(sf2.phdr) - 1):
        p = sf2.phdr[idx]
        if p["preset"] > 127:
            continue
        if p["preset"] not in presets or p["bank"] == 0:
            presets[p["preset"]] = (idx, p)

    samples: dict[int, tuple[np.ndarray, int, float]] = {}
    for prog in range(128):
        entry = presets.get(prog)
        if entry is None:
            continue
        phdr_idx, _preset = entry
        inst_index = sf2.preset_instrument(phdr_idx)
        gens = sf2.instrument_zone(inst_index) if inst_index is not None else None
        sid = _first(gens, GEN_SAMPLE_ID, -1) if gens else -1
        if gens is None or not (0 <= sid < len(sf2.shdr) - 1):
            continue
        pcm, sr, _looped, _loop_rel = sf2.read_sample(sid, gens)
        if pcm is None or pcm.size == 0:
            continue
        root = sf2.shdr[sid]["original_pitch"] or 60
        samples[prog] = (pcm, sr, float(root))
    return sf2, samples


# ---------------------------------------------------------------------------
# 声学特征
# ---------------------------------------------------------------------------

def dsp_features(clip: np.ndarray, sr: int = SR_EMB) -> np.ndarray:
    x = np.asarray(clip, dtype=np.float64)
    n = 2048
    hop = 512
    win = np.hanning(n)
    if x.size < n:
        x = np.pad(x, (0, n - x.size))
    frames = np.lib.stride_tricks.sliding_window_view(x, n)[::hop]
    if frames.shape[0] == 0:
        frames = x[None, :n]
    spec = np.abs(np.fft.rfft(frames * win, axis=1)) ** 2
    freqs = np.fft.rfftfreq(n, 1.0 / sr)
    rms = np.sqrt(np.mean(frames ** 2, axis=1))
    voiced = rms > 0.05 * float(rms.max() + 1e-12)
    if not voiced.any():
        voiced = np.ones(spec.shape[0], dtype=bool)
    spec = spec[voiced].mean(axis=0) + 1e-12

    fb = mel_filterbank(sr, n, 32, 50.0, 8000.0)
    mel = fb @ spec
    logmel = np.log1p(mel * 1000.0)
    n_mel = len(mel)
    k = np.arange(13)[:, None]
    nn = np.arange(n_mel)[None, :]
    mfcc = (np.cos(np.pi * k * (2 * nn + 1) / (2 * n_mel)) @ np.log(mel + 1e-9))[1:]

    centroid = float((freqs * spec).sum() / spec.sum())
    bandwidth = float(np.sqrt(((freqs - centroid) ** 2 * spec).sum() / spec.sum()))
    cum = np.cumsum(spec)
    rolloff = float(freqs[min(len(freqs) - 1, int(np.searchsorted(cum, cum[-1] * 0.85)))])
    flatness = float(np.exp(np.mean(np.log(spec + 1e-12))) / max(np.mean(spec), 1e-12))

    return np.concatenate(
        [
            [np.log(max(centroid, 1.0)), np.log(max(bandwidth, 1.0)),
             np.log(max(rolloff, 1.0)), np.log(max(flatness, 1e-9))],
            mfcc * 5.0,
            logmel / max(float(logmel.sum()), 1e-9),
        ]
    )


def normalize_rows(mat: np.ndarray) -> np.ndarray:
    return mat / np.maximum(np.linalg.norm(mat, axis=1, keepdims=True), 1e-12)


# ---------------------------------------------------------------------------
# 模型
# ---------------------------------------------------------------------------

def load_model():
    import torch
    from transformers import ClapFeatureExtractor, ClapModel

    print("加载音频嵌入模型: %s" % MODEL_ID)
    print("  HF_ENDPOINT = %s" % os.environ.get("HF_ENDPOINT"))
    model = ClapModel.from_pretrained(MODEL_ID)
    extractor = ClapFeatureExtractor.from_pretrained(MODEL_ID)
    model.eval()
    return torch, model, extractor


def embed_clips(torch, model, extractor, clips: list[np.ndarray], what: str = "") -> np.ndarray:
    out = []
    total = len(clips)
    for start in range(0, total, BATCH):
        chunk = clips[start:start + BATCH]
        inputs = extractor(
            raw_speech=[np.asarray(c, dtype=np.float32) for c in chunk],
            sampling_rate=SR_EMB,
            return_tensors="pt",
            padding=True,
        )
        with torch.no_grad():
            result = model.get_audio_features(**inputs)
        if hasattr(result, "pooler_output"):
            feats = result.pooler_output
        elif isinstance(result, (tuple, list)):
            feats = result[1] if len(result) > 1 and result[1] is not None else result[0]
        else:
            feats = result
        if not hasattr(feats, "detach"):
            feats = torch.as_tensor(feats)
        out.append(np.asarray(feats.detach().cpu().numpy(), dtype=np.float64))
        if what and (start // BATCH) % 10 == 0:
            print("  嵌入 %s: %d/%d" % (what, min(start + BATCH, total), total))
    return normalize_rows(np.concatenate(out, axis=0))


# ---------------------------------------------------------------------------
# 混音 / 评分
# ---------------------------------------------------------------------------

def mix_layers(clips: list[np.ndarray], weights: list[float]) -> np.ndarray:
    mix = np.zeros_like(clips[0], dtype=np.float64)
    for c, w in zip(clips, weights):
        mix += w * c
    return _peak_normalize(mix, 0.9)


def audio_score(emb: np.ndarray, target: np.ndarray) -> float:
    return max(0.0, float(emb @ target))


def cos01(vec: np.ndarray, target: np.ndarray) -> float:
    denom = max(float(np.linalg.norm(vec) * np.linalg.norm(target)), 1e-12)
    return (float(vec @ target) / denom + 1.0) * 0.5


def dsp_score(feat: np.ndarray, target: np.ndarray, mean: np.ndarray, std: np.ndarray) -> float:
    return cos01((feat - mean) / std, (target - mean) / std)


def fused(audio: float, dsp: float) -> float:
    return W_AUDIO * audio + W_DSP * dsp


# ---------------------------------------------------------------------------
# 全量搜索
# ---------------------------------------------------------------------------

def build_combo_indices(insts: list[int]):
    pairs = list(itertools.combinations(range(len(insts)), 2))
    triples = list(itertools.combinations(range(len(insts)), 3))
    pair_a = np.array([p[0] for p in pairs], dtype=int)
    pair_b = np.array([p[1] for p in pairs], dtype=int)
    tri_a = np.array([t[0] for t in triples], dtype=int)
    tri_b = np.array([t[1] for t in triples], dtype=int)
    tri_c = np.array([t[2] for t in triples], dtype=int)
    return pairs, (pair_a, pair_b), triples, (tri_a, tri_b, tri_c)


def coarse_rank(emb: np.ndarray, dsp_n: np.ndarray, target_emb: np.ndarray,
                target_dsp: np.ndarray, insts: list[int], prior: np.ndarray,
                pair_idx, triple_idx, pairs, triples,
                top_k: int):
    """返回每档粗排候选。

    每项: (pure_score, anchored_score, [inst...], [weights...])
      pure     = 纯模型/声学分数（智能推荐使用）
      anchored = pure + 语义锚点先验（三档分类推荐使用）
    同时保留 pure Top-K 与 anchored Top-K 的并集，避免漏掉智能最优。
    """
    singles = []
    for k, inst in enumerate(insts):
        pure = fused(audio_score(emb[k], target_emb), cos01(dsp_n[k], target_dsp))
        singles.append((pure, pure + float(prior[k]), [inst], [1.0]))
    singles.sort(key=lambda x: -x[1])

    pair_a, pair_b = pair_idx
    pair_prior = np.maximum(prior[pair_a], prior[pair_b])
    pair_pen = np.array([
        PERCUSSION_PENALTY * ((insts[pa] in PERCUSSION_NBS) + (insts[pb] in PERCUSSION_NBS))
        for pa, pb in pairs
    ])
    doubles = []
    for w in W2:
        m = w[0] * emb[pair_a] + w[1] * emb[pair_b]
        m = normalize_rows(m)
        a_scores = m @ target_emb
        dm = w[0] * dsp_n[pair_a] + w[1] * dsp_n[pair_b]
        dm = normalize_rows(dm)
        d_scores = (dm @ target_dsp + 1.0) * 0.5
        pure_scores = W_AUDIO * a_scores + W_DSP * d_scores
        anch_scores = pure_scores + pair_prior - pair_pen
        kk = min(top_k, len(pure_scores) - 1)
        idx = set(np.argpartition(-pure_scores, kk)[:top_k].tolist())
        idx.update(np.argpartition(-anch_scores, kk)[:top_k].tolist())
        for i in idx:
            pa, pb = pairs[i]
            doubles.append((
                float(pure_scores[i]), float(anch_scores[i]),
                [insts[pa], insts[pb]], [float(w[0]), float(w[1])],
            ))
    doubles.sort(key=lambda x: -x[1])
    # 去重（同一音色组合只保留 anchored 分数最高的权重）
    seen = set()
    doubles_dedup = []
    for item in doubles:
        key = tuple(sorted(item[2]))
        if key in seen:
            continue
        seen.add(key)
        doubles_dedup.append(item)
        if len(doubles_dedup) >= top_k * 2:
            break

    tri_a, tri_b, tri_c = triple_idx
    triple_prior = np.maximum(np.maximum(prior[tri_a], prior[tri_b]), prior[tri_c])
    triple_pen = np.array([
        PERCUSSION_PENALTY * (
            (insts[ta] in PERCUSSION_NBS) + (insts[tb] in PERCUSSION_NBS) + (insts[tc] in PERCUSSION_NBS)
        )
        for ta, tb, tc in triples
    ])
    triples_ranked = []
    for w in W3:
        m = w[0] * emb[tri_a] + w[1] * emb[tri_b] + w[2] * emb[tri_c]
        m = normalize_rows(m)
        a_scores = m @ target_emb
        dm = w[0] * dsp_n[tri_a] + w[1] * dsp_n[tri_b] + w[2] * dsp_n[tri_c]
        dm = normalize_rows(dm)
        d_scores = (dm @ target_dsp + 1.0) * 0.5
        pure_scores = W_AUDIO * a_scores + W_DSP * d_scores
        anch_scores = pure_scores + triple_prior - triple_pen
        kk = min(top_k, len(pure_scores) - 1)
        idx = set(np.argpartition(-pure_scores, kk)[:top_k].tolist())
        idx.update(np.argpartition(-anch_scores, kk)[:top_k].tolist())
        for i in idx:
            ta, tb, tc = triples[i]
            triples_ranked.append((
                float(pure_scores[i]), float(anch_scores[i]),
                [insts[ta], insts[tb], insts[tc]],
                [float(w[0]), float(w[1]), float(w[2])],
            ))
    triples_ranked.sort(key=lambda x: -x[1])
    seen = set()
    triples_dedup = []
    for item in triples_ranked:
        key = tuple(sorted(item[2]))
        if key in seen:
            continue
        seen.add(key)
        triples_dedup.append(item)
        if len(triples_dedup) >= top_k * 2:
            break

    return singles, doubles_dedup, triples_dedup


def verify_candidates(torch, model, extractor, clips_by_inst: dict[int, np.ndarray],
                      candidates, gm_emb, gm_dsp, dsp_mean, dsp_std, prog_idx,
                      prior_map: dict[int, float]):
    """真实时域混音 + batch embedding 验证。

    返回按 anchored 分数降序的 [(pure, anchored, layers, weights)]。
    """
    if not candidates:
        return []
    audios = []
    for _pure, _anch, layers, weights in candidates:
        audios.append(mix_layers([clips_by_inst[i] for i in layers], weights))
    embs = embed_clips(torch, model, extractor, audios)
    out = []
    for (_pure, _anch, layers, weights), audio_clip, emb in zip(candidates, audios, embs):
        a = audio_score(emb, gm_emb[prog_idx])
        d = dsp_score(dsp_features(audio_clip), gm_dsp[prog_idx], dsp_mean, dsp_std)
        pure = fused(a, d)
        pen = PERCUSSION_PENALTY * sum(1 for i in layers if i in PERCUSSION_NBS)
        anchored = pure + max(prior_map.get(i, 0.0) for i in layers) - pen
        out.append((pure, anchored, layers, weights))
    out.sort(key=lambda x: -x[1])
    return out


# ---------------------------------------------------------------------------
# 主流程
# ---------------------------------------------------------------------------

def build_program_name(sf2: Sf2File) -> dict[int, str]:
    names = {}
    presets = {}
    for idx in range(len(sf2.phdr) - 1):
        p = sf2.phdr[idx]
        if p["preset"] > 127:
            continue
        if p["preset"] not in presets or p["bank"] == 0:
            presets[p["preset"]] = p
    for prog, p in presets.items():
        names[prog] = p["name"].replace("\x00", "").strip().lstrip("%").strip()
    return names


def main():
    global MODEL_ID
    ap = argparse.ArgumentParser()
    ap.add_argument("--limit", type=int, default=0, help="只处理前 N 个 program (调试)")
    ap.add_argument("--top", type=int, default=TOP_VERIFY, help="每档真实混音验证数量")
    ap.add_argument("--model", default=MODEL_ID)
    args = ap.parse_args()
    if args.model:
        MODEL_ID = args.model
    top_k = max(2, args.top)

    if not SF2_PATH.is_file():
        raise SystemExit("找不到 SF2 文件: %s" % SF2_PATH)

    print("读取 NBS 音色采样 ...")
    nbs_clips_all = load_nbs_clips()
    insts = sorted(nbs_clips_all)
    print("  参与搜索的 NBS 音色: %s" % ", ".join(str(i) for i in insts))

    print("读取 GM 采样 ...")
    sf2, gm_samples = load_sf2_samples()
    try:
        names = build_program_name(sf2)
        gm_clips: dict[int, np.ndarray] = {}
        for prog, (pcm, sr, root) in gm_samples.items():
            clip = prepare_clip(pcm, sr, root, align_peak=True)
            if clip is not None:
                gm_clips[prog] = clip
        print("  GM 有效采样: %d" % len(gm_clips))
    finally:
        sf2.close()

    torch, model, extractor = load_model()

    print("提取 NBS embedding / DSP 特征 ...")
    nbs_clips = [nbs_clips_all[i] for i in insts]
    nbs_emb = embed_clips(torch, model, extractor, nbs_clips, "NBS")
    nbs_dsp = np.array([dsp_features(c) for c in nbs_clips])
    dsp_mean = nbs_dsp.mean(axis=0)
    dsp_std = nbs_dsp.std(axis=0) + 1e-9
    nbs_dsp_n = normalize_rows((nbs_dsp - dsp_mean) / dsp_std)

    pairs, pair_idx, triples, triple_idx = build_combo_indices(insts)
    print("  组合数量: 单=%d 双=%d 三=%d (权重 %d/%d 组)" %
          (len(insts), len(pairs), len(triples), len(W2), len(W3)))

    program_ids = sorted(gm_clips)
    if args.limit > 0:
        program_ids = program_ids[: args.limit]

    print("提取 GM embedding / DSP 特征 (%d 个) ..." % len(program_ids))
    gm_emb = embed_clips(torch, model, extractor, [gm_clips[p] for p in program_ids], "GM")
    gm_dsp = np.array([dsp_features(gm_clips[p]) for p in program_ids])

    current_main = load_current_main()
    candidate_map = build_program_candidates()

    results = {}
    for k, prog in enumerate(program_ids):
        target = gm_emb[k]
        target_dsp = normalize_rows(((gm_dsp[k] - dsp_mean) / dsp_std)[None, :])[0]

        main_inst = current_main.get(prog, 0)
        cand_set = set(candidate_map.get(prog, []))
        prior_map = {
            inst: (PRIOR_MAIN if inst == main_inst else (PRIOR_POOL if inst in cand_set else 0.0))
            for inst in insts
        }
        prior_arr = np.array([prior_map[i] for i in insts])

        singles, doubles, triples_c = coarse_rank(
            nbs_emb, nbs_dsp_n, target, target_dsp, insts, prior_arr,
            pair_idx, triple_idx, pairs, triples, top_k,
        )

        verified2 = verify_candidates(
            torch, model, extractor, nbs_clips_all, doubles,
            gm_emb, gm_dsp, dsp_mean, dsp_std, k, prior_map,
        )
        verified3 = verify_candidates(
            torch, model, extractor, nbs_clips_all, triples_c,
            gm_emb, gm_dsp, dsp_mean, dsp_std, k, prior_map,
        )

        def anchor_order(layers, weights):
            """分类推荐: 主音色移到首槽，并保证主音色音量权重最大。

            模型给出的混合权重可能是副槽 0.7/主槽 0.3；直接套用会让副槽
            盖过主音色。这里在不改变音色组合的前提下，把主音色权重抬到
            0.7（双槽）或 0.6（三槽），其余槽按原比例分配。
            """
            if main_inst not in layers:
                return layers, weights
            if len(layers) == 1:
                return layers, [1.0]
            mi = layers.index(main_inst)
            order = [mi] + [i for i in range(len(layers)) if i != mi]
            ws = [float(weights[i]) for i in order]
            if len(layers) == 2:
                w_main, rest = 0.7, 0.3
            else:
                w_main = 0.6
                rest = 1.0 - w_main
                other_sum = ws[1] + ws[2] if (ws[1] + ws[2]) > 1e-9 else 1.0
                ws = [w_main, rest * ws[1] / other_sum, rest * ws[2] / other_sum]
                return [layers[i] for i in order], ws
            return [layers[i] for i in order], [w_main, rest]

        def pack(item, use_anchor=True):
            pure, anchored, layers, weights = item
            score = anchored if use_anchor else pure
            if use_anchor:
                layers, weights = anchor_order(layers, weights)
            return {
                "layers": layers,
                "weights": [round(float(x), 3) for x in weights],
                "flat_weights": [1] * len(layers),
                "score": round(float(score), 5),
            }

        # 三档分类推荐: 带语义锚点，保证钢琴/吉他等主音色不跑偏
        few_item = singles[0]
        mod_item = verified2[0] if verified2 else few_item
        many_item = verified3[0] if verified3 else mod_item
        few = pack(few_item, True)
        moderate = pack(mod_item, True)
        many = pack(many_item, True)

        # 智能推荐: 纯模型分数，无视等级，只追求最像
        all_items = singles + verified2 + verified3
        smart_item = max(all_items, key=lambda x: x[0])
        smart = pack(smart_item, False)

        results[str(prog)] = {
            "name": names.get(prog, "Program %d" % prog),
            "main": few["layers"][0],
            "best_single": {"inst": few["layers"][0], "score": few["score"]},
            "recommend": {
                "few": few["layers"],
                "moderate": moderate["layers"],
                "many": many["layers"],
                "smart": smart["layers"],
            },
            "combos": {
                "few": few,
                "moderate": moderate,
                "many": many,
                "smart": smart,
            },
            "rank_single": [
                {"layers": s[2], "weights": s[3],
                 "score": round(float(s[1]), 5), "pure": round(float(s[0]), 5)}
                for s in singles[:8]
            ],
            "rank_combo2": [
                {"layers": s[2], "weights": s[3],
                 "score": round(float(s[1]), 5), "pure": round(float(s[0]), 5)}
                for s in verified2[:8]
            ],
            "rank_combo3": [
                {"layers": s[2], "weights": s[3],
                 "score": round(float(s[1]), 5), "pure": round(float(s[0]), 5)}
                for s in verified3[:8]
            ],
        }
        if k % 4 == 0:
            print("  匹配 %d/%d: prog %d %s" % (k + 1, len(program_ids), prog,
                                              results[str(prog)]["name"][:24]))
            print("    few=%s  moderate=%s  many=%s  smart=%s"
                  % (few["layers"], moderate["layers"], many["layers"], smart["layers"]))

    report = {
        "meta": {
            "generated_by": "tools/analyze_nbs_embed.py",
            "version": 5,
            "method": "full-combo-search + clap-embedding + dsp + real-mix-verify",
            "model": MODEL_ID,
            "target_midi": TARGET_MIDI,
            "clip_ms": CLIP_MS,
            "top_verify": top_k,
            "nbs_instruments": insts,
        },
        "programs": results,
    }
    with open(OUT_PATH, "w", encoding="utf-8") as fh:
        json.dump(report, fh, ensure_ascii=False, indent=2)
        fh.write("\n")

    match_payload = {
        "meta": report["meta"],
        "programs": {
            k: {
                "name": v["name"],
                "best_single": v["best_single"],
                "recommend": v["recommend"],
                "combos": v["combos"],
            }
            for k, v in results.items()
        },
    }
    with open(MATCH_JSON_PATH, "w", encoding="utf-8") as fh:
        json.dump(match_payload, fh, ensure_ascii=False, indent=2)
        fh.write("\n")
    js_text = (
        "/**\n"
        " * gm_timbre_match.js - 由 tools/analyze_nbs_embed.py 自动生成，请勿手改\n"
        " * 生成时间: %s\n"
        " * 模型: %s\n"
        " * 用途: GM program -> 全量搜索出的 单/双/三音色最优组合 + 智能最优\n"
        " *       (file:// 离线环境无法 fetch 本地 JSON，因此内嵌为全局对象)\n"
        " */\n"
        "window.GM_TIMBRE_MATCH = %s;\n"
        % (date.today().isoformat(), MODEL_ID,
           json.dumps(match_payload, ensure_ascii=False, separators=(",", ":")))
    )
    with open(MATCH_JS_PATH, "w", encoding="utf-8") as fh:
        fh.write(js_text)

    print("已写出: %s" % OUT_PATH)
    print("已写出: %s" % MATCH_JSON_PATH)
    print("已写出: %s" % MATCH_JS_PATH)

    for prog in (0, 4, 6, 11, 24, 40, 56, 73, 104, 108):
        if str(prog) in results:
            e = results[str(prog)]
            print("prog %3d %-22s few=%s moderate=%s many=%s smart=%s"
                  % (prog, e["name"][:22], e["combos"]["few"]["layers"],
                     e["combos"]["moderate"]["layers"], e["combos"]["many"]["layers"],
                     e["combos"]["smart"]["layers"]))


if __name__ == "__main__":
    main()
