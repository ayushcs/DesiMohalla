export interface BoxCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  minY: number;
  maxY: number;
}

export interface WalkableSurface {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  topY: number;
}

export class CollisionWorld {
  readonly worldLimit: number;
  readonly walls: BoxCollider[] = [];
  readonly floors: WalkableSurface[] = [];

  constructor(worldLimit = 46) {
    this.worldLimit = worldLimit;
  }

  addWall(
    minX: number,
    maxX: number,
    minZ: number,
    maxZ: number,
    minY = 0,
    maxY = 10
  ): void {
    this.walls.push({ minX, maxX, minZ, maxZ, minY, maxY });
  }

  addBox(cx: number, cz: number, w: number, d: number, height: number, baseY = 0): void {
    this.addWall(cx - w / 2, cx + w / 2, cz - d / 2, cz + d / 2, baseY, baseY + height);
  }

  addFloor(minX: number, maxX: number, minZ: number, maxZ: number, topY: number): void {
    this.floors.push({ minX, maxX, minZ, maxZ, topY });
  }

  /** Returns the highest walkable floor Y under (x, z) that is at or below feetY + stepTolerance. */
  getFloorHeight(x: number, z: number, feetY: number, stepTolerance = 0.45): number {
    let groundY = 0;
    for (let i = 0; i < this.floors.length; i++) {
      const f = this.floors[i];
      if (x >= f.minX && x <= f.maxX && z >= f.minZ && z <= f.maxZ) {
        if (f.topY <= feetY + stepTolerance && f.topY > groundY) {
          groundY = f.topY;
        }
      }
    }
    return groundY;
  }

  /** Checks if a player cylinder at (x, z, feetY) with given radius overlaps any solid wall. */
  collides(x: number, z: number, feetY: number, radius = 0.38, playerHeight = 1.7): boolean {
    if (Math.abs(x) > this.worldLimit || Math.abs(z) > this.worldLimit) return true;
    const headY = feetY + playerHeight;
    for (let i = 0; i < this.walls.length; i++) {
      const w = this.walls[i];
      if (headY <= w.minY || feetY >= w.maxY - 0.15) continue;
      if (
        x + radius > w.minX &&
        x - radius < w.maxX &&
        z + radius > w.minZ &&
        z - radius < w.maxZ
      ) {
        return true;
      }
    }
    return false;
  }
}
