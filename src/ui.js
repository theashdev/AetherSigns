export class UIController {
  constructor({ cameraCard, debugCanvas, video }) {
    this.debug = true;
    this.sound = true;
    this.cameraCard = cameraCard;
    this.debugCanvas = debugCanvas;
    this.video = video;
    this.ctx = debugCanvas.getContext("2d");
    this.fpsValue = document.querySelector("#fps-value");
    this.confidenceValue = document.querySelector("#confidence-value");
    this.handsValue = document.querySelector("#hands-value");
    this.statusLine = document.querySelector("#status-line");
    this.scores = {
      torii: document.querySelector("#torii-score"),
      circle: document.querySelector("#circle-score"),
      heart: document.querySelector("#heart-score"),
    };
    this.rows = {
      torii: document.querySelector('[data-gesture="torii"]'),
      circle: document.querySelector('[data-gesture="circle"]'),
      heart: document.querySelector('[data-gesture="heart"]'),
    };
    this.setupDrag();
  }

  bindControls({ onCamera, onDebug, onSound }) {
    document.querySelector("#camera-toggle").addEventListener("click", onCamera);
    document.querySelector("#debug-toggle").addEventListener("click", (event) => {
      this.debug = !this.debug;
      event.currentTarget.setAttribute("aria-pressed", String(this.debug));
      event.currentTarget.textContent = this.debug ? "Debug" : "Clean";
      onDebug(this.debug);
    });
    document.querySelector("#sound-toggle").addEventListener("click", (event) => {
      this.sound = !this.sound;
      event.currentTarget.setAttribute("aria-pressed", String(this.sound));
      event.currentTarget.textContent = this.sound ? "Sound" : "Muted";
      onSound(this.sound);
    });
  }

  setCameraRunning(running) {
    document.querySelector("#camera-toggle").textContent = running ? "Stop Camera" : "Start Camera";
    this.setStatus(running ? "Tracking hands. Cast something cinematic." : "Camera idle. Start when ready.");
  }

  setStatus(text) {
    this.statusLine.textContent = text;
  }

  updateMetrics({ fps, confidence, hands, gestures }) {
    this.fpsValue.textContent = String(Math.round(fps));
    this.confidenceValue.textContent = `${Math.round(confidence * 100)}%`;
    this.handsValue.textContent = String(hands);

    for (const name of Object.keys(this.scores)) {
      const score = gestures?.[name]?.score || 0;
      this.scores[name].textContent = `${Math.round(score * 100)}%`;
      this.rows[name].classList.toggle("active", score > 0.72);
    }
  }

  drawDebug(frame) {
    const rect = this.debugCanvas.getBoundingClientRect();
    const dpr = Math.min(devicePixelRatio, 2);
    const width = Math.max(1, Math.round(rect.width * dpr));
    const height = Math.max(1, Math.round(rect.height * dpr));
    if (this.debugCanvas.width !== width || this.debugCanvas.height !== height) {
      this.debugCanvas.width = width;
      this.debugCanvas.height = height;
    }
    this.ctx.clearRect(0, 0, width, height);
    if (!this.debug || !frame?.hands?.length) return;

    const sx = width / (frame.width || 960);
    const sy = height / (frame.height || 720);
    this.ctx.lineWidth = 2 * dpr;
    this.ctx.strokeStyle = "rgba(88,247,255,.72)";
    this.ctx.fillStyle = "rgba(255,255,255,.86)";

    for (const hand of frame.hands) {
      for (const point of hand.points) {
        this.ctx.beginPath();
        this.ctx.arc(point.x * sx, point.y * sy, 2.5 * dpr, 0, Math.PI * 2);
        this.ctx.fill();
      }
      const chains = [
        [0, 1, 2, 3, 4],
        [0, 5, 6, 7, 8],
        [0, 9, 10, 11, 12],
        [0, 13, 14, 15, 16],
        [0, 17, 18, 19, 20],
        [5, 9, 13, 17],
      ];
      for (const chain of chains) {
        this.ctx.beginPath();
        for (const [i, index] of chain.entries()) {
          const point = hand.points[index];
          if (i === 0) this.ctx.moveTo(point.x * sx, point.y * sy);
          else this.ctx.lineTo(point.x * sx, point.y * sy);
        }
        this.ctx.stroke();
      }
    }
  }

  setupDrag() {
    let offsetX = 0;
    let offsetY = 0;
    const onMove = (event) => {
      if (!this.dragging) return;
      const x = Math.min(innerWidth - this.cameraCard.offsetWidth - 8, Math.max(8, event.clientX - offsetX));
      const y = Math.min(innerHeight - this.cameraCard.offsetHeight - 8, Math.max(8, event.clientY - offsetY));
      this.cameraCard.style.left = `${x}px`;
      this.cameraCard.style.top = `${y}px`;
      this.cameraCard.style.right = "auto";
      this.cameraCard.style.bottom = "auto";
    };
    this.cameraCard.addEventListener("pointerdown", (event) => {
      this.dragging = true;
      this.cameraCard.classList.add("dragging");
      const rect = this.cameraCard.getBoundingClientRect();
      offsetX = event.clientX - rect.left;
      offsetY = event.clientY - rect.top;
      this.cameraCard.setPointerCapture(event.pointerId);
    });
    this.cameraCard.addEventListener("pointermove", onMove);
    this.cameraCard.addEventListener("pointerup", () => {
      this.dragging = false;
      this.cameraCard.classList.remove("dragging");
    });
  }
}
