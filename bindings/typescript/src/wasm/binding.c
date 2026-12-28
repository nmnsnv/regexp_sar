#include <stdint.h>
#include "sarcore.h"

// Each RegexpSar has its own WebAssembly instance and linear memory.
static sarObject_t engine;

__attribute__((import_module("sar"), import_name("onMatch")))
extern void sarwasm_onMatch(uintptr_t id, int from, int to);

static void sarwasm_callback(int from, int to, void *id)
{
    sarwasm_onMatch((uintptr_t)id, from, to);
}

static void sarwasm_freeCallback(void *id)
{
    // Callback IDs are indices into the owning TypeScript instance.
    (void)id;
}

sarObject_t *sarwasm_createObject(void)
{
    sar_initObject(&engine);
    return &engine;
}

void sarwasm_addRegexp(sar_char_t *pattern, int length, uintptr_t id)
{
    sar_buildPath(&engine, pattern, length, sarwasm_callback, sarwasm_freeCallback, (void *)id);
}
