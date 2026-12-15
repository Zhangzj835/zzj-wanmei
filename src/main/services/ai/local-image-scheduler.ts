/**
 * DDIM / EulerDiscrete 调度，用于 SD1.5 与 SD-Turbo ONNX 去噪循环。
 */

const NUM_TRAIN_TIMESTEPS = 1000

function makeBetas(): Float64Array {
  // SD 1.x / Turbo 常用 scaled_linear：sqrt 空间线性再平方
  const betaStart = 0.00085
  const betaEnd = 0.012
  const betas = new Float64Array(NUM_TRAIN_TIMESTEPS)
  const start = Math.sqrt(betaStart)
  const end = Math.sqrt(betaEnd)
  for (let i = 0; i < NUM_TRAIN_TIMESTEPS; i++) {
    const b = start + ((end - start) * i) / (NUM_TRAIN_TIMESTEPS - 1)
    betas[i] = b * b
  }
  return betas
}

function makeAlphasCumprod(): Float64Array {
  const betas = makeBetas()
  const out = new Float64Array(NUM_TRAIN_TIMESTEPS)
  let prod = 1
  for (let i = 0; i < NUM_TRAIN_TIMESTEPS; i++) {
    prod *= 1 - betas[i]!
    out[i] = prod
  }
  return out
}

const ALPHAS_CUMPROD = makeAlphasCumprod()

export function setSeed(seed: number): () => number {
  let t = seed >>> 0
  return () => {
    t += 0x6d2b79f5
    let r = Math.imul(t ^ (t >>> 15), 1 | t)
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r)
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296
  }
}

export function randn(length: number, rand: () => number): Float32Array {
  const out = new Float32Array(length)
  for (let i = 0; i < length; i += 2) {
    const u1 = Math.max(1e-8, rand())
    const u2 = rand()
    const mag = Math.sqrt(-2 * Math.log(u1))
    const z0 = mag * Math.cos(2 * Math.PI * u2)
    const z1 = mag * Math.sin(2 * Math.PI * u2)
    out[i] = z0
    if (i + 1 < length) out[i + 1] = z1
  }
  return out
}

function clampT(t: number): number {
  return Math.max(0, Math.min(NUM_TRAIN_TIMESTEPS - 1, Math.floor(t)))
}

export function sigmaAt(timestep: number): number {
  const a = ALPHAS_CUMPROD[clampT(timestep)]!
  return Math.sqrt((1 - a) / a)
}

/**
 * linspace：从 999 → 0，与 diffusers `timestep_spacing=linspace` 一致。
 * 旧实现会生成 [500,0] 这类偏低步长，少步蒸馏模型会直接出噪点马赛克。
 */
export function makeTimesteps(numInferenceSteps: number): number[] {
  const steps = Math.max(1, Math.min(NUM_TRAIN_TIMESTEPS, numInferenceSteps))
  if (steps === 1) return [NUM_TRAIN_TIMESTEPS - 1]
  const out: number[] = []
  for (let i = 0; i < steps; i++) {
    out.push(Math.round(((NUM_TRAIN_TIMESTEPS - 1) * (steps - 1 - i)) / (steps - 1)))
  }
  return out
}

export function addNoise(
  latents: Float32Array,
  noise: Float32Array,
  timestep: number
): Float32Array {
  const t = clampT(timestep)
  const sqrtAlpha = Math.sqrt(ALPHAS_CUMPROD[t]!)
  const sqrtOneMinus = Math.sqrt(1 - ALPHAS_CUMPROD[t]!)
  const out = new Float32Array(latents.length)
  for (let i = 0; i < latents.length; i++) {
    out[i] = sqrtAlpha * latents[i]! + sqrtOneMinus * noise[i]!
  }
  return out
}

/** DDIM（eta=0）：epsilon 预测 */
export function ddimStep(
  modelOutput: Float32Array,
  timestep: number,
  sample: Float32Array,
  nextTimestep: number
): Float32Array {
  const t = clampT(timestep)
  const alphaProdT = ALPHAS_CUMPROD[t]!
  const alphaProdTPrev =
    nextTimestep >= 0 ? ALPHAS_CUMPROD[clampT(nextTimestep)]! : 1
  const sqrtAlpha = Math.sqrt(alphaProdT)
  const sqrtBeta = Math.sqrt(1 - alphaProdT)
  const sqrtAlphaPrev = Math.sqrt(alphaProdTPrev)
  const sqrtOneMinusPrev = Math.sqrt(1 - alphaProdTPrev)
  const prev = new Float32Array(sample.length)
  for (let i = 0; i < sample.length; i++) {
    const predX0 = (sample[i]! - sqrtBeta * modelOutput[i]!) / sqrtAlpha
    prev[i] = sqrtAlphaPrev * predX0 + sqrtOneMinusPrev * modelOutput[i]!
  }
  return prev
}

/**
 * EulerDiscrete（epsilon）：须配合 scaleModelInput + 初始 latents*=sigma0。
 * SD-Turbo 官方推荐此调度。
 */
export function scaleModelInput(sample: Float32Array, timestep: number): Float32Array {
  const sigma = sigmaAt(timestep)
  const scale = 1 / Math.sqrt(sigma * sigma + 1)
  const out = new Float32Array(sample.length)
  for (let i = 0; i < sample.length; i++) out[i] = sample[i]! * scale
  return out
}

export function eulerDiscreteStep(
  modelOutput: Float32Array,
  timestep: number,
  sample: Float32Array,
  nextTimestep: number
): Float32Array {
  const sigma = sigmaAt(timestep)
  const sigmaNext = nextTimestep >= 0 ? sigmaAt(nextTimestep) : 0
  const dt = sigmaNext - sigma
  const out = new Float32Array(sample.length)
  for (let i = 0; i < sample.length; i++) {
    out[i] = sample[i]! + modelOutput[i]! * dt
  }
  return out
}

/** @deprecated 使用 eulerDiscreteStep */
export const eulerStep = eulerDiscreteStep

export const VAE_SCALING_FACTOR = 0.18215
