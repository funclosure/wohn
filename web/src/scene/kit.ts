// The stage (renderer, scene, camera) and the few things every part of the room is made with.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

export const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
// Wayside's light, in r187: soft shadows (PCFSoftShadowMap is gone; PCF with a radius softens them now) and a tone
// mapping that keeps the room's colours as drawn (Neutral, not ACES, which greyed the cream and the oak)
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1;

export const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xdfe8ee, 40, 300);
export const camera = new THREE.PerspectiveCamera(52, innerWidth / innerHeight, 0.03, 800);

export const oak = new THREE.MeshStandardMaterial({ color: 0xc89f72, roughness: 0.62 });
export const oakDark = new THREE.MeshStandardMaterial({ color: 0xa98057, roughness: 0.7 });
export const plaster = new THREE.MeshStandardMaterial({ color: 0xf3ede4, roughness: 0.95 });
export const floorMat = new THREE.MeshStandardMaterial({ color: 0xb9a189, roughness: 0.85 });
export const felt = (c: THREE.ColorRepresentation) => new THREE.MeshStandardMaterial({ color: c, roughness: 1 });

export function box(w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, r = 0, parent: THREE.Object3D = scene) {
  const g = r ? new RoundedBoxGeometry(w, h, d, 3, r) : new THREE.BoxGeometry(w, h, d);
  const o = new THREE.Mesh(g, m);
  o.position.set(x, y, z);
  o.castShadow = o.receiveShadow = true;
  parent.add(o);
  return o;
}

export function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  draw(c.getContext("2d")!, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
