declare module 'tweetnacl-sealedbox-js' {
  type Seal = (message: Uint8Array, publicKey: Uint8Array) => Uint8Array
  interface SealedBox {
    seal: Seal
    default?: { seal: Seal }
  }
  const sealedbox: SealedBox
  export default sealedbox
}
