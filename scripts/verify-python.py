"""Verify skills.v5, KAR evaluations, and KITE certificates in Python knolo."""

from __future__ import annotations

import json
import sys
from pathlib import Path

from knolo import (
    derive_kite_world,
    evaluate_kar_v5,
    mount_knowledge_image_v5,
    replay_kite_certificate,
    verify_kar_v5,
    verify_knowledge_image_v5,
)

PACK_ROOT = Path(__file__).resolve().parents[1]
VERIFY_DIR = PACK_ROOT / "verification"
KITE_DIR = VERIFY_DIR / "kite"


def main() -> None:
    image_bytes = (VERIFY_DIR / "skills.v5").read_bytes()
    pins = json.loads((VERIFY_DIR / "pins.json").read_text(encoding="utf-8"))

    verify_knowledge_image_v5(image_bytes)
    mounted = mount_knowledge_image_v5(image_bytes)
    assert mounted.state_root == pins["scopes"]["skills"]["stateRoot"], (
        f"stateRoot mismatch: {mounted.state_root}"
    )

    sidecar_text = (VERIFY_DIR / "security.kar.json").read_text(encoding="utf-8")

    sat_plan_doc = json.loads(
        (VERIFY_DIR / "kar-satisfied.plan.json").read_text(encoding="utf-8")
    )
    sat_eval_text = (VERIFY_DIR / "kar-satisfied.evaluation.json").read_text(
        encoding="utf-8"
    )
    sat_plan_text = json.dumps(sat_plan_doc["plan"], separators=(",", ":"))
    py_sat = evaluate_kar_v5(
        image_bytes, sidecar_text, sat_plan_doc["proposition"], sat_plan_text
    )
    assert py_sat.status == "SATISFIED"
    sat_verdict = verify_kar_v5(
        image_bytes,
        sidecar_text,
        sat_plan_doc["proposition"],
        sat_plan_text,
        sat_eval_text,
    )
    assert sat_verdict.ok, f"Python KAR SATISFIED verify failed: {sat_verdict.code} {sat_verdict.reason}"

    unsat_plan_doc = json.loads(
        (VERIFY_DIR / "kar-unsatisfied.plan.json").read_text(encoding="utf-8")
    )
    unsat_eval_text = (VERIFY_DIR / "kar-unsatisfied.evaluation.json").read_text(
        encoding="utf-8"
    )
    unsat_plan_text = json.dumps(unsat_plan_doc["plan"], separators=(",", ":"))
    py_unsat = evaluate_kar_v5(
        image_bytes, sidecar_text, unsat_plan_doc["proposition"], unsat_plan_text
    )
    assert py_unsat.status == "UNSATISFIED_EVIDENCE_REQUIREMENTS"
    unsat_verdict = verify_kar_v5(
        image_bytes,
        sidecar_text,
        unsat_plan_doc["proposition"],
        unsat_plan_text,
        unsat_eval_text,
    )
    assert unsat_verdict.ok, (
        f"Python KAR UNSATISFIED verify failed: {unsat_verdict.code} {unsat_verdict.reason}"
    )

    world_warranted = (KITE_DIR / "world-warranted.json").read_text(encoding="utf-8")
    cert_warranted = (KITE_DIR / "certificate-warranted.json").read_text(encoding="utf-8")
    py_kite_warranted = derive_kite_world(world_warranted)
    assert py_kite_warranted.verdict == "WARRANTED_IN_SCOPE"
    replay_w = replay_kite_certificate(world_warranted, cert_warranted)
    assert replay_w.ok, f"Python KITE warranted replay failed: {replay_w.code} {replay_w.message}"

    world_flip = (KITE_DIR / "world-counterfactual-flip.json").read_text(encoding="utf-8")
    cert_flip = (KITE_DIR / "certificate-counterfactual-flip.json").read_text(
        encoding="utf-8"
    )
    py_kite_flip = derive_kite_world(world_flip)
    assert py_kite_flip.verdict == "SUPPORTED_OPEN_WORLD"
    assert py_kite_flip.witness == ["retract-pin-guard"]
    replay_f = replay_kite_certificate(world_flip, cert_flip)
    assert replay_f.ok, f"Python KITE flip replay failed: {replay_f.code} {replay_f.message}"

    json.dump(
        {
            "runtime": "python",
            "ok": True,
            "stateRoot": mounted.state_root,
            "semanticRoot": py_sat.semantic_root,
            "karSatisfiedRoot": py_sat.kar_root,
            "karUnsatisfiedRoot": py_unsat.kar_root,
            "kiteWarrantedRoot": py_kite_warranted.invariance_root,
            "kiteCounterfactualRoot": py_kite_flip.invariance_root,
        },
        sys.stdout,
        indent=2,
    )
    sys.stdout.write("\n")


if __name__ == "__main__":
    main()
