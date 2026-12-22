// Single-draw-call instanced wind streaks gliding downwind around the player's ship.
import * as THREE from 'three';

const COUNT = 48;
const SPAN_X = 24;
const SPAN_Z = 18;

interface Streak {
  x: number;
  z: number;
  y: number;
  len: number;
  phase: number;
}

export class WindStreaks {
  readonly mesh: THREE.InstancedMesh;
  private readonly mat: THREE.MeshBasicMaterial;
  private readonly geo: THREE.PlaneGeometry;
  private readonly streaks: Streak[] = [];
  private readonly dummy = new THREE.Object3D();

  constructor() {
    this.geo = new THREE.PlaneGeometry(1, 0.045);
    this.geo.rotateX(-Math.PI / 2);
    this.mat = new THREE.MeshBasicMaterial({
      color: '#f4efe2',
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });
    this.mat.name = 'sea:windStreaks';
    this.mesh = new THREE.InstancedMesh(this.geo, this.mat, COUNT);
    this.mesh.name = 'wind-streaks';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;

    // Deterministic seeded layout around origin
    let s = 1337;
    const rand = () => {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 4294967296;
    };
    for (let i = 0; i < COUNT; i++) {
      this.streaks.push({
        x: (rand() - 0.5) * SPAN_X,
        z: (rand() - 0.5) * SPAN_Z,
        y: 0.25 + rand() * 0.65,
        len: 0.55 + rand() * 0.75,
        phase: rand() * Math.PI * 2,
      });
    }
  }

  update(
    dt: number,
    shipX: number,
    shipZ: number,
    windToX: number,
    windToZ: number,
    windForce: number,
    daylightLight: number,
    simTime: number,
  ): void {
    const active = Math.max(0, Math.min(1, windForce / 6));
    if (active <= 0.01) {
      this.mesh.visible = false;
      return;
    }
    this.mesh.visible = true;
    this.mat.opacity = (0.14 + 0.16 * active) * (0.45 + 0.55 * daylightLight);
    const yaw = Math.atan2(-windToZ, windToX);
    const speed = 1.6 + windForce * 0.85;
    const halfX = SPAN_X / 2;
    const halfZ = SPAN_Z / 2;

    for (let i = 0; i < COUNT; i++) {
      const st = this.streaks[i];
      st.x += windToX * speed * dt;
      st.z += windToZ * speed * dt;
      while (st.x > halfX) st.x -= SPAN_X;
      while (st.x < -halfX) st.x += SPAN_X;
      while (st.z > halfZ) st.z -= SPAN_Z;
      while (st.z < -halfZ) st.z += SPAN_Z;

      const pulse = 0.5 + 0.5 * Math.sin(simTime * 2.2 + st.phase);
      this.dummy.position.set(shipX + st.x, st.y, shipZ + st.z);
      this.dummy.rotation.set(0, yaw, 0);
      this.dummy.scale.set(st.len * (0.7 + 0.6 * active) * (0.65 + 0.35 * pulse), 1, 1);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.geo.dispose();
    this.mat.dispose();
  }
}
