export interface RayHitCandidate {
  interactType?: string;
  carId?: number;
  intersectionId?: string;
}

export interface BreakdownVehicleLookup {
  id: number;
  brokenDown: boolean;
  bonked: boolean;
  cleared: boolean;
}

export type ResolvedPointerTarget =
  | { kind: 'repair_car'; carId: number }
  | { kind: 'intersection'; intersectionId: string }
  | { kind: 'boost_car'; carId: number }
  | null;

/**
 * Resolve which interactive target a pointer raycast should activate.
 *
 * Priority:
 *  1. Broken-down car — guarantees stalled cars inside or overlapping an
 *     intersection box / traffic-signal pole can ALWAYS be clicked to repair.
 *  2. Intersection — keeps switching traffic lights effortless even when
 *     healthy vehicles are driving through the intersection.
 *  3. Healthy car — blows the Traffic Whistle to boost the car and its lane.
 */
export function resolvePointerInteractTarget(
  hits: readonly RayHitCandidate[],
  vehicles: readonly BreakdownVehicleLookup[],
): ResolvedPointerTarget {
  if (hits.length === 0) return null;

  for (const hit of hits) {
    if (hit.interactType === 'car' && typeof hit.carId === 'number') {
      const car = vehicles.find((v) => v.id === hit.carId);
      if (car && car.brokenDown && !car.bonked && !car.cleared) {
        return { kind: 'repair_car', carId: hit.carId };
      }
    }
  }

  for (const hit of hits) {
    if (
      hit.interactType === 'intersection' &&
      typeof hit.intersectionId === 'string'
    ) {
      return { kind: 'intersection', intersectionId: hit.intersectionId };
    }
  }

  for (const hit of hits) {
    if (hit.interactType === 'car' && typeof hit.carId === 'number') {
      return { kind: 'boost_car', carId: hit.carId };
    }
  }

  return null;
}
