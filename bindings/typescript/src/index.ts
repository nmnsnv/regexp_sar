import bytes from '@wasm/sar.wasm';

export type SarRegexpCallback = (from: number, to: number) => void;

interface SarExports extends WebAssembly.Exports {
    memory: WebAssembly.Memory;
    _initialize(): void;
    malloc(size: number): number;
    free(pointer: number): void;
    sarwasm_createObject(): number;
    sarwasm_addRegexp(pattern: number, length: number, id: number): void;
    sar_freeObject(engine: number): void;
    sar_matchFrom(engine: number, text: number, start: number, length: number): void;
    sar_matchAt(engine: number, text: number, start: number, length: number): void;
    sar_continueFrom(engine: number, index: number): void;
    sar_stopMatch(engine: number): void;
}

let compiled: WebAssembly.Module | undefined;

function checkPosition(position: number) {
    if (!Number.isInteger(position) || position < 0 || position > 0x7fffffff) {
        throw new RangeError('Expected a non-negative 32-bit signed integer position');
    }
}

/**
 * A set of SAR patterns. Scans run synchronously, including callbacks.
 * Match positions are UTF-16 indices suitable for text.slice(from, to).
 */
export class RegexpSar {
    #wasm: SarExports | undefined;
    readonly #engine: number;
    readonly #callbacks: SarRegexpCallback[] = [];
    #matching = false;
    #failure: Error | undefined;

    /** Compile asynchronously on the first use. The constructor also works synchronously. */
    static async create(): Promise<RegexpSar> {
        compiled ??= await WebAssembly.compile(bytes);
        return new RegexpSar();
    }

    constructor() {
        compiled ??= new WebAssembly.Module(bytes);
        const instance = new WebAssembly.Instance(compiled, {
            sar: { onMatch: (id: number, from: number, to: number) => this.#dispatch(id, from, to) },
            // Views are created after each allocation, never retained across memory growth.
            env: { emscripten_notify_memory_growth() {} },
        });
        const wasm = instance.exports as SarExports;
        wasm._initialize();
        this.#wasm = wasm;
        this.#engine = wasm.sarwasm_createObject();
    }

    /** Register a pattern for this and all subsequent scans. */
    addRegexp(regexp: string, callback: SarRegexpCallback): void {
        if (typeof callback !== 'function') {
            throw new TypeError('Expected a callback function');
        }
        if (regexp === '') {
            throw new RangeError('Expected a non-empty pattern');
        }
        this.#withString(regexp, (wasm, pointer) => {
            wasm.sarwasm_addRegexp(pointer, regexp.length, this.#callbacks.length);
            this.#callbacks.push(callback);
        });
    }

    /** Scan all starting positions, including overlaps. */
    match(text: string): Promise<void> {
        return this.matchFrom(text, 0);
    }

    /** Start scanning at the given UTF-16 index. */
    matchFrom(text: string, startPosition: number): Promise<void> {
        return this.#scan(text, startPosition, false);
    }

    /** Try only patterns beginning at the given index. */
    matchAt(text: string, atPosition: number): Promise<void> {
        return this.#scan(text, atPosition, true);
    }

    /** Set the next starting position during a scan. Rewinding can revisit a match. */
    continueFrom(position: number): void {
        checkPosition(position);
        this.#active().sar_continueFrom(this.#engine, position);
    }

    /** Finish processing the current starting position and stop scanning. */
    stopMatch(): void {
        this.#active().sar_stopMatch(this.#engine);
    }

    /** Release registered callbacks and the instance's memory. Safe to call twice. */
    dispose(): void {
        if (this.#matching) {
            throw new Error('Cannot dispose during a scan');
        }
        this.#wasm?.sar_freeObject(this.#engine);
        this.#wasm = undefined;
        this.#callbacks.length = 0;
    }

    #active(): SarExports {
        if (!this.#matching || !this.#wasm) {
            throw new Error('Scan controls are only available in a match callback');
        }
        return this.#wasm;
    }

    #dispatch(id: number, from: number, to: number) {
        if (this.#failure) {
            return;
        }
        try {
            const callback = this.#callbacks[id];
            if (!callback) {
                throw new Error('Unknown SAR callback');
            }
            callback(from, to);
        } catch (error) {
            // Let C release its active nodes before passing the original error back to the caller.
            this.#failure = error instanceof Error ? error : new Error('Callback failed', { cause: error });
            this.stopMatch();
        }
    }

    #scan(text: string, position: number, anchored: boolean): Promise<void> {
        checkPosition(position);
        this.#withString(text, (wasm, pointer) => {
            this.#matching = true;
            try {
                if (anchored) {
                    wasm.sar_matchAt(this.#engine, pointer, position, text.length);
                } else {
                    wasm.sar_matchFrom(this.#engine, pointer, position, text.length);
                }
            } finally {
                this.#matching = false;
            }
        });
        const failure = this.#failure;
        this.#failure = undefined;
        return failure ? Promise.reject(failure) : Promise.resolve();
    }

    #withString(text: string, run: (wasm: SarExports, pointer: number) => void) {
        const wasm = this.#wasm;
        if (!wasm) {
            throw new Error('RegexpSar has been disposed');
        }
        if (this.#matching) {
            throw new Error('Cannot modify or re-enter the same matcher during a scan');
        }
        if (typeof text !== 'string') {
            throw new TypeError('Expected a string');
        }
        const pointer = wasm.malloc(text.length * Uint16Array.BYTES_PER_ELEMENT);
        if (!pointer) {
            throw new RangeError('Unable to allocate WebAssembly input');
        }
        try {
            const units = new Uint16Array(wasm.memory.buffer, pointer, text.length);
            for (let i = 0; i < text.length; i++) {
                units[i] = text.charCodeAt(i);
            }
            run(wasm, pointer);
        } finally {
            wasm.free(pointer);
        }
    }
}
