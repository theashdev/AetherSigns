import * as THREE from "https://unpkg.com/three@0.164.1/build/three.module.js";
import { Cooldown, lerp, smoothValue } from "./utils.js";

const COLORS = {
  cyan: new THREE.Color("#58f7ff"),
  magenta: new THREE.Color("#ff3cf4"),
  red: new THREE.Color("#ff3d2e"),
  orange: new THREE.Color("#ff9d24"),
  pink: new THREE.Color("#ff5da8"),
  white: new THREE.Color("#ffffff"),
};

function makeCircleTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 58);
  gradient.addColorStop(0, "rgba(255,255,255,1)");
  gradient.addColorStop(0.32, "rgba(255,255,255,.5)");
  gradient.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(canvas);
}

function makeBrushTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < 42; i++) {
    const alpha = 0.06 + Math.random() * 0.13;
    const y = 18 + Math.random() * 58;
    const h = 8 + Math.random() * 28;
    const gradient = ctx.createLinearGradient(0, y, canvas.width, y);
    gradient.addColorStop(0, `rgba(255,255,255,0)`);
    gradient.addColorStop(0.18, `rgba(255,255,255,${alpha})`);
    gradient.addColorStop(0.78, `rgba(255,255,255,${alpha * 1.25})`);
    gradient.addColorStop(1, `rgba(255,255,255,0)`);
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.ellipse(canvas.width * 0.5, y, canvas.width * (0.38 + Math.random() * 0.18), h, Math.random() * 0.08, 0, Math.PI * 2);
    ctx.fill();
  }
  return new THREE.CanvasTexture(canvas);
}

function makeRetroSunTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  const gradient = ctx.createRadialGradient(128, 128, 0, 128, 128, 118);
  gradient.addColorStop(0, "rgba(255,214,106,.9)");
  gradient.addColorStop(0.42, "rgba(255,75,56,.72)");
  gradient.addColorStop(0.78, "rgba(255,45,148,.24)");
  gradient.addColorStop(1, "rgba(255,45,148,0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 256, 256);
  ctx.globalCompositeOperation = "destination-out";
  for (let y = 102; y < 210; y += 18) {
    ctx.fillRect(0, y, 256, 7 + (y - 102) * 0.04);
  }
  return new THREE.CanvasTexture(canvas);
}

