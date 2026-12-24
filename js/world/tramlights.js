import * as THREE from 'three';

// Tramvayın gerçek ışıkları: far ve kabin lambası. Dünyada tek takım vardır, oyuncunun tramvayı onu taşır.
// Işık sayısı hiç değişmemeli: her yeni ışık bütün gölgelendiricileri yeniden derletir, sayfa donar ya da çöker.
export class TramLights {
  constructor(scene) {
    this.scene = scene;
    this.spot = new THREE.SpotLight(0xfff0d6, 0, 75, 0.42, 0.75, 1.3);
    this.cab = new THREE.PointLight(0xffe3bd, 0, 3.4, 1.4);
    this.owner = null;
    this.release(null);
  }

  // Işıkları tramvayın ön gövdesine takar
  attach(owner, node, spotAt, targetAt, cabAt) {
    this.owner = owner;
    this.spot.intensity = 0;
    this.cab.intensity = 0;
    this.spot.position.set(...spotAt);
    this.spot.target.position.set(...targetAt);
    this.cab.position.set(...cabAt);
    node.add(this.spot, this.spot.target, this.cab);
  }

  // Tramvay kaldırılınca ışıklar sönük olarak sahnede kalır
  release(owner) {
    if (this.owner !== owner) return;
    this.owner = null;
    this.spot.intensity = 0;
    this.cab.intensity = 0;
    this.scene.add(this.spot, this.spot.target, this.cab);
  }
}
