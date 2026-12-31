import { useEffect, useRef, useState } from "react";
import type { Mesh, MeshStandardMaterial, Object3D, PerspectiveCamera, Scene, WebGLRenderer } from "three";

interface TutorAvatar3DProps {
  mood?: string;
  speaking?: boolean;
  gesture?: string;
  gestureKey?: number;
  anger?: number;
  className?: string;
}

interface Nodes {
  root: Object3D;
  body: Object3D;
  browL: Object3D;
  browR: Object3D;
  eyeL: Object3D;
  eyeR: Object3D;
  mouthSmile: Object3D;
  mouthFlat: Object3D;
  mouthAngry: Object3D;
  mouthOpen: Object3D;
  armL: Object3D;
  armR: Object3D;
}

export function TutorAvatar3D({ mood = "neutral", speaking = false, gesture = "idle", gestureKey = 0, anger = 2, className = "" }: TutorAvatar3DProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [failed, setFailed] = useState(false);
  const moodRef = useRef(mood);
  const speakingRef = useRef(speaking);
  const gestureRef = useRef(gesture);
  const gestureStartRef = useRef(0);
  const angerRef = useRef(anger);
  const sceneRef = useRef<{
    renderer: WebGLRenderer;
    camera: PerspectiveCamera;
    scene: Scene;
    nodes: Nodes;
    bodyMats: MeshStandardMaterial[];
    glow: { intensity: number };
    THREE: typeof import("three");
  } | null>(null);

  useEffect(() => {
    moodRef.current = mood;
  }, [mood]);

  useEffect(() => {
    speakingRef.current = speaking;
  }, [speaking]);
  useEffect(() => { angerRef.current = anger; }, [anger]);

  useEffect(() => {
    if (gesture && gesture !== "idle") {
      gestureRef.current = gesture;
      gestureStartRef.current = performance.now();
    }
    // gestureKey retriggers the same gesture from a new reply.
  }, [gesture, gestureKey]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let disposed = false;
    let raf = 0;
    let resizeObserver: ResizeObserver | null = null;

    void (async () => {
      try {
        const THREE = await import("three");
        const { GLTFLoader } = await import("three/examples/jsm/loaders/GLTFLoader.js");
        if (disposed || !hostRef.current) return;
        const width = host.clientWidth || 260;
        const height = host.clientHeight || 260;
        const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "high-performance" });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(width, height, false);
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.05;
        renderer.setClearColor(0x000000, 0);
        renderer.domElement.style.width = "100%";
        renderer.domElement.style.height = "100%";
        renderer.domElement.style.display = "block";
        host.appendChild(renderer.domElement);

        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(32, width / height, 0.1, 50);
        camera.position.set(0, 1.0, 5.35);
        camera.lookAt(0, 0.9, 0);
        scene.add(new THREE.HemisphereLight(0xfff1df, 0x1a0b08, 2.3));
        const key = new THREE.DirectionalLight(0xfff1dc, 3.0);
        key.position.set(3.2, 5, 6);
        scene.add(key);
        const rim = new THREE.DirectionalLight(0xff5a32, 2.1);
        rim.position.set(-3.5, 2.2, -4);
        scene.add(rim);
        const fill = new THREE.DirectionalLight(0xffc9aa, 0.8);
        fill.position.set(-4, 1.2, 4);
        scene.add(fill);
        const glowLight = new THREE.PointLight(0xff2a12, 0, 5.5);
        glowLight.position.set(0, 1.0, 1.5);
        scene.add(glowLight);

        const loader = new GLTFLoader();
        const gltf = await loader.loadAsync("/models/angry-tutor.glb");
        if (disposed) {
          renderer.dispose();
          return;
        }
        scene.add(gltf.scene);
        const get = (name: string) => gltf.scene.getObjectByName(name) ?? gltf.scene;
        const bodyMats: MeshStandardMaterial[] = [];
        gltf.scene.traverse((obj) => {
          const mesh = obj as Mesh;
          if (!mesh.isMesh) return;
          const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (const mat of materials) {
            if (mat && (mat as MeshStandardMaterial).isMeshStandardMaterial) {
              const standard = mat as MeshStandardMaterial;
              if (standard.name === "AngryBodyRedOrange" && !bodyMats.includes(standard)) {
                standard.emissive.set("#ff2a00");
                standard.emissiveIntensity = 0.08;
                bodyMats.push(standard);
              }
            }
          }
        });
        const nodes: Nodes = {
          root: get("CharacterRoot"),
          body: get("Body"),
          browL: get("BrowL"),
          browR: get("BrowR"),
          eyeL: get("EyeL"),
          eyeR: get("EyeR"),
          mouthSmile: get("MouthSmile"),
          mouthFlat: get("MouthFlat"),
          mouthAngry: get("MouthAngry"),
          mouthOpen: get("MouthOpen"),
          armL: get("ArmL"),
          armR: get("ArmR"),
        };
        for (const mouth of [nodes.mouthSmile, nodes.mouthFlat, nodes.mouthAngry, nodes.mouthOpen]) {
          mouth.scale.setScalar(0.001);
        }
        nodes.mouthSmile.scale.setScalar(1);
        const state = { browL: 0, browLz: 0, browR: 0, browRz: 0, eyeY: 1, smile: 1, flat: 0.001, angryM: 0.001, open: 0.001, armLz: 0, armRz: 0, armLx: 0, armRx: 0, leanX: 0, leanZ: 0, glow: 0.08, scale: 1 };
        sceneRef.current = { renderer, camera, scene, nodes, bodyMats, glow: { intensity: 0 }, THREE };
        let last = performance.now();
        let blinkUntil = 0;
        let nextBlink = performance.now() + 2800 + Math.random() * 1400;

        const animate = (now: number) => {
          if (disposed) return;
          raf = requestAnimationFrame(animate);
          const dt = Math.min(0.05, (now - last) / 1000);
          last = now;
          const t = now / 1000;
          const currentMood = moodRef.current;
          const isSpeaking = speakingRef.current;
          const smooth = 1 - Math.exp(-dt * 10);
          const fast = 1 - Math.exp(-dt * 18);
          const angry = currentMood === "angry" || currentMood === "stern";
          const angerBoost = Math.max(0, Math.min(1, (angerRef.current - 2) / 3));
          if (now > nextBlink) {
            blinkUntil = now + 120;
            nextBlink = now + 2600 + Math.random() * 2400;
          }
          const blink = now < blinkUntil ? 0.14 : 1;
          let browLz = 0, browRz = 0, browY = 0;
          if (currentMood === "angry") { browLz = -0.44; browRz = 0.44; browY = -0.045; }
          else if (currentMood === "stern") { browLz = -0.3; browRz = 0.3; browY = -0.03; }
          else if (currentMood === "pleased" || currentMood === "encouraging") { browLz = 0.12; browRz = -0.12; browY = 0.028; }
          else if (currentMood === "sarcastic") { browLz = -0.08; browRz = 0.32; browY = 0.02; }
          else if (currentMood === "thinking") { browLz = 0.14; browRz = -0.06; browY = 0.035; }

          const eyeTarget = currentMood === "pleased" || currentMood === "encouraging" ? 0.72 : currentMood === "angry" ? 0.86 : 1;
          let smileTarget = 0.001, flatTarget = 0.001, angryTarget = 0.001, openTarget = 0.001;
          if (isSpeaking) {
            openTarget = 0.72 + 0.34 * Math.abs(Math.sin(t * 9.5));
            if (currentMood === "angry") openTarget = 1 + 0.25 * Math.abs(Math.sin(t * 10));
          } else if (currentMood === "angry") angryTarget = 1;
          else if (currentMood === "stern") flatTarget = 1;
          else if (currentMood === "thinking") openTarget = 0.62;
          else smileTarget = 1;

          const elapsed = (now - gestureStartRef.current) / 1000;
          const gestureName = gestureRef.current;
          const rawWeight = gestureName !== "idle" && elapsed >= 0 && elapsed < 1.25 ? 1 - elapsed / 1.25 : 0;
          const weight = rawWeight * rawWeight * (3 - 2 * rawWeight);
          if (gestureName !== "idle" && elapsed >= 1.25) gestureRef.current = "idle";

          let armLz = angry ? -0.2 : 0.02;
          let armRz = angry ? 0.2 : -0.02;
          let armLx = angry ? -0.12 : 0;
          let armRx = angry ? -0.12 : 0;
          let bounce = 0;
          if (weight > 0) {
            if (gestureName === "point") { armRz += 1.05 * weight; armRx += -0.75 * weight; bounce += 0.025 * weight; }
            else if (gestureName === "flare") { armLz -= 1.3 * weight; armRz += 1.3 * weight; armLx -= 0.45 * weight; armRx -= 0.45 * weight; bounce += Math.sin(weight * Math.PI) * 0.11; }
            else if (gestureName === "wave") { armRz += 1.3 * weight + Math.sin(t * 17) * 0.28 * weight; armRx -= 0.25 * weight; }
            else if (gestureName === "laugh") { bounce += Math.abs(Math.sin(t * 15)) * 0.08 * weight; }
            else if (gestureName === "shrug") { armLz -= 0.9 * weight; armRz += 0.9 * weight; armLx -= 0.2 * weight; armRx -= 0.2 * weight; bounce += 0.02 * weight; }
            else if (gestureName === "nod") { bounce += Math.sin(t * 13) * 0.045 * weight; }
            else if (gestureName === "lean") { bounce += 0.01 * weight; }
          }

          state.browL += (browLz - state.browL) * smooth;
          state.browR += (browRz - state.browR) * smooth;
          state.browLz += ((browY + (weight > 0 && gestureName === "shrug" ? 0.05 * weight : 0)) - state.browLz) * smooth;
          state.browRz += ((browY + (weight > 0 && gestureName === "shrug" ? 0.05 * weight : 0)) - state.browRz) * smooth;
          state.eyeY += (eyeTarget * blink - state.eyeY) * fast;
          state.smile += (smileTarget - state.smile) * fast;
          state.flat += (flatTarget - state.flat) * fast;
          state.angryM += (angryTarget - state.angryM) * fast;
          state.open += (openTarget - state.open) * fast;
          state.armLz += (armLz - state.armLz) * smooth;
          state.armRz += (armRz - state.armRz) * smooth;
          state.armLx += (armLx - state.armLx) * smooth;
          state.armRx += (armRx - state.armRx) * smooth;
          const leanX = currentMood === "angry" ? 0.12 : currentMood === "stern" ? 0.065 : currentMood === "pleased" || currentMood === "encouraging" ? -0.02 : currentMood === "sarcastic" ? -0.045 : 0;
          const leanZ = currentMood === "sarcastic" ? -0.08 : currentMood === "thinking" ? 0.07 : currentMood === "angry" ? Math.sin(t * 2.2) * 0.015 : 0;
          state.leanX += (leanX - state.leanX) * smooth;
          state.leanZ += ((leanZ + (weight > 0 && gestureName === "lean" ? 0.12 * weight : 0)) - state.leanZ) * smooth;
          const glowTarget = (currentMood === "angry" ? 0.3 + 0.12 * Math.sin(t * 6.2) : currentMood === "stern" ? 0.14 : 0.05) + angerBoost * 0.22 + (weight > 0 && gestureName === "flare" ? 0.5 * weight : 0);
          state.glow += (glowTarget - state.glow) * fast;
          bodyMats.forEach((mat) => { mat.emissiveIntensity = state.glow; });
          const rootPulse = 1 + Math.sin(t * 1.9) * 0.012 + angerBoost * 0.02 * Math.sin(t * 8.5) + (weight > 0 && gestureName === "flare" ? 0.045 * weight : 0);
          state.scale += (rootPulse - state.scale) * smooth;

          const { root, browL, browR, eyeL, eyeR, mouthSmile, mouthFlat, mouthAngry, mouthOpen, armL, armR } = nodes;
          root.position.y = Math.sin(t * 1.9) * 0.022 + bounce;
          root.position.x = Math.sin(t * 43) * 0.007 * angerBoost * (isSpeaking ? 1 : 0.55);
          root.rotation.x = state.leanX;
          root.rotation.z = state.leanZ + Math.sin(t * 0.9) * 0.012;
          root.scale.set(state.scale, state.scale, state.scale);
          browL.rotation.z = state.browL;
          browR.rotation.z = state.browR;
          browL.position.y = 1.29 + state.browLz;
          browR.position.y = 1.29 + state.browRz;
          eyeL.scale.y = state.eyeY;
          eyeR.scale.y = state.eyeY;
          mouthSmile.scale.setScalar(Math.max(0.001, state.smile));
          mouthSmile.rotation.z += ((currentMood === "sarcastic" ? -0.2 : 0) - mouthSmile.rotation.z) * smooth;
          mouthFlat.scale.setScalar(Math.max(0.001, state.flat));
          mouthAngry.scale.setScalar(Math.max(0.001, state.angryM));
          mouthOpen.scale.setScalar(Math.max(0.001, state.open));
          armL.rotation.z = state.armLz;
          armR.rotation.z = state.armRz;
          armL.rotation.x = state.armLx;
          armR.rotation.x = state.armRx;
          if (sceneRef.current) sceneRef.current.glow.intensity = state.glow;
          glowLight.intensity = state.glow * 10;
          renderer.render(scene, camera);
        };
        raf = requestAnimationFrame(animate);

        resizeObserver = new ResizeObserver(() => {
          if (disposed || !hostRef.current) return;
          const w = hostRef.current.clientWidth || width;
          const h = hostRef.current.clientHeight || height;
          renderer.setSize(w, h, false);
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
        });
        resizeObserver.observe(host);
      } catch {
        if (!disposed) setFailed(true);
      }
    })();

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      resizeObserver?.disconnect();
      const current = sceneRef.current;
      if (current) {
        current.renderer.dispose();
        current.renderer.domElement.remove();
        sceneRef.current = null;
      }
    };
  }, []);

  if (failed) {
    return (
      <div className={`flex items-center justify-center ${className}`}>
        <img src="/models/angry-tutor-preview.png" alt="Angry-тренер" className="h-full w-full object-contain" />
      </div>
    );
  }
  return <div ref={hostRef} className={`relative ${className}`} aria-label="3D-ассистент Angry-режим" role="img" />;
}
