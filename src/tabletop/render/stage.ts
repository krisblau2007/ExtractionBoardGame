import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { add } from '../world';
import { MAT } from './materials';

/** The renderer, and the scene with its lights and the table, kept the size of the element it is drawn in. */
export class Stage {
  readonly renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  readonly scene = new THREE.Scene();
  private sun = new THREE.DirectionalLight(0xfff1dc, 2.2);
  private resize: ResizeObserver;

  constructor(private host: HTMLElement, private camera: THREE.PerspectiveCamera) {
    this.renderer.setPixelRatio(window.devicePixelRatio);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    host.appendChild(this.canvas);

    // Soft light from every side, a sky-and-floor fill, and a sun for the shadows.
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.45;
    pmrem.dispose();
    this.scene.add(new THREE.HemisphereLight(0xcfd8e6, 0x2a2018, 0.9));
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0005;
    this.sun.shadow.normalBias = 0.02;
    this.scene.add(this.sun, this.sun.target);
    add(this.scene, new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), MAT.table, 0, -0.3, 0, undefined, false);

    this.resize = new ResizeObserver(() => this.sizeToHost());
    this.resize.observe(host);
    this.sizeToHost();
  }

  get canvas() {
    return this.renderer.domElement;
  }

  /** Points the sun's shadows at a square of the table around `centre`, `size` from its middle to each side. */
  lightArea(centre: THREE.Vector3, size: number) {
    this.sun.position.set(centre.x - 8, 18, centre.z + 6);
    this.sun.target.position.copy(centre);
    Object.assign(this.sun.shadow.camera, { left: -size, right: size, top: size, bottom: -size, near: 1, far: 60 });
    this.sun.shadow.camera.updateProjectionMatrix();
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  destroy() {
    this.resize.disconnect();
    this.scene.environment?.dispose();
    this.renderer.dispose();
    this.canvas.remove();
  }

  private sizeToHost() {
    const w = Math.max(1, this.host.clientWidth), h = Math.max(1, this.host.clientHeight);
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }
}
