#!/usr/bin/env python3
"""Write fictional seed data: js/seed.js, data/sheet/*.csv, and sample MO files."""
import csv
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

USERS = [
    ("admin@demo", "Demo Admin", "admin", "02a8dd9cfb08be669839642d5e4cd0576f1f910fd3ec88e2247ad460046ca826"),
    ("supervisor@demo", "Demo Supervisor", "supervisor", "831deb546551fd2c741924037a7dea5770c80f6370aef7ae76db7bb3e751e9af"),
    ("operator@demo", "Demo Operator", "operator", "a3b52c6b84fb5e297c0f6e4a8a9a79d5ab8f1a3a884a83b8332b334821224215"),
    ("checker@demo", "Demo Checker", "checker", "3ded528db8f46c5dea5d864e10c175da72921be937e9f033727b36bd3c4e011f"),
    ("mpchecker@demo", "Demo MP Checker", "mpchecker", "6c019748d6ddf2714aad86f5f5f1f929cf62390829f03c941c109bfa05e4f17b"),
    ("sap@demo", "Demo SAP Clerk", "sap", "6b6c8c2c0ef34e36fa253dac14eaa819846338593332266687da7dc5030c3963"),
]

# pn, hp, description, group, qty_per, bin, warehouse
RACK = [
    ("6060B0000101", "HP-DEMO-2101", "DEMO bracket left", "BUILD", 2, "1A-2", "H71"),
    ("6060B0000102", "HP-DEMO-2102", "DEMO bracket right", "BUILD", 2, "1A-2", "H71"),
    ("6060B0000103", "", "DEMO bracket shim", "BUILD", 4, "1A-2", "H71"),
    ("6Y70B0000201", "HP-DEMO-2201", "DEMO rail kit", "BUILD", 1, "2A-19", "H71"),
    ("6Y70B0000202", "", "DEMO rail screw", "", 8, "2A-19", "H71"),
    ("6Y70B0000203", "", "DEMO cable arm", "", 1, "2A-4", "H71"),
    ("7K80C0000301", "", "DEMO fan 80mm", "BUILD", 2, "3B-1", "H71"),
    ("7K80C0000302", "", "DEMO fan guard", "", 2, "3B-2", "H71"),
    ("7K80C0000303", "HP-DEMO-2303", "DEMO power lead", "BUILD", 1, "3B-6", "H71"),
    ("8M11D0000401", "", "DEMO bezel front", "BUILD", 1, "3C-1", "H71"),
    ("8M11D0000402", "", "DEMO bezel badge", "", 1, "3C-2", "H71"),
    ("8M11D0000403", "", "DEMO handle left", "BUILD", 1, "4A-1", "H71"),
    ("8M11D0000404", "", "DEMO handle right", "BUILD", 1, "4A-2", "H71"),
    ("9N22E0000501", "HP-DEMO-2501", "DEMO led board", "HV", 1, "4A-8", "H71"),
    ("9N22E0000502", "", "DEMO sensor cable", "HV", 1, "4A-9", "H71"),
    ("9N22E0000503", "", "DEMO mgmt blank", "", 1, "4B-1", "H71"),
    ("1P33F0000601", "", "DEMO screw pack A", "BUILD", 1, "4B-3", "H71"),
    ("1P33F0000602", "", "DEMO screw pack B", "", 1, "4B-4", "H71"),
    ("1P33F0000603", "", "DEMO cage nut", "BUILD", 4, "4C-7", "H71"),
    ("1P33F0000604", "", "DEMO washer kit", "", 2, "4C-7", "H71"),
    ("2Q44G0000701", "", "DEMO air blank 1U", "BUILD", 2, "5A-1", "H71"),
    ("2Q44G0000702", "", "DEMO air blank 2U", "BUILD", 1, "5A-2", "H71"),
    ("2Q44G0000703", "", "DEMO cable tie bag", "", 1, "5A-6", "H71"),
    ("3R55H0000801", "", "DEMO label kit", "BUILD", 1, "5B-1", "H71"),
    ("3R55H0000802", "", "DEMO doc pack", "", 1, "5B-2", "H71"),
    ("3R55H0000803", "HP-DEMO-2803", "DEMO serial tag", "BUILD", 1, "5B-3", "H71"),
    ("4S66J0000901", "", "DEMO pdu cord", "BUILD", 2, "6A-1", "H71"),
    ("4S66J0000902", "", "DEMO ground wire", "HV", 1, "6A-4", "H71"),
    ("4S66J0000903", "", "DEMO clip set", "", 1, "6A-8", "H71"),
    ("5T77K0001001", "HP-DEMO-3001", "DEMO riser card", "BUILD", 1, "6B-2", "H71"),
    ("5T77K0001002", "", "DEMO riser screw", "", 4, "6B-3", "H71"),
    ("5T77K0001003", "", "DEMO nic blank", "BUILD", 1, "7A-1", "H71"),
    ("6U88L0001101", "", "DEMO hdd carrier", "BUILD", 4, "7A-5", "H71"),
    ("6U88L0001102", "", "DEMO hdd screw", "", 8, "7A-6", "H71"),
    ("6U88L0001103", "HP-DEMO-3303", "DEMO backplane cable", "BUILD", 1, "7B-1", "H71"),
    ("7V99M0001201", "", "DEMO dimm blank", "BUILD", 8, "8A-1", "H71"),
    ("7V99M0001202", "", "DEMO cpu blank", "BUILD", 2, "8A-2", "H71"),
    ("7V99M0001203", "", "DEMO heatsink", "BUILD", 2, "8A-6", "H72"),
    ("8W10N0001301", "", "DEMO chassis cover", "BUILD", 1, "8B-1", "H71"),
    ("8W10N0001302", "", "DEMO cover screw", "", 6, "8B-2", "H71"),
    ("8W10N0001303", "", "DEMO intrusion switch", "HV", 1, "9A-1", "H71"),
    ("9X21P0001401", "", "DEMO shipping foam", "", 2, "9A-4", "H71"),
    ("9X21P0001402", "", "DEMO rack nut spare", "BUILD", 1, "104", "H71"),
    ("9X21P0001403", "", "DEMO filler shortage", "BUILD", 1, "SHORTAGE", "H71"),
    ("9X21P0001404", "", "DEMO rail lookalike", "", 1, "2A-19", "H71"),
]

