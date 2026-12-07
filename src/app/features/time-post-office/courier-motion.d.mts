export type CourierLocomotionState = 'idle' | 'walk' | 'run';

export interface CourierMotionState {
  x: number;
  z: number;
  velocityX: number;
  velocityZ: number;
}

export declare const COURIER_FIXED_STEP_SECONDS: number;
export declare const COURIER_MAX_FRAME_DELTA_SECONDS: number;
export declare const COURIER_MAX_CATCH_UP_STEPS: number;
export declare const COURIER_MAX_SPEED: number;
export declare const COURIER_WALK_RUN_THRESHOLD: number;
export declare const COURIER_RUN_WALK_THRESHOLD: number;
export declare const COURIER_STOP_SPEED: number;
export declare const COURIER_ACCELERATION: number;
export declare const COURIER_DECELERATION: number;
export declare const COURIER_PLAYABLE_BOUNDS: Readonly<{ minX: number; maxX: number; minZ: number; maxZ: number }>;
export declare const COURIER_MAILBOX_COLLISION: Readonly<{ minX: number; maxX: number; minZ: number; maxZ: number }>;

export declare function createCourierMotionState(x?: number, z?: number): CourierMotionState;
export declare function stepCourierMotion(
  state: CourierMotionState,
  inputX: number,
  inputZ: number,
  deltaSeconds: number
): CourierMotionState;
export declare function getCourierGroundHeight(x: number, z: number): number;
export declare function stepCourierJump(
  height: number,
  velocity: number,
  deltaSeconds: number,
  gravity?: number
): { height: number; velocity: number };
export declare function getCourierJumpFlightDuration(initialVelocity: number, gravity?: number): number;
export declare function selectCourierLocomotionState(
  speed: number,
  currentState?: CourierLocomotionState
): CourierLocomotionState;
