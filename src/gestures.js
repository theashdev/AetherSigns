import { clamp, distance, inverseLerp, midpoint } from "./utils.js";

const WRIST = 0;
const THUMB_TIP = 4;
const INDEX_TIP = 8;
const MIDDLE_TIP = 12;
const RING_TIP = 16;
const PINKY_TIP = 20;

function handScale(hand) {
  return Math.max(70, distance(hand.points[WRIST], hand.points[MIDDLE_TIP]) * 1.35);
}

function scoreFingerCircle(hand) {
  const scale = handScale(hand);
  const thumb = hand.points[THUMB_TIP];
  const index = hand.points[INDEX_TIP];
  const pinch = distance(thumb, index) / scale;
  const middleClear = distance(index, hand.points[MIDDLE_TIP]) / scale;
  const ringClear = distance(index, hand.points[RING_TIP]) / scale;
  const closed = 1 - inverseLerp(0.12, 0.34, pinch);
  const openOtherFingers = inverseLerp(0.18, 0.48, (middleClear + ringClear) * 0.5);
  const score = clamp(closed * 0.78 + openOtherFingers * 0.22);
  const center = midpoint(thumb, index);
  return {
    score,
    center,
    radius: Math.max(34, distance(thumb, index) * 1.9 + scale * 0.26),
    angle: Math.atan2(index.y - thumb.y, index.x - thumb.x),
    hand,
  };
}

function scoreTwoHandGate(hands) {
  if (hands.length < 2) return { score: 0 };
  const [a, b] = hands;
  const aPalm = midpoint(a.points[WRIST], a.points[MIDDLE_TIP]);
  const bPalm = midpoint(b.points[WRIST], b.points[MIDDLE_TIP]);
  const palmDistance = distance(aPalm, bPalm);
  const scale = (handScale(a) + handScale(b)) * 0.5;
  const joined = 1 - inverseLerp(scale * 0.48, scale * 1.18, palmDistance);
  const center = midpoint(aPalm, bPalm);
  const centerBias = 1 - Math.min(1, Math.hypot(center.x - 480, center.y - 360) / 650);
  return {
    score: clamp(joined * 0.82 + centerBias * 0.18),
    center,
    spread: palmDistance,
  };
}

function scoreHeart(hands) {
  if (hands.length < 2) return { score: 0 };
  const [a, b] = hands;
  const indexGap = distance(a.points[INDEX_TIP], b.points[INDEX_TIP]);
  const thumbGap = distance(a.points[THUMB_TIP], b.points[THUMB_TIP]);
  const crossGapA = distance(a.points[INDEX_TIP], b.points[THUMB_TIP]);
  const crossGapB = distance(b.points[INDEX_TIP], a.points[THUMB_TIP]);
  const scale = (handScale(a) + handScale(b)) * 0.5;

  const topJoined = 1 - inverseLerp(scale * 0.1, scale * 0.58, indexGap);
  const bottomJoined = 1 - inverseLerp(scale * 0.1, scale * 0.56, thumbGap);
  const rounded = inverseLerp(scale * 0.26, scale * 0.86, (crossGapA + crossGapB) * 0.5);
  const vertical = inverseLerp(scale * 0.05, scale * 0.5, Math.abs(a.points[INDEX_TIP].y - a.points[THUMB_TIP].y));

  return {
    score: clamp(topJoined * 0.32 + bottomJoined * 0.34 + rounded * 0.22 + vertical * 0.12),
    center: midpoint(midpoint(a.points[INDEX_TIP], b.points[INDEX_TIP]), midpoint(a.points[THUMB_TIP], b.points[THUMB_TIP])),
  };
}

export class GestureRecognizer {
  constructor() {
    this.smoothed = {
      torii: 0,
      circle: 0,
      heart: 0,
    };
  }

  analyze(frame) {
    const hands = frame.hands || [];
    const circleCandidates = hands.map(scoreFingerCircle).sort((a, b) => b.score - a.score);
    const circle = circleCandidates[0] || { score: 0 };
    const torii = scoreTwoHandGate(hands);
    const heart = scoreHeart(hands);

    const raw = {
      torii,
      circle,
      heart,
    };

    for (const key of Object.keys(this.smoothed)) {
      const target = raw[key].score || 0;
      const amount = target > this.smoothed[key] ? 0.22 : 0.1;
      this.smoothed[key] += (target - this.smoothed[key]) * amount;
      raw[key].score = this.smoothed[key];
      raw[key].active = this.smoothed[key] > 0.72;
    }

    return raw;
  }
}
