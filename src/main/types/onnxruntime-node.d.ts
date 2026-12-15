declare module 'onnxruntime-node' {
  export type TensorType = 'float32' | 'int32' | 'int64' | 'bool' | string

  export class Tensor {
    constructor(type: TensorType, data: Float32Array | Int32Array | BigInt64Array | Uint8Array, dims: number[])
    readonly data: Float32Array | Int32Array | BigInt64Array | Uint8Array
    readonly dims: number[]
    readonly type: string
  }

  export interface InferenceSessionOptions {
    executionProviders?: string[]
    graphOptimizationLevel?: 'disabled' | 'basic' | 'extended' | 'all'
    logSeverityLevel?: number
  }

  export class InferenceSession {
    static create(path: string, options?: InferenceSessionOptions): Promise<InferenceSession>
    readonly inputNames: string[]
    readonly outputNames: string[]
    run(feeds: Record<string, Tensor>): Promise<Record<string, Tensor>>
  }
}