SERVER = [
    ("6Y70B0000301", "HP-DEMO-4101", "DEMO server rail", "BUILD", 1, "AREA01", "H71"),
    ("6Y70B0000301", "", "DEMO server rail extra line", "BUILD", 1, "AREA02", "H71"),
    ("6Y70B0000302", "", "DEMO cable mgmt", "", 1, "AREA03", "H71"),
    ("7K80C0000401", "", "DEMO fan module", "BUILD", 2, "AREA15", "H71"),
    ("7K80C0000402", "", "DEMO fan blank", "", 1, "AREA16", "H71"),
    ("8M11D0000501", "HP-DEMO-4501", "DEMO pdb cable", "HV", 1, "HVAREA11", "H71"),
    ("8M11D0000502", "", "DEMO hv board", "HV", 1, "HVAREA12", "H71"),
    ("8M11D0000503", "", "DEMO hv shield", "HV", 1, "HVCAGE-02", "H71"),
    ("9N22E0000601", "", "DEMO rfid tag", "BUILD", 1, "RFID", "H71"),
    ("9N22E0000602", "", "DEMO asset label", "", 1, "RFID", "H71"),
    ("1P33F0000701", "", "DEMO dimm filler", "BUILD", 4, "AREA21", "H71"),
    ("1P33F0000702", "", "DEMO cpu demo", "BUILD", 2, "AREA22", "H71"),
    ("2Q44G0000801", "", "DEMO heatsink server", "BUILD", 2, "AREA23", "H71"),
    ("2Q44G0000802", "", "DEMO thermal pad", "", 2, "AREA24", "H71"),
    ("3R55H0000901", "HP-DEMO-4901", "DEMO backplane", "BUILD", 1, "AREA30", "H71"),
    ("3R55H0000902", "", "DEMO sas cable", "BUILD", 2, "AREA31", "H71"),
    ("4S66J0001001", "", "DEMO nic card", "BUILD", 1, "AREA40", "H71"),
    ("4S66J0001002", "", "DEMO nic screw", "", 2, "AREA40", "H71"),
    ("5T77K0001101", "", "DEMO power supply", "BUILD", 2, "HVAREA20", "H71"),
    ("5T77K0001102", "", "DEMO psu blank", "", 1, "SHORTAGE", "H71"),
    ("6U88L0001201", "", "DEMO server bezel", "BUILD", 1, "SHORTAGE", "H71"),
    ("6U88L0001202", "", "DEMO server chassis", "BUILD", 1, "88", "H71"),
]

