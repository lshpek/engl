import json
from pathlib import Path

from scripts.pipeline.schemas import ContentBundle


def test_starter_a1_bundle_is_valid() -> None:
    starter_path = Path("data/pipeline/starter_a1.json")
    assert starter_path.exists()
    raw = json.loads(starter_path.read_text(encoding="utf-8"))
    bundle = ContentBundle.model_validate(raw)

    assert len(bundle.units) == 3
    total_items = sum(len(u.lexicon_items) for u in bundle.units)
    assert total_items == 18
    for unit in bundle.units:
        for item in unit.lexicon_items:
            assert "___" in item.cloze_sentence_en
