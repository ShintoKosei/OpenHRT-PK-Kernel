use openhrt_pk_kernel::adapters::json::{parse_json, MAX_DEPTH};
use openhrt_pk_kernel::adapters::{
    active_equivalent_to_raw_ester_mg, import_featherline_json, import_hrt_recorder_json,
    import_kira_json, import_oyama_json, normalize_estradiol_to_pg_ml,
    normalize_testosterone_to_ng_dl, raw_ester_to_active_equivalent_mg,
};
use openhrt_pk_kernel::{CompoundId, DepotVehicle, SkinApplicationSite};

#[test]
fn json_parser_handles_surrogates_escapes_numbers_and_rejects_malformed() {
    let v = parse_json("  {\"note\":\"\\uD83D\\uDC8A \\\"a\\\\b\\/c\\n\\t\",\"n1\":1.25e-4,\"n2\":-3E+2,\"n3\":0e0}  \n\t").unwrap();
    assert_eq!(v.get_str("note"), Some("💊 \"a\\b/c\n\t"));
    assert!((v.get_f64("n1").unwrap() - 1.25e-4).abs() < 1e-16);
    assert_eq!(v.get_f64("n2"), Some(-300.0));
    assert_eq!(v.get_f64("n3"), Some(0.0));

    let ok_nested = format!("{}0{}", "[".repeat(MAX_DEPTH), "]".repeat(MAX_DEPTH));
    assert!(parse_json(&ok_nested).is_ok());

    let too_deep = format!("{}0{}", "[".repeat(MAX_DEPTH + 1), "]".repeat(MAX_DEPTH + 1));
    assert!(parse_json(&too_deep).is_err());

    for bad in [
        "\"\\uD83D\"",
        "\"\\uDC8A\"",
        "\"\\uD83D\\u0041\"",
        "\"raw\nnewline\"",
        "\"unterminated",
        "[1,]",
        "{\"a\":1,}",
        "-",
        "1.",
        "1e+",
        "01",
        "123 trailing",
    ] {
        assert!(parse_json(bad).is_err(), "expected Err for {bad:?}");
    }
}

#[test]
fn unit_normalizations_and_stoichiometry_round_trip() {
    assert!((normalize_estradiol_to_pg_ml(1000.0, "pmol/L") - 272.38).abs() < 1e-12);
    assert!((normalize_testosterone_to_ng_dl(10.0, "nmol/L") - 288.42).abs() < 1e-12);

    for c in [CompoundId::EV, CompoundId::EC, CompoundId::EEn, CompoundId::EU] {
        let raw = 5.0;
        let active = raw_ester_to_active_equivalent_mg(raw, c);
        let back = active_equivalent_to_raw_ester_mg(active, c);
        assert!((back - raw).abs() < 1e-12);
    }
}

#[test]
fn ecosystem_importers_parse_all_four_formats() {
    let oyama = import_oyama_json(
        r#"{"weight":65,"events":[{"id":"o1","timeH":0,"route":"injection","ester":"EV","doseMG":5}],"labResults":[{"id":"ol1","timeH":168,"concValue":500,"unit":"pmol/L"}]}"#,
    )
    .unwrap();
    assert_eq!(oyama.events[0].compound, CompoundId::EV);
    assert!((oyama.labs[0].measured_value - 500.0 * 0.27238).abs() < 1e-12);

    let kira = import_kira_json(
        r#"{"weight":62,"events":[{"id":"k1","timeH":0,"route":"gel","compound":"E2","doseMG":1.5,"gelModel":{"areaCm2":200,"skinSite":"scrotal_genital"}},{"id":"k2","timeH":24,"route":"injection_im","ester":"EC","doseMG":5,"isAqueous":true}]}"#,
    )
    .unwrap();
    assert_eq!(kira.events[0].area_cm2, Some(200.0));
    assert_eq!(kira.events[0].skin_site, Some(SkinApplicationSite::ScrotalGenital));
    assert_eq!(kira.events[1].vehicle, Some(DepotVehicle::AqueousMicrocrystal));

    let fl = import_featherline_json(
        r#"{"format":"HRTBKP1","profile":{"bodyWeightKg":60},"doseRecords":[{"id":"f1","timestampMs":1700000000000,"compound":"EV","route":"injection_im","doseMg":4},{"id":"f2","timestampMs":1700604800000,"compound":"EV","route":"injection_im","doseMg":4}],"labRecords":[{"id":"fl1","timestampMs":1700000000000,"value":120,"unit":"pg/mL","assay":"lc_ms_ms","biotinWithin48h":true}]}"#,
    )
    .unwrap();
    assert!((fl.events[1].time_hours - 168.0).abs() < 1e-9);
    assert_eq!(fl.labs[0].biotin_within_48h, Some(true));

    let active_een = raw_ester_to_active_equivalent_mg(5.0, CompoundId::EEn);
    let hrtr_json = format!(
        r#"{{"doses":[{{"id":"h1","timeHours":0,"compound":"EEn","route":"injection_im","activeEquivalentMg":{active_een:.15}}}]}}"#
    );
    let hrtr = import_hrt_recorder_json(&hrtr_json).unwrap();
    assert!((hrtr.events[0].dose_mg - 5.0).abs() < 1e-12);
}