LOCATIONS = [
    ("loc_stock", "STOCK", "Warehouse stock", "warehouse"),
    ("loc_ka", "KITTING-A", "Kitting area A", "kitting"),
    ("loc_kb", "KITTING-B", "Kitting area B", "kitting"),
    ("loc_kh", "KITTING-HV", "Kitting HV area", "kitting"),
    ("loc_build", "KIT-BUILD", "Kit build", "kitting"),
    ("loc_cp1", "CHECKPOINT-1", "Checkpoint 1 kitting check", "checkpoint"),
    ("loc_cp2", "CHECKPOINT-2", "Checkpoint 2 material production", "checkpoint"),
    ("loc_dmg", "DAMAGED-CAGE", "Damaged cage", "damaged_cage"),
    ("loc_p1", "PRODUCTION-P1", "Production phase 1", "production"),
]


def lines_for(mo_id, rows, build_qty, mismatch_index=None):
    out = []
    for i, (pn, hp, desc, grp, per, bin_no, wh) in enumerate(rows, start=1):
        total = per * build_qty
        if mismatch_index == i:
            total = total - 1
        out.append({
            "id": f"ln_{mo_id}_{i:02d}",
            "mo_id": mo_id,
            "line_no": str(i),
            "component_pn": pn,
            "hp_pn": hp,
            "description": desc,
            "pn_grp": grp,
            "qty_per": str(per),
            "total_qty": str(total),
            "bin_no": bin_no,
            "warehouse": wh,
            "qty_picked": "0",
            "qty_cp1": "0",
            "qty_cp2": "0",
        })
    return out


def blank_mo(**kw):
    base = {
        "hold_reason": "",
        "hold_checkpoint": "",
        "picking_started_at": "",
        "built_at": "",
        "checked_at": "",
        "mp_verified_at": "",
        "delivered_at": "",
        "status": "created",
    }
    base.update(kw)
    return base


def main():
    assert len(RACK) == 45, len(RACK)
    assert len(SERVER) == 22, len(SERVER)
    users = [
        {
            "email": email,
            "name": name,
            "role": role,
            "password_hash": digest,
            "language": "en",
            "active": "yes",
        }
        for email, name, role, digest in USERS
    ]
    mos = [
        blank_mo(
            id="mo_rack_demo",
            pick_list_no="PULK6DEMO0001",
            mo_no="MO:100099990001",
            mo_alt="F-DEMORACK1",
            fg_pn="5R90FG0009001",
            model_rack="900-101, RACK DEMO",
            kit_type="Rack",
            build_date="2026-12-03",
            build_qty="4",
            assigned_to="operator@demo",
            created_by="supervisor@demo",
            created_at="RELATIVE",
            updated_at="RELATIVE",
        ),
        blank_mo(
            id="mo_server_demo",
            pick_list_no="PULK6DEMO0002",
            mo_no="MO:100099990002",
            mo_alt="F-DEMOSERV1",
            fg_pn="5S80FG0008001",
            model_rack="900-202, SERVER DEMO",
            kit_type="Server",
            build_date="2026-12-04",
            build_qty="8",
            assigned_to="",
            created_by="supervisor@demo",
            created_at="RELATIVE",
            updated_at="RELATIVE",
        ),
    ]
    mo_lines = lines_for("mo_rack_demo", RACK, 4, mismatch_index=42) + lines_for("mo_server_demo", SERVER, 8)
    scan_rules = build_scan_rules(mo_lines)
    locations = [
        {"id": i, "code": code, "name": name, "kind": kind, "active": "yes"}
        for i, code, name, kind in LOCATIONS
    ]
    data = {
        "version": 1,
        "users": users,
        "mos": mos,
        "mo_lines": mo_lines,
        "scans": [],
        "movements": [],
        "returns": [],
        "audit_log": [],
        "locations": locations,
        "scan_rules": scan_rules,
    }
    write_seed_js(data)
    write_sheet_csv(data)
    write_sample_mo("sample-mo-rack.csv", mos[0], [ln for ln in mo_lines if ln["mo_id"] == "mo_rack_demo"])
    write_sample_mo("sample-mo-server.csv", mos[1], [ln for ln in mo_lines if ln["mo_id"] == "mo_server_demo"])
    print(f"rack lines {len(RACK)} server lines {len(SERVER)}")


def write_seed_js(data):
    payload = json.dumps(data, indent=2)
    js = f"""/* Fictional demo data. Passwords are not stored here — only SHA-256 hashes. See the README. */
var SEED = (function () {{
  var created = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
  function day(offset) {{
    var d = new Date(Date.now() + offset * 86400000);
    try {{
      return new Intl.DateTimeFormat('en-CA', {{ timeZone: 'America/Chicago' }}).format(d);
    }} catch (e) {{
      return d.toISOString().slice(0, 10);
    }}
  }}
  var data = {payload};
  data.mos.forEach(function (mo, index) {{
    mo.created_at = created;
    mo.updated_at = created;
    mo.build_date = day(index);
  }});
  return data;
}})();
"""
    (ROOT / "js" / "seed.js").write_text(js, encoding="utf-8")


SHEET_COLUMNS = {
    "users": ["email", "name", "role", "password_hash", "language", "active"],
    "mos": ["id", "pick_list_no", "mo_no", "mo_alt", "fg_pn", "model_rack", "kit_type", "build_date", "build_qty", "status", "hold_reason", "hold_checkpoint", "assigned_to", "created_by", "created_at", "picking_started_at", "built_at", "checked_at", "mp_verified_at", "delivered_at", "updated_at"],
    "mo_lines": ["id", "mo_id", "line_no", "component_pn", "hp_pn", "description", "pn_grp", "qty_per", "total_qty", "bin_no", "warehouse", "qty_picked", "qty_cp1", "qty_cp2"],
    "scans": ["id", "mo_id", "line_id", "stage", "pn", "lot", "qty", "result", "note", "user_email", "created_at"],
    "movements": ["id", "person_name", "move_date", "material", "description", "num_boxes", "qty", "location_from", "location_to", "checked_physically", "updated_sap", "comments", "checked_by", "checked_date", "mo_id", "created_by", "created_at"],
    "returns": ["id", "mo_id", "type", "pn", "part_description", "qty", "reason", "details", "status", "location_to", "requested_by", "approved_by", "decided_at", "decision_note", "created_at"],
    "audit_log": ["id", "user_email", "action", "entity", "entity_id", "before_json", "after_json", "created_at"],
    "locations": ["id", "code", "name", "kind", "active"],
    "scan_rules": ["PN", "rule", "reason", "updated_by", "updated_at"],
}


def build_scan_rules(lines):
    by_bin = {}
    by_pn = {}
    for ln in lines:
        pn = ln["component_pn"]
        by_pn[pn] = ln
        bin_no = ln["bin_no"]
        if bin_no and bin_no != "SHORTAGE":
            by_bin.setdefault(bin_no, set()).add(pn)
    shared = set()
    for pns in by_bin.values():
        if len(pns) > 1:
            shared.update(pns)
    rules = []
    seen = set()

    def add(pn, rule, reason):
        if pn in seen:
            return
        seen.add(pn)
        rules.append({
            "PN": pn,
            "rule": rule,
            "reason": reason,
            "updated_by": "supervisor@demo",
            "updated_at": "2026-12-03T14:00:00.000Z",
        })

    for pn, ln in by_pn.items():
        if pn in shared:
            add(pn, "REQUIRED_LINE", "Shared bin. Scan the part once. These parts look alike.")
        elif ln["pn_grp"] == "HV":
            add(pn, "REQUIRED_PACKAGE", "HV part. Scan the part and the quantity on each package.")
        elif "screw" in ln["description"].lower():
            add(pn, "CONFIRM_ONLY", "Cheap screws. Tap Picked. Do not scan every piece.")
    rules.sort(key=lambda row: row["PN"])
    return rules


def write_sheet_csv(data):
    folder = ROOT / "data" / "sheet"
    folder.mkdir(parents=True, exist_ok=True)
    fixed = json.loads(json.dumps(data))
    for mo in fixed["mos"]:
        if mo["created_at"] == "RELATIVE":
            mo["created_at"] = "2026-12-03T14:00:00.000Z"
            mo["updated_at"] = "2026-12-03T14:00:00.000Z"
    for name, cols in SHEET_COLUMNS.items():
        rows = fixed[name]
        with (folder / f"{name}.csv").open("w", encoding="utf-8", newline="") as fh:
            writer = csv.DictWriter(fh, fieldnames=cols, extrasaction="ignore")
            writer.writeheader()
            for row in rows:
                writer.writerow({k: row.get(k, "") for k in cols})


def write_sample_mo(filename, mo, lines):
    path = ROOT / "data" / filename
    with path.open("w", encoding="utf-8", newline="") as fh:
        writer = csv.writer(fh)
        for key in ("pick_list_no", "mo_no", "mo_alt", "fg_pn", "model_rack", "kit_type", "build_date", "build_qty"):
            writer.writerow([key, mo[key]])
        if mo.get("assigned_to"):
            writer.writerow(["assigned_to", mo["assigned_to"]])
        writer.writerow(["component_pn", "hp_pn", "description", "pn_grp", "qty_per", "total_qty", "bin_no", "warehouse"])
        for ln in lines:
            writer.writerow([ln["component_pn"], ln["hp_pn"], ln["description"], ln["pn_grp"], ln["qty_per"], ln["total_qty"], ln["bin_no"], ln["warehouse"]])


if __name__ == "__main__":
    main()
