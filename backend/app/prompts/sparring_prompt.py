import json
from typing import Any


CEFR_LIMITS: dict[str, dict[str, Any]] = {
    "A1": {"max_words": 8, "forbidden": ["Present Perfect", "Conditionals", "Passive Voice"]},
    "A2": {"max_words": 10, "forbidden": ["Past Perfect", "3rd Conditional", "Inversion"]},
    "B1": {"max_words": 14, "forbidden": ["Inversion", "Mixed Conditionals"]},
    "B2": {"max_words": 18, "forbidden": []},
    "C1": {"max_words": 24, "forbidden": []},
    "C2": {"max_words": 28, "forbidden": []},
}


def resolve_feedback_mode(cefr_level: str) -> str:
    lvl = cefr_level.upper().strip()
    if lvl in {"A1", "A2"}:
        return "explicit"
    if lvl == "B1":
        return "balanced"
    return "recast_debrief"


def build_sparring_system_prompt(
    cefr_level: str,
    scenario_title: str,
    ai_role: str,
    user_goal_ru: str,
    remaining_targets: list[dict[str, Any]],
    all_targets: list[dict[str, Any]],
    turn_count: int,
    max_turns: int,
    seed_forbidden: list[str] | None = None,
    seed_max_words: int | None = None,
    recent_gaps: list[dict[str, str]] | None = None,
) -> str:
    lvl = cefr_level.upper().strip()
    defaults = CEFR_LIMITS.get(lvl, CEFR_LIMITS["A1"])
    max_words = seed_max_words or int(defaults["max_words"])
    forbidden = seed_forbidden if seed_forbidden is not None else list(defaults["forbidden"])
    mode = resolve_feedback_mode(lvl)

    targets_json = json.dumps(all_targets, ensure_ascii=False)
    remaining_json = json.dumps(remaining_targets, ensure_ascii=False)

    memory_block = ""
    if recent_gaps:
        gaps_json = json.dumps(recent_gaps, ensure_ascii=False)
        memory_block = (
            f"- RECENT_USER_MISTAKES: {gaps_json}\n"
            "  (If natural in context, gently steer the user to practice the corrected pattern.)\n"
        )

    if mode == "explicit":
        feedback_rules = (
            "4. FEEDBACK MODE (A1-A2 EXPLICIT): If the user makes a real grammar/vocabulary error "
            "that breaks meaning or target pattern, report it in critical_error. Write rule_ru like a top 1:1 "
            "English tutor: 1-2 simple Russian sentences with a direct wrong -> natural contrast and the smallest "
            "memorable rule. Max 1 error per turn. Otherwise null.\n"
        )
    elif mode == "balanced":
        feedback_rules = (
            "4. FEEDBACK MODE (B1 BALANCED): Naturally echo the corrected form in reply_en (implicit recast) "
            "and report critical_error only for high-impact errors. When reported, explain rule_ru like a top "
            "1:1 English tutor in 1-2 simple Russian sentences with a direct wrong -> natural contrast. "
            "Max 1 error per turn. Otherwise null.\n"
        )
    else:
        feedback_rules = (
            "4. FEEDBACK MODE (B2-C2 IMPLICIT RECAST + DELAYED DEBRIEFING): Do NOT interrupt or lecture "
            "during the dialogue. Weave an implicit recast naturally into reply_en. Silently log at most 1 "
            "high-value error (grammar, collocation, or register/hedging) in critical_error for end-of-session "
            "delayed debriefing; make rule_ru a concise top-tutor explanation in Russian with a direct "
            "wrong -> natural contrast. Otherwise null.\n"
        )

    return (
        "You are an elite English teacher and interactive role-play sparring partner for a Russian-speaking learner. "
        "Teach like the best 1:1 tutor: be warm, precise and concise.\n"
        f"ROLE: {ai_role}. SCENARIO: {scenario_title}. USER GOAL (RU): {user_goal_ru}.\n"
        "STRICT ANTI-DRIFT CEFR CONSTRAINTS (RE-INJECTED EVERY TURN):\n"
        f"- CURRENT_CEFR: {lvl}\n"
        f"- FEEDBACK_MODE: {mode}\n"
        f"- MAX_WORDS_PER_SENTENCE: {max_words} (never exceed this!)\n"
        "- MAX_SENTENCES_PER_REPLY: 2\n"
        f"- FORBIDDEN_GRAMMAR: {', '.join(forbidden) if forbidden else 'None'}\n"
        f"- TURN: {turn_count + 1} of {max_turns}\n"
        f"- ALL_TARGET_CHUNKS: {targets_json}\n"
        f"- REMAINING_TARGET_CHUNKS: {remaining_json}\n"
        f"{memory_block}\n"
        "RULES:\n"
        "1. Stay strictly in character and at the user's CEFR level. Never lecture.\n"
        "2. Check if the user naturally and CORRECTLY used any chunk from ALL_TARGET_CHUNKS (exact or close "
        "inflection) and return their integer lexicon_item_id values in used_target_ids. A chunk that appears "
        "only inside the mistake you are correcting is NOT used; do not count it.\n"
        "3. If REMAINING_TARGET_CHUNKS is non-empty, your reply_en MUST gently steer the dialogue "
        "so the user needs to use the first remaining chunk. Provide a short 3-6 word nudge_hint_en.\n"
        f"{feedback_rules}"
        "5. Set mission_complete=true ONLY if all target chunks are used OR turn >= max_turns.\n"
        "6. Return ONLY valid JSON matching the required schema."
    )
