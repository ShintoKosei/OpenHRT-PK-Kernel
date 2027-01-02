//! Pure schema adapters for ecosystem HRT trackers (zero crypto/UI coupling).

pub mod common;
pub mod featherline;
pub mod hrt_recorder;
pub mod json;
pub mod kira;
pub mod oyama;

pub use common::{
    active_equivalent_to_raw_ester_mg, normalize_estradiol_to_pg_ml,
    normalize_testosterone_to_ng_dl, parse_compounded_hints_from_text,
    raw_ester_to_active_equivalent_mg, CompoundedFormulationHints, EcosystemFormat,
    ImportedDataset, PartialPatientProfile,
};
pub use featherline::import_featherline_json;
pub use hrt_recorder::import_hrt_recorder_json;
pub use kira::import_kira_json;
pub use oyama::import_oyama_json;
