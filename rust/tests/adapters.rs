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

#[test]
fn v1_1_compounded_note_parsing_matches_ts_adapters() {
    use openhrt_pk_kernel::adapters::parse_compounded_hints_from_text;
    use openhrt_pk_kernel::{
        AdministrationRoute, RectalPlacementDepth, SuppositoryBase, TransdermalVehicleBase,
    };

    let oyama_comp = import_oyama_json(
        r#"{"weight":65,"events":[
            {"id":"oc1","timeH":0,"route":"injection","ester":"EV","doseMG":5,"note":"50mg/mL Ethyl Oleate 30% BB 2% BA"},
            {"id":"oc2","timeH":168,"route":"injection","ester":"EEn","doseMG":5,"note":"水剂"}
        ]}"#,
    )
    .unwrap();
    assert_eq!(oyama_comp.events[0].vehicle, Some(DepotVehicle::EthylOleate));
    assert_eq!(oyama_comp.events[0].concentration_mg_ml, Some(50.0));
    assert!((oyama_comp.events[0].benzyl_benzoate_fraction.unwrap() - 0.30).abs() < 1e-12);
    assert!((oyama_comp.events[0].benzyl_alcohol_fraction.unwrap() - 0.02).abs() < 1e-12);
    assert_eq!(oyama_comp.events[1].vehicle, Some(DepotVehicle::AqueousMicrocrystal));
    assert_eq!(oyama_comp.warnings.len(), 1);

    let kira_comp = import_kira_json(
        r#"{"weight":62,"events":[
            {"id":"kc1","timeH":0,"route":"injection_sc","ester":"E2","doseMG":2.0,"isAqueous":true,"note":"HPβCD 环糊精透明水针"},
            {"id":"kc2","timeH":24,"route":"gel","compound":"E2","doseMG":2.0,"note":"自配 0.6% 凝胶 (3% IPM 促渗)","gelModel":{"areaCm2":140}}
        ]}"#,
    )
    .unwrap();
    assert_eq!(kira_comp.events[0].vehicle, Some(DepotVehicle::AqueousCyclodextrin));
    assert_eq!(kira_comp.events[1].transdermal_base, Some(TransdermalVehicleBase::IpmEnhancedGel));
    assert_eq!(kira_comp.events[1].gel_concentration_pct, Some(0.6));

    let fl_comp = import_featherline_json(
        r#"{"format":"HRTBKP1","profile":{"bodyWeightKg":64},"doseRecords":[
            {"id":"fc1","timeHours":0,"compound":"E2","route":"栓剂","doseMg":1.0,"note":"PEG 聚乙二醇栓 上段深塞 留存 1.5 小时"},
            {"id":"fc2","timeHours":12,"compound":"P4","route":"rectal","doseMg":200,"suppositoryBase":"cocoa_butter","note":"PEG note ignored"}
        ]}"#,
    )
    .unwrap();
    assert_eq!(fl_comp.events[0].route, AdministrationRoute::Rectal);
    assert_eq!(fl_comp.events[0].suppository_base, Some(SuppositoryBase::PegMacrogol));
    assert_eq!(fl_comp.events[0].rectal_depth, Some(RectalPlacementDepth::UpperPortal));
    assert_eq!(fl_comp.events[0].retention_hours, Some(1.5));
    assert_eq!(fl_comp.events[1].suppository_base, Some(SuppositoryBase::CocoaButter));

    let active_een = raw_ester_to_active_equivalent_mg(5.0, CompoundId::EEn);
    let hrtr_comp_json = format!(
        r#"{{"bodyWeightKg":65,"doses":[
            {{"id":"hc1","timeHours":0,"compound":"庚酸雌二醇","route":"肌注","activeEquivalentMg":{active_een:.15},"customName":"微晶水混悬 d50=15μm"}},
            {{"id":"hc2","timeHours":24,"compound":"E2","route":"喷雾","doseMg":3.06,"presetId":"spray_octisalate_lenzetto"}}
        ]}}"#
    );
    let hrtr_comp = import_hrt_recorder_json(&hrtr_comp_json).unwrap();
    assert_eq!(hrtr_comp.events[0].compound, CompoundId::EEn);
    assert_eq!(hrtr_comp.events[0].vehicle, Some(DepotVehicle::AqueousMicrocrystal));
    assert_eq!(hrtr_comp.events[0].crystal_particle_um, Some(15.0));
    assert_eq!(hrtr_comp.events[1].transdermal_base, Some(TransdermalVehicleBase::OctisalateSpray));

    let tween = parse_compounded_hints_from_text("Tween-80 吐温胶束水分散 40mg/mL", AdministrationRoute::InjectionIm);
    assert_eq!(tween.vehicle, Some(DepotVehicle::AqueousMicellarEmulsion));
    assert_eq!(tween.concentration_mg_ml, Some(40.0));
}
