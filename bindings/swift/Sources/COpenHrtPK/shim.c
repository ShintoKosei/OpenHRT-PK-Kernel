#include "openhrt_pk.h"

/* Anchor translation unit required by SwiftPM for header-backed C targets linking a Rust staticlib. */
int openhrt_swiftpm_c_target_anchor(void) {
    return OPENHRT_ROUTE_BUCKET_COUNT;
}
