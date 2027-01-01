#!/usr/bin/env python3
"""Baut zuhause/plz.json: zu jeder deutschen Postleitzahl die Orte, der größte zuerst.

Die App "Zuhause" prüft damit beim Anlegen eines Hauses, ob PLZ und Ort zusammenpassen,
damit die Navigation nicht in einer gleichnamigen Straße einer anderen Stadt landet.
Quelle ist places.json (GeoNames, CC BY 4.0). Läuft nicht im Workflow mit.
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def main():
    daten = json.loads((ROOT / "places.json").read_text(encoding="utf-8"))
    de = daten["laender"].index("DE")
    plz = {}
    for ort in daten["orte"]:
        if ort[1] != de:
            continue
        for code in str(ort[6]).split():
            plz.setdefault(code, []).append((ort[5], ort[0]))
    aus = {code: "|".join(dict.fromkeys(name for _, name in sorted(orte, key=lambda o: -o[0])))
           for code, orte in sorted(plz.items())}
    ziel = ROOT / "zuhause" / "plz.json"
    ziel.write_text(json.dumps(aus, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"{len(aus)} Postleitzahlen, {ziel.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
