import { SoundEngine } from "./audio.js";
import { EffectsEngine } from "./effects.js";
import { GestureRecognizer } from "./gestures.js";
import { HandTracker } from "./handTracking.js";
import { UIController } from "./ui.js";

const canvas = document.querySelector("#vfx-canvas");
const video = document.querySelector("#webcam");
const cameraCard = document.querySelector("#camera-card");
const debugCanvas = document.querySelector("#debug-canvas");

const effects = new EffectsEngine(canvas);
const recognizer = new GestureRecognizer();
const sound = new SoundEngine();
const ui = new UIController({ cameraCard, debugCanvas, video });

let latestFrame = { hands: [], confidence: 0, width: 960, height: 720 };
let latestGestures = recognizer.analyze(latestFrame);
let running = false;
let lastFpsTime = performance.now();
let frameCounter = 0;
let fps = 60;

const tracker = new HandTracker(video, (frame) => {
  latestFrame = frame;
  latestGestures = recognizer.analyze(frame);
  effects.update(latestGestures, frame, sound);
  ui.drawDebug(frame);
});

ui.bindControls({
  onCamera: async () => {
    if (running) {
      tracker.stop();
      running = false;
      ui.setCameraRunning(false);
      return;
    }

    try {
      ui.setStatus("Loading hand tracker...");
      await tracker.start();
      running = true;
      sound.resume();
      ui.setCameraRunning(true);
    } catch (error) {
      tracker.stop();
      running = false;
      ui.setStatus("Camera or tracker could not start. Check browser permissions.");
    }
  },
  onDebug: () => ui.drawDebug(latestFrame),
  onSound: (enabled) => sound.setEnabled(enabled),
});

function animate() {
  requestAnimationFrame(animate);
  frameCounter += 1;
  const now = performance.now();
  if (now - lastFpsTime > 500) {
    fps = (frameCounter * 1000) / (now - lastFpsTime);
    frameCounter = 0;
    lastFpsTime = now;
  }

  effects.render();
  ui.updateMetrics({
    fps,
    confidence: latestFrame.confidence || 0,
    hands: latestFrame.hands?.length || 0,
    gestures: latestGestures,
  });
}

animate();
