import { normalizeLandmark } from "./utils.js";

const MP_VERSION = "0.4.1675469240";

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${src}"]`);
    if (existing) {
      existing.addEventListener("load", resolve, { once: true });
      if (existing.dataset.loaded) resolve();
      return;
    }
    const script = document.createElement("script");
    script.src = src;
    script.async = true;
    script.dataset.loaded = "";
    script.addEventListener("load", () => {
      script.dataset.loaded = "true";
      resolve();
    });
    script.addEventListener("error", reject, { once: true });
    document.head.appendChild(script);
  });
}

export class HandTracker {
  constructor(video, onResults) {
    this.video = video;
    this.onResults = onResults;
    this.hands = null;
    this.camera = null;
    this.running = false;
    this.ready = false;
  }

  async init() {
    await Promise.all([
      loadScript("https://cdn.jsdelivr.net/npm/@mediapipe/hands/hands.js"),
      loadScript("https://cdn.jsdelivr.net/npm/@mediapipe/camera_utils/camera_utils.js"),
    ]);

    const { Hands, Camera } = globalThis;
    if (!Hands || !Camera) {
      throw new Error("MediaPipe Hands could not be loaded.");
    }

    this.hands = new Hands({
      locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands@${MP_VERSION}/${file}`,
    });

    this.hands.setOptions({
      maxNumHands: 2,
      modelComplexity: 1,
      minDetectionConfidence: 0.68,
      minTrackingConfidence: 0.66,
      selfieMode: true,
    });

    this.hands.onResults((results) => this.handleResults(results));
    this.Camera = Camera;
    this.ready = true;
  }

  async start() {
    if (!this.ready) await this.init();
    if (this.running) return;
    this.camera = new this.Camera(this.video, {
      width: 960,
      height: 720,
      onFrame: async () => {
        if (this.running) await this.hands.send({ image: this.video });
      },
    });
    await this.camera.start();
    this.running = true;
  }

  stop() {
    this.running = false;
    const stream = this.video.srcObject;
    if (stream) stream.getTracks().forEach((track) => track.stop());
    this.video.srcObject = null;
  }

  handleResults(results) {
    const width = this.video.videoWidth || 960;
    const height = this.video.videoHeight || 720;
    const handedness = results.multiHandedness || [];
    const hands = (results.multiHandLandmarks || []).map((landmarks, index) => ({
      landmarks,
      points: landmarks.map((point) => normalizeLandmark(point, width, height)),
      label: handedness[index]?.label || "Hand",
      score: handedness[index]?.score || 0.72,
    }));

    this.onResults({
      hands,
      image: results.image,
      width,
      height,
      confidence: hands.length ? hands.reduce((sum, hand) => sum + hand.score, 0) / hands.length : 0,
    });
  }
}
