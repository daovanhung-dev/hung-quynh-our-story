export const COURIER_FIXED_STEP_SECONDS = 1 / 120;
export const COURIER_MAX_FRAME_DELTA_SECONDS = 0.5;
export const COURIER_MAX_CATCH_UP_STEPS = 60;
export const COURIER_MAX_SPEED = 1.55;
export const COURIER_WALK_RUN_THRESHOLD = 1.12;
export const COURIER_RUN_WALK_THRESHOLD = 0.94;
export const COURIER_STOP_SPEED = 0.06;
export const COURIER_ACCELERATION = 5.2;
export const COURIER_DECELERATION = 3.6;

export const COURIER_PLAYABLE_BOUNDS = Object.freeze({
  minX: -7.15,
  maxX: 7.15,
  minZ: -5.65,
  maxZ: 5.65
});

export const COURIER_MAILBOX_COLLISION = Object.freeze({
  minX: -0.9,
  maxX: 0.9,
  minZ: -5.2,
  maxZ: -3.7
});

const BOOK_CENTER_Z = -0.08;
const BOOK_ROTATION_Y = -0.035;
const BOOK_HALF_WIDTH = 3.44;
const BOOK_HALF_DEPTH = 2.36;
const BOOK_EDGE_BLEND = 0.18;
const TABLE_TOP_Y = -0.22;
const BOOK_PAGE_TOP_Y = -0.015;

export function createCourierMotionState(x = 0, z = 0) {
  return { x, z, velocityX: 0, velocityZ: 0 };
}

export function stepCourierMotion(state, inputX, inputZ, deltaSeconds) {
  if (!Number.isFinite(deltaSeconds) || deltaSeconds <= 0) return state;

  const magnitude = Math.hypot(inputX, inputZ);
  const scale = magnitude > 1 ? 1 / magnitude : 1;
  const desiredX = inputX * scale * COURIER_MAX_SPEED;
  const desiredZ = inputZ * scale * COURIER_MAX_SPEED;
  const velocityDeltaX = desiredX - state.velocityX;
  const velocityDeltaZ = desiredZ - state.velocityZ;
  const velocityDeltaLength = Math.hypot(velocityDeltaX, velocityDeltaZ);
  const hasInput = magnitude > 0;
  const maxVelocityChange = (hasInput ? COURIER_ACCELERATION : COURIER_DECELERATION) * deltaSeconds;

  let nextVelocityX = state.velocityX;
  let nextVelocityZ = state.velocityZ;
  if (velocityDeltaLength <= maxVelocityChange || velocityDeltaLength < 1e-8) {
    nextVelocityX = desiredX;
    nextVelocityZ = desiredZ;
  } else {
    const blend = maxVelocityChange / velocityDeltaLength;
    nextVelocityX += velocityDeltaX * blend;
    nextVelocityZ += velocityDeltaZ * blend;
  }

  if (!hasInput && Math.hypot(nextVelocityX, nextVelocityZ) < COURIER_STOP_SPEED) {
    nextVelocityX = 0;
    nextVelocityZ = 0;
  }

  const travelX = (state.velocityX + nextVelocityX) * 0.5 * deltaSeconds;
  const travelZ = (state.velocityZ + nextVelocityZ) * 0.5 * deltaSeconds;
  let nextX = clamp(state.x + travelX, COURIER_PLAYABLE_BOUNDS.minX, COURIER_PLAYABLE_BOUNDS.maxX);
  let nextZ = clamp(state.z + travelZ, COURIER_PLAYABLE_BOUNDS.minZ, COURIER_PLAYABLE_BOUNDS.maxZ);

  if (isInsideMailbox(nextX, state.z)) {
    nextX = state.x;
    nextVelocityX = 0;
  }
  if (isInsideMailbox(nextX, nextZ)) {
    nextZ = state.z;
    nextVelocityZ = 0;
  }

  if (nextX === COURIER_PLAYABLE_BOUNDS.minX && nextVelocityX < 0) nextVelocityX = 0;
  if (nextX === COURIER_PLAYABLE_BOUNDS.maxX && nextVelocityX > 0) nextVelocityX = 0;
  if (nextZ === COURIER_PLAYABLE_BOUNDS.minZ && nextVelocityZ < 0) nextVelocityZ = 0;
  if (nextZ === COURIER_PLAYABLE_BOUNDS.maxZ && nextVelocityZ > 0) nextVelocityZ = 0;

  state.x = nextX;
  state.z = nextZ;
  state.velocityX = nextVelocityX;
  state.velocityZ = nextVelocityZ;
  return state;
}

export function getCourierGroundHeight(x, z) {
  const offsetX = x;
  const offsetZ = z - BOOK_CENTER_Z;
  const localX = Math.cos(BOOK_ROTATION_Y) * offsetX - Math.sin(BOOK_ROTATION_Y) * offsetZ;
  const localZ = Math.sin(BOOK_ROTATION_Y) * offsetX + Math.cos(BOOK_ROTATION_Y) * offsetZ;
  const insideDistance = Math.min(BOOK_HALF_WIDTH - Math.abs(localX), BOOK_HALF_DEPTH - Math.abs(localZ));
  const blend = smoothstep(-BOOK_EDGE_BLEND, BOOK_EDGE_BLEND, insideDistance);
  return TABLE_TOP_Y + (BOOK_PAGE_TOP_Y - TABLE_TOP_Y) * blend;
}

export function stepCourierJump(height, velocity, deltaSeconds, gravity = 11.5) {
  if (!Number.isFinite(deltaSeconds) || deltaSeconds <= 0 || (height <= 0 && velocity <= 0)) {
    return { height: Math.max(0, height), velocity: Math.max(0, velocity) };
  }

  const nextVelocity = velocity - gravity * deltaSeconds;
  const nextHeight = height + nextVelocity * deltaSeconds;
  return nextHeight <= 0
    ? { height: 0, velocity: 0 }
    : { height: nextHeight, velocity: nextVelocity };
}

export function getCourierJumpFlightDuration(initialVelocity, gravity = 11.5) {
  return initialVelocity > 0 && gravity > 0 ? (2 * initialVelocity) / gravity : 0;
}

export function selectCourierLocomotionState(speed, currentState = 'idle') {
  if (speed < COURIER_STOP_SPEED) return 'idle';
  if (currentState === 'run') return speed >= COURIER_RUN_WALK_THRESHOLD ? 'run' : 'walk';
  return speed >= COURIER_WALK_RUN_THRESHOLD ? 'run' : 'walk';
}

function isInsideMailbox(x, z) {
  return x > COURIER_MAILBOX_COLLISION.minX && x < COURIER_MAILBOX_COLLISION.maxX
    && z > COURIER_MAILBOX_COLLISION.minZ && z < COURIER_MAILBOX_COLLISION.maxZ;
}

function clamp(value, minimum, maximum) {
  return Math.max(minimum, Math.min(maximum, value));
}

function smoothstep(minimum, maximum, value) {
  const x = clamp((value - minimum) / (maximum - minimum), 0, 1);
  return x * x * (3 - 2 * x);
}
