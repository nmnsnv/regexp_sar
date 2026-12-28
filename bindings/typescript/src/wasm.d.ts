declare module '@wasm/*.wasm' {
    const bytes: Uint8Array<ArrayBuffer>;
    export default bytes;
}