export class EffectsEngine {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.8));
    this.renderer.setClearColor(0x000000, 0);
    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(0, innerWidth, innerHeight, 0, -1000, 1000);
    this.clock = new THREE.Clock();
    this.cooldown = new Cooldown({ torii: 4600, heart: 950, circle: 120 });
    this.particleTexture = makeCircleTexture();
    this.brushTexture = makeBrushTexture();
    this.retroSunTexture = makeRetroSunTexture();
    this.effects = [];
    this.ringState = null;
    this.shake = 0;
    this.resize();
    addEventListener("resize", () => this.resize());
    this.seedAmbient();
  }

  resize() {
    this.width = innerWidth;
    this.height = innerHeight;
    this.renderer.setSize(this.width, this.height, false);
    this.camera.left = 0;
    this.camera.right = this.width;
    this.camera.top = 0;
    this.camera.bottom = this.height;
    this.camera.updateProjectionMatrix();
  }

  mapPoint(point, frame) {
    const sx = this.width / (frame.width || 960);
    const sy = this.height / (frame.height || 720);
    return new THREE.Vector3(point.x * sx, point.y * sy, 0);
  }

  seedAmbient() {
    const geometry = new THREE.BufferGeometry();
    const count = 900;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = Math.random() * innerWidth;
      positions[i * 3 + 1] = Math.random() * innerHeight;
      positions[i * 3 + 2] = -80 - Math.random() * 120;
      const color = Math.random() > 0.65 ? COLORS.red : COLORS.cyan;
      colors.set([color.r, color.g, color.b], i * 3);
    }
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    const material = new THREE.PointsMaterial({
      size: 2.2,
      map: this.particleTexture,
      vertexColors: true,
      transparent: true,
      opacity: 0.36,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.ambient = new THREE.Points(geometry, material);
    this.scene.add(this.ambient);
  }

  update(gestures, frame, sound) {
    const now = performance.now();
    if (gestures.torii.active && this.cooldown.ready("torii", now)) {
      this.cooldown.trigger("torii", now);
      this.spawnTorii(gestures.torii.center ? this.mapPoint(gestures.torii.center, frame) : null);
      sound.play("torii");
    }
    if (gestures.heart.active && this.cooldown.ready("heart", now)) {
      this.cooldown.trigger("heart", now);
      this.spawnHeart(gestures.heart.center ? this.mapPoint(gestures.heart.center, frame) : null);
      sound.play("heart");
    }
    if (gestures.circle.score > 0.55 && gestures.circle.center) {
      this.updateRing(gestures.circle, frame, now, sound);
    } else if (this.ringState) {
      this.ringState.targetOpacity = 0;
    }
  }

  updateRing(circle, frame, now, sound) {
    const target = this.mapPoint(circle.center, frame);
    const radius = circle.radius * Math.min(this.width / (frame.width || 960), this.height / (frame.height || 720));
    if (!this.ringState) {
      this.ringState = this.createRing();
      sound.play("circle");
    }
    if (circle.active && this.cooldown.ready("circle", now)) {
      this.cooldown.trigger("circle", now);
      this.spawnSparks(target, 18, COLORS.cyan, 0.72);
    }
    this.ringState.center = smoothValue(this.ringState.center, target, 0.24);
    this.ringState.radius = lerp(this.ringState.radius || radius, radius, 0.2);
    this.ringState.angle = lerp(this.ringState.angle || circle.angle, circle.angle, 0.18);
    this.ringState.targetOpacity = Math.min(1, circle.score * 1.3);
  }

  createRing() {
    const group = new THREE.Group();
    const outer = new THREE.Mesh(
      new THREE.TorusGeometry(1, 0.035, 12, 128),
      new THREE.MeshBasicMaterial({
        color: COLORS.cyan,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
      }),
    );
    const inner = new THREE.Mesh(
      new THREE.TorusGeometry(0.72, 0.018, 8, 96),
      new THREE.MeshBasicMaterial({
        color: COLORS.magenta || COLORS.pink,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
      }),
    );
    group.add(outer, inner);
    this.scene.add(group);
    return { group, outer, inner, opacity: 0, radius: 90, angle: 0, targetOpacity: 0 };
  }

  spawnTorii(center) {
    const group = new THREE.Group();
    group.position.set(center?.x || this.width * 0.5, center?.y || this.height * 0.53, 0);
    group.scale.set(0.08, 0.08, 1);
    this.scene.add(group);

    const sun = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.retroSunTexture,
        color: COLORS.white,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    sun.position.set(0, -84, -16);
    sun.scale.set(620, 620, 1);
    group.add(sun);

    const redMat = new THREE.MeshBasicMaterial({ color: COLORS.red, transparent: true, opacity: 0, blending: THREE.AdditiveBlending });
    const emberMat = new THREE.MeshBasicMaterial({ color: COLORS.orange, transparent: true, opacity: 0, blending: THREE.AdditiveBlending });
    const shadowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color("#230815"), transparent: true, opacity: 0 });
    const beam = (w, h, x, y, mat = redMat, jitter = 0) => {
      const shape = new THREE.Shape();
      const rough = Math.max(2, jitter);
      shape.moveTo(-w * 0.5 - Math.random() * rough, -h * 0.5 + Math.random() * rough);
      shape.lineTo(w * 0.5 + Math.random() * rough, -h * 0.5 + Math.random() * rough);
      shape.lineTo(w * 0.5 - Math.random() * rough, h * 0.5 + Math.random() * rough);
      shape.lineTo(-w * 0.5 + Math.random() * rough, h * 0.5 - Math.random() * rough);
      shape.closePath();
      const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape), mat.clone());
      mesh.position.set(x, y, jitter ? Math.random() * 2 : 0);
      group.add(mesh);
      return mesh;
    };

    const pieces = [
      beam(440, 38, 0, -160, redMat, 10),
      beam(530, 24, 0, -205, emberMat, 8),
      beam(62, 334, -152, 10, redMat, 9),
      beam(62, 334, 152, 10, redMat, 9),
      beam(292, 26, 0, -94, emberMat, 6),
      beam(40, 122, -62, 30, shadowMat, 5),
      beam(40, 122, 62, 30, shadowMat, 5),
    ];

    const brushStrokes = [];
    for (let i = 0; i < 28; i++) {
      const sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.brushTexture,
          color: Math.random() > 0.42 ? COLORS.orange : COLORS.red,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      sprite.position.set((Math.random() - 0.5) * 560, -220 + Math.random() * 430, -8 + Math.random() * 4);
      sprite.scale.set(120 + Math.random() * 300, 26 + Math.random() * 66, 1);
      sprite.rotation.z = (Math.random() - 0.5) * 0.45;
      group.add(sprite);
      brushStrokes.push(sprite);
    }

    const fog = [];
    for (let i = 0; i < 36; i++) {
      const sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.particleTexture,
          color: i % 3 === 0 ? COLORS.magenta : COLORS.cyan,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      sprite.position.set((Math.random() - 0.5) * 680, -20 + Math.random() * 240, -24);
      sprite.scale.setScalar(70 + Math.random() * 150);
      group.add(sprite);
      fog.push(sprite);
    }

    const effect = {
      type: "torii",
      group,
      pieces,
      brushStrokes,
      fog,
      sun,
      age: 0,
      life: 6.6,
      update: (dt) => {
        effect.age += dt;
        const t = Math.min(1, effect.age / 1.4);
        const open = Math.min(1, Math.max(0, (effect.age - 1.0) / 2.35));
        const fade = Math.max(0, 1 - Math.max(0, effect.age - 5.5) * 0.9);
        const paintIn = 1 - Math.pow(1 - t, 3);
        group.scale.setScalar(0.08 + paintIn * 0.94);
        group.rotation.z = Math.sin(effect.age * 1.6) * 0.004;
        group.position.y += Math.sin(effect.age * 1.3) * 0.07;
        sun.material.opacity = Math.min(0.58, t * 0.58) * fade;
        sun.rotation.z += dt * 0.035;
        pieces.forEach((piece, index) => {
          const stagger = Math.max(0, Math.min(1, (effect.age - index * 0.08) / 0.8));
          piece.material.opacity = Math.min(1, stagger * 1.35) * fade;
          piece.scale.x = 0.2 + stagger * 0.8;
          piece.rotation.z = Math.sin(effect.age * 5 + index * 1.7) * 0.01;
        });
        pieces[2].position.x = -152 - open * 58;
        pieces[3].position.x = 152 + open * 58;
        pieces[0].position.y = -160 - Math.sin(open * Math.PI) * 14;
        pieces[1].position.y = -205 - Math.sin(open * Math.PI) * 22;
        brushStrokes.forEach((stroke, index) => {
          const wave = Math.sin(effect.age * 2.2 + index) * 0.06;
          stroke.material.opacity = Math.min(0.34, (t - index * 0.009) * 0.7) * fade;
          stroke.position.x += Math.sin(effect.age + index) * 0.08;
          stroke.rotation.z += wave * dt;
        });
        fog.forEach((wisp, index) => {
          wisp.material.opacity = Math.min(0.22, t * 0.2 + open * 0.12) * fade;
          wisp.position.x += Math.sin(effect.age * 0.8 + index) * 0.18 + open * 0.28;
          wisp.position.y -= dt * (6 + index % 5);
          wisp.scale.x *= 1.0007;
        });
        this.shake = Math.max(this.shake, (1 - open) * 6 + Math.sin(open * Math.PI) * 4);
        if (Math.random() < 0.82) this.spawnSparks(group.position, 6, Math.random() > 0.5 ? COLORS.red : COLORS.orange, 1.55);
        if (Math.random() < 0.16) this.spawnSparks(new THREE.Vector3(group.position.x + (Math.random() - 0.5) * 360, group.position.y - 100 + Math.random() * 170, 0), 10, COLORS.magenta, 0.7);
        if (effect.age > effect.life) this.removeEffect(effect);
      },
    };
    this.effects.push(effect);
    this.spawnSparks(group.position, 240, COLORS.orange, 3.7);
    this.spawnRipple(group.position, COLORS.red);
  }

  spawnHeart(center) {
    const group = new THREE.Group();
    group.position.copy(center || new THREE.Vector3(this.width * 0.5, this.height * 0.45, 0));
    this.scene.add(group);

    const shape = new THREE.Shape();
    shape.moveTo(0, 25);
    shape.bezierCurveTo(-80, -35, -75, -112, 0, -58);
    shape.bezierCurveTo(75, -112, 80, -35, 0, 25);
    const mesh = new THREE.Mesh(
      new THREE.ShapeGeometry(shape),
      new THREE.MeshBasicMaterial({ color: COLORS.pink, transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending }),
    );
    group.add(mesh);
    const effect = {
      type: "heart",
      group,
      age: 0,
      life: 2.4,
      update: (dt) => {
        effect.age += dt;
        const pulse = 1 + Math.sin(effect.age * 12) * 0.08;
        group.scale.setScalar(pulse * (0.75 + effect.age * 0.16));
        group.position.y -= dt * 54;
        mesh.material.opacity = Math.max(0, 0.82 - effect.age / effect.life);
        if (Math.random() < 0.55) this.spawnSparks(group.position, 4, COLORS.pink, 0.6);
        if (effect.age > effect.life) this.removeEffect(effect);
      },
    };
    this.effects.push(effect);
    this.spawnRipple(group.position, COLORS.pink);
  }

  spawnRipple(center, color) {
    const mesh = new THREE.Mesh(
      new THREE.RingGeometry(0.8, 1, 96),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.52, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
    );
    mesh.position.copy(center);
    this.scene.add(mesh);
    const effect = {
      mesh,
      age: 0,
      life: 1.15,
      update: (dt) => {
        effect.age += dt;
        const s = effect.age * 160;
        mesh.scale.set(s, s, 1);
        mesh.material.opacity = Math.max(0, 0.52 - effect.age * 0.48);
        if (effect.age > effect.life) this.removeEffect(effect);
      },
    };
    this.effects.push(effect);
  }

  spawnSparks(center, count, color, force) {
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(count * 3);
    const velocities = [];
    for (let i = 0; i < count; i++) {
      positions[i * 3] = center.x + (Math.random() - 0.5) * 30;
      positions[i * 3 + 1] = center.y + (Math.random() - 0.5) * 30;
      velocities.push(new THREE.Vector2((Math.random() - 0.5) * 150 * force, (Math.random() - 0.5) * 150 * force));
    }
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const material = new THREE.PointsMaterial({
      color,
      size: 6,
      map: this.particleTexture,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const points = new THREE.Points(geometry, material);
    this.scene.add(points);
    const effect = {
      points,
      velocities,
      age: 0,
      life: 1.1 + Math.random() * 0.5,
      update: (dt) => {
        effect.age += dt;
        const pos = geometry.attributes.position.array;
        for (let i = 0; i < count; i++) {
          pos[i * 3] += velocities[i].x * dt;
          pos[i * 3 + 1] += velocities[i].y * dt;
          velocities[i].multiplyScalar(0.986);
        }
        geometry.attributes.position.needsUpdate = true;
        material.opacity = Math.max(0, 0.85 - effect.age / effect.life);
        if (effect.age > effect.life) this.removeEffect(effect);
      },
    };
    this.effects.push(effect);
  }

  removeEffect(effect) {
    this.effects = this.effects.filter((item) => item !== effect);
    const object = effect.group || effect.mesh || effect.points;
    if (object) this.scene.remove(object);
  }

  render() {
    const dt = Math.min(0.033, this.clock.getDelta());
    const elapsed = this.clock.elapsedTime;
    const pos = this.ambient.geometry.attributes.position.array;
    for (let i = 0; i < pos.length / 3; i++) {
      pos[i * 3 + 1] += (0.12 + (i % 7) * 0.018) * (1 + Math.sin(elapsed + i) * 0.3);
      if (pos[i * 3 + 1] > this.height + 24) pos[i * 3 + 1] = -24;
    }
    this.ambient.geometry.attributes.position.needsUpdate = true;

    if (this.ringState) {
      const r = this.ringState;
      r.opacity = lerp(r.opacity, r.targetOpacity, 0.16);
      r.group.position.copy(r.center || new THREE.Vector3(this.width * 0.5, this.height * 0.5, 0));
      r.group.scale.set(r.radius, r.radius * (0.82 + Math.sin(elapsed * 7) * 0.035), 1);
      r.group.rotation.z = r.angle + elapsed * 0.55;
      r.outer.material.opacity = r.opacity * 0.78;
      r.inner.material.opacity = r.opacity * 0.48;
      if (r.opacity < 0.015 && r.targetOpacity === 0) {
        this.scene.remove(r.group);
        this.ringState = null;
      }
    }

    for (const effect of [...this.effects]) effect.update(dt);

    this.camera.position.x = (Math.random() - 0.5) * this.shake;
    this.camera.position.y = (Math.random() - 0.5) * this.shake;
    this.shake *= 0.86;
    this.renderer.render(this.scene, this.camera);
  }
}
