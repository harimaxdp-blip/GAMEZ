import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';

export async function loadCroc(engine, url = '/models/crocodile_rigged.glb') {
  const draco = new DRACOLoader();
  draco.setDecoderPath('/draco/');

  try {
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) return false;
    const ct = res.headers.get('content-type') || '';
    if (ct.includes('text/html')) return false;

    const loader = new GLTFLoader();
    loader.setDRACOLoader(draco);
    const gltf = await loader.parseAsync(await res.arrayBuffer(), '/models/');

    const root = gltf.scene;
    const jaw = root.getObjectByName('JawUpper');
    if (engine.dead || !jaw) return false;

    engine.proc.visible = false;
    engine.base.add(root);
    engine.base.updateMatrixWorld(true);

    const inv = engine.base.matrixWorld.clone().invert();
    const teeth = [];

    root.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
      if (o.isMesh && /^Tooth_\d+$/.test(o.name)) {
        const position = new THREE.Vector3();
        const quaternion = new THREE.Quaternion();
        const scale = new THREE.Vector3();
        inv.clone().multiply(o.matrixWorld).decompose(position, quaternion, scale);
        teeth.push({ mesh: o, name: o.name, position, quaternion, scale });
      }
    });

    if (teeth.length) {
      engine.custom = teeth.sort((a, b) =>
        a.name.localeCompare(b.name, undefined, { numeric: true })
      );
    }

    engine.jaw = jaw;
    engine.jawRest = jaw.rotation.x;
    engine.jawOpen = 0;
    engine.eyes = [];

    const chomp = THREE.AnimationClip.findByName(gltf.animations, 'Chomp');
    if (chomp) {
      engine.mixer = new THREE.AnimationMixer(root);
      engine.clip = engine.mixer.clipAction(chomp);
      engine.clip.setLoop(THREE.LoopOnce);
      engine.clip.clampWhenFinished = true;
    }

    const count = engine.custom?.length || engine.teeth.length || 16;
    const pressed = engine.teeth.flatMap((t, i) => (t.userData.down ? [i] : []));
    engine.buildTeeth(count);
    engine.setTeeth(count, pressed);
    return true;
  } catch {
    return false;
  } finally {
    try { draco.dispose(); } catch {}
  }
}