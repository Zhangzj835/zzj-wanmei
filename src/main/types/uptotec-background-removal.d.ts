declare module '@uptotec/background-removal-node' {
  export function removeBackground(
    image: string | Buffer | URL | ArrayBuffer | Uint8Array | Blob,
    config?: Record<string, unknown>
  ): Promise<Blob>
}
