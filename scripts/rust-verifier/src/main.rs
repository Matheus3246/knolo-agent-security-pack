use std::env;
use std::fs;
use std::path::PathBuf;

use knolo_core_rust::{
    derive_kite_world, evaluate_kar_v5, mount_knowledge_image, verify_kar_v5,
    verify_kite_certificate, verify_knowledge_image,
};

fn extract_object_after_key(json: &str, key: &str) -> String {
    let needle = format!("\"{key}\"");
    let pos = json.find(&needle).unwrap_or_else(|| panic!("missing {key}"));
    let rest = &json[pos + needle.len()..];
    let colon = rest.find(':').expect("colon");
    let start = rest[colon + 1..]
        .find('{')
        .map(|o| colon + 1 + o)
        .expect("object start");
    let bytes = rest.as_bytes();
    let mut depth = 0usize;
    let mut in_string = false;
    let mut escaped = false;
    for (idx, &byte) in bytes[start..].iter().enumerate() {
        if in_string {
            if escaped {
                escaped = false;
            } else if byte == b'\\' {
                escaped = true;
            } else if byte == b'"' {
                in_string = false;
            }
            continue;
        }
        match byte {
            b'"' => in_string = true,
            b'{' => depth += 1,
            b'}' => {
                depth -= 1;
                if depth == 0 {
                    return rest[start..start + idx + 1].to_string();
                }
            }
            _ => {}
        }
    }
    panic!("unterminated object for {key}");
}

fn extract_string_after_key(json: &str, key: &str) -> String {
    let needle = format!("\"{key}\"");
    let pos = json.find(&needle).unwrap_or_else(|| panic!("missing {key}"));
    let rest = &json[pos + needle.len()..];
    let colon = rest.find(':').expect("colon");
    let trimmed = rest[colon + 1..].trim_start();
    assert!(trimmed.starts_with('"'), "{key} must be string");
    let mut out = String::new();
    let mut chars = trimmed[1..].chars();
    while let Some(ch) = chars.next() {
        match ch {
            '"' => return out,
            '\\' => match chars.next().expect("escape") {
                '"' => out.push('"'),
                '\\' => out.push('\\'),
                'n' => out.push('\n'),
                other => out.push(other),
            },
            other => out.push(other),
        }
    }
    panic!("unterminated string for {key}");
}

fn main() {
    let pack_root = env::args()
        .nth(1)
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from("../.."));
    let verify_dir = pack_root.join("verification");
    let kite_dir = verify_dir.join("kite");

    let image_bytes = fs::read(verify_dir.join("skills.v5")).expect("read skills.v5");
    verify_knowledge_image(&image_bytes).expect("verify V5 image");
    let mounted = mount_knowledge_image(&image_bytes).expect("mount V5 image");

    let sidecar = fs::read_to_string(verify_dir.join("security.kar.json")).expect("sidecar");

    let sat_doc =
        fs::read_to_string(verify_dir.join("kar-satisfied.plan.json")).expect("sat plan");
    let sat_prop = extract_string_after_key(&sat_doc, "proposition");
    let sat_plan = extract_object_after_key(&sat_doc, "plan");
    let sat_eval_json =
        fs::read_to_string(verify_dir.join("kar-satisfied.evaluation.json")).expect("sat eval");

    let sat_eval = evaluate_kar_v5(&image_bytes, &sidecar, &sat_prop, &sat_plan)
        .expect("Rust KAR SATISFIED evaluate");
    assert_eq!(sat_eval.status, "SATISFIED");
    let sat_check = verify_kar_v5(&image_bytes, &sidecar, &sat_prop, &sat_plan, &sat_eval_json);
    assert!(
        sat_check.ok,
        "Rust KAR SATISFIED verify failed: {} {}",
        sat_check.code, sat_check.reason
    );

    let unsat_doc =
        fs::read_to_string(verify_dir.join("kar-unsatisfied.plan.json")).expect("unsat plan");
    let unsat_prop = extract_string_after_key(&unsat_doc, "proposition");
    let unsat_plan = extract_object_after_key(&unsat_doc, "plan");
    let unsat_eval_json =
        fs::read_to_string(verify_dir.join("kar-unsatisfied.evaluation.json"))
            .expect("unsat eval");

    let unsat_eval = evaluate_kar_v5(&image_bytes, &sidecar, &unsat_prop, &unsat_plan)
        .expect("Rust KAR UNSATISFIED evaluate");
    assert_eq!(unsat_eval.status, "UNSATISFIED_EVIDENCE_REQUIREMENTS");
    let unsat_check = verify_kar_v5(
        &image_bytes,
        &sidecar,
        &unsat_prop,
        &unsat_plan,
        &unsat_eval_json,
    );
    assert!(
        unsat_check.ok,
        "Rust KAR UNSATISFIED verify failed: {} {}",
        unsat_check.code, unsat_check.reason
    );

    let world_w = fs::read_to_string(kite_dir.join("world-warranted.json")).expect("world w");
    let cert_w = fs::read_to_string(kite_dir.join("certificate-warranted.json")).expect("cert w");
    let kite_w = derive_kite_world(&world_w).expect("Rust KITE warranted derive");
    assert_eq!(kite_w.verdict, "WARRANTED_IN_SCOPE");
    let replay_w = verify_kite_certificate(&world_w, &cert_w);
    assert!(
        replay_w.ok,
        "Rust KITE warranted replay failed: {} {}",
        replay_w.code, replay_w.message
    );

    let world_f =
        fs::read_to_string(kite_dir.join("world-counterfactual-flip.json")).expect("world f");
    let cert_f =
        fs::read_to_string(kite_dir.join("certificate-counterfactual-flip.json")).expect("cert f");
    let kite_f = derive_kite_world(&world_f).expect("Rust KITE flip derive");
    assert_eq!(kite_f.verdict, "SUPPORTED_OPEN_WORLD");
    assert_eq!(kite_f.witness, Some(vec!["retract-pin-guard".to_string()]));
    let replay_f = verify_kite_certificate(&world_f, &cert_f);
    assert!(
        replay_f.ok,
        "Rust KITE flip replay failed: {} {}",
        replay_f.code, replay_f.message
    );

    println!(
        "{{\n  \"runtime\": \"rust\",\n  \"ok\": true,\n  \"stateRoot\": \"{}\",\n  \"semanticRoot\": \"{}\",\n  \"karSatisfiedRoot\": \"{}\",\n  \"karUnsatisfiedRoot\": \"{}\",\n  \"kiteWarrantedRoot\": \"{}\",\n  \"kiteCounterfactualRoot\": \"{}\"\n}}",
        mounted.state_root,
        sat_eval.semantic_root,
        sat_eval.kar_root,
        unsat_eval.kar_root,
        kite_w.invariance_root.expect("warranted root"),
        kite_f.invariance_root.expect("flip root"),
    );
}
