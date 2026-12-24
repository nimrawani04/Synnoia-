"""Instant deterministic local meeting intelligence engine (zero API keys).

Analyzes every turn to detect:
- Ideas / proposals (and who said them FIRST)
- Refinements / building-on / support / adoption
- Conflicts / disagreements (with severity and topic attribution)
- Topic shifts (via explicit pivot cues + keyword cluster drift)
- Directed Speaker-to-Speaker influence graph & composite Influence Score
- Analytics & chart series (speaking vs influence, topic participation,
  topic transitions, conflict pairs, and natural-language insights).
"""

from __future__ import annotations

import re
from collections import Counter, defaultdict

from ..models import (
    Conflict,
    ConflictSeverity,
    EdgeKind,
    Idea,
    InfluenceEdge,
    InsightHighlight,
    MeetingAnalytics,
    MeetingState,
    MeetingSummaryReport,
    Sentiment,
    Speaker,
    TOPIC_PALETTE,
    TopicSegment,
    Utterance,
)

STOPWORDS = {
    "the", "and", "for", "that", "this", "with", "from", "have", "will", "would",
    "could", "should", "about", "what", "when", "where", "which", "while", "there",
    "their", "they", "them", "just", "like", "know", "really", "very", "also",
    "into", "over", "only", "more", "most", "some", "such", "than", "then", "been",
    "were", "here", "make", "made", "need", "want", "think", "going", "good", "well",
    "let", "lets", "can", "cant", "dont", "does", "did", "not", "but", "yes", "yeah",
    "okay", "ok", "right", "sure", "maybe", "our", "your", "all", "are", "was", "has",
    "had", "one", "two", "three", "first", "second", "still", "even", "much", "back",
    "actually", "basically", "agree", "disagree", "idea", "point", "thing", "things",
    "guys", "team", "everyone", "people", "something", "anything", "everything",
    "bhai", "haan", "nahi", "kar", "karein", "karenge", "hona", "hai", "hain", "ko",
}

TOPIC_LEXICONS: dict[str, set[str]] = {
    "Launch Timeline": {
        "launch", "timeline", "deadline", "date", "feb", "february", "march", "april",
        "quarter", "q1", "q2", "delay", "schedule", "milestone", "ship", "release", "week",
    },
    "Pricing Strategy": {
        "price", "pricing", "freemium", "free", "paid", "subscription", "tier", "pro",
        "enterprise", "discount", "revenue", "margin", "trial", "cost", "budget", "rupees", "dollar",
    },
    "Marketing & Growth": {
        "marketing", "campaign", "ads", "influencer", "creator", "social", "content",
        "seo", "brand", "growth", "acquisition", "funnel", "press", "referral", "community",
    },
    "AI Assistant Feature": {
        "ai", "llm", "model", "assistant", "copilot", "api", "inhouse", "fine-tune",
        "latency", "voice", "agent", "prompt", "accuracy", "automation", "feature", "gemini",
    },
    "Security & Rollout": {
        "security", "privacy", "audit", "compliance", "encryption", "beta", "canary",
        "rollout", "staging", "risk", "gdpr", "soc2", "auth", "permission", "big-bang", "phased",
    },
    "UX & Onboarding": {
        "ux", "ui", "design", "onboarding", "flow", "mobile", "screen", "retention",
        "churn", "tutorial", "signup", "dashboard", "graph", "chart", "accessibility",
    },
    "Operations & Support": {
        "support", "ops", "hiring", "bandwidth", "capacity", "qa", "testing", "bugs",
        "sla", "uptime", "monitoring", "incident", "customer", "feedback",
    },
}

PROPOSAL_CUES = [
    r"\bi think we should\b",
    r"\bwe should\b",
    r"\bmy proposal is\b",
    r"\bi propose\b",
    r"\bwhat if we\b",
    r"\blet's go with\b",
    r"\blets go with\b",
    r"\blet's launch\b",
    r"\blet's build\b",
    r"\blet's run\b",
    r"\blet's offer\b",
    r"\blet's do\b",
    r"\bi recommend\b",
    r"\bwe could\b",
    r"\bhow about\b",
    r"\bbetter approach would be\b",
    r"\bmy suggestion\b",
    r"\bkar sakte hain\b",
    r"\bkarna chahiye\b",
]

AGREE_CUES = [
    r"\bi agree\b",
    r"\bagreed\b",
    r"\bgreat idea\b",
    r"\blove that\b",
    r"\bbuilding on\b",
    r"\bto build on\b",
    r"\badding to\b",
    r"\bplus one\b",
    r"\+1\b",
    r"\bexact(ly)?\b",
    r"\bmakes sense\b",
    r"\bthat works\b",
    r"\bsmart move\b",
    r"\bfully support\b",
    r"\bi'm in favor\b",
    r"\blet's adopt\b",
    r"\bfinalize\b",
    r"\blocked in\b",
    r"\bapproved\b",
    r"\bcompromise\b",
    r"\bbilkul sahi\b",
]

ADOPT_CUES = [
    r"\blet's adopt\b",
    r"\bfinalize\b",
    r"\bdecision\b",
    r"\block(ed)? in\b",
    r"\bwe'll go with\b",
    r"\bwe will go with\b",
    r"\bapproved\b",
    r"\bofficial plan\b",
    r"\bsettled\b",
    r"\bagreed on\b",
    r"\bworks out\b",
]

CONFLICT_CUES = [
    r"\bi disagree\b",
    r"\bpush back\b",
    r"\bnot sure about\b",
    r"\bworried about\b",
    r"\bproblem with\b",
    r"\brisk(y)?\b",
    r"\bwon't work\b",
    r"\bwill not work\b",
    r"\btoo early\b",
    r"\btoo expensive\b",
    r"\binstead of\b",
    r"\brather than\b",
    r"\bno,\s",
    r"\bhowever\b",
    r"\bon the other hand\b",
    r"\bi have concerns\b",
    r"\bconflict\b",
    r"\bopposite\b",
    r"\bnahi\b",
    r"\bwrong\b",
]

PIVOT_CUES = [
    r"\bmoving on\b",
    r"\bnext topic\b",
    r"\blet's talk about\b",
    r"\bshifting to\b",
    r"\bswitch(ing)? to\b",
    r"\bspeaking of\b",
    r"\bon another note\b",
    r"\bchanging gears\b",
    r"\bbefore we wrap\b",
    r"\bnow regarding\b",
    r"\blet's discuss\b",
]


def extract_keywords(text: str) -> list[str]:
    words = re.findall(r"[a-zA-Z0-9][a-zA-Z0-9\-']{2,}", text.lower())
    return [w for w in words if w not in STOPWORDS]


def _has_any(text_lower: str, patterns: list[str]) -> bool:
    return any(re.search(p, text_lower) for p in patterns)


def detect_sentiment(text: str) -> Sentiment:
    tl = text.lower()
    if any(w in tl for w in ("blocker", "critical", "urgent", "immediately", "cannot ship", "must fix", "risk")):
        return "urgent"
    if _has_any(tl, CONFLICT_CUES) or any(w in tl for w in ("concern", "doubt", "skeptical", "hard")):
        return "skeptical"
    if _has_any(tl, AGREE_CUES) or any(w in tl for w in ("excited", "great", "strong", "awesome", "love", "win")):
        return "positive"
    return "neutral"


def guess_topic_label(text: str, fallback: str = "General Discussion") -> tuple[str, int]:
    kws = set(extract_keywords(text))
    if not kws:
        return fallback, 0
    best_label = fallback
    best_score = 0
    for label, lex in TOPIC_LEXICONS.items():
        score = len(kws & lex)
        if score > best_score:
            best_score = score
            best_label = label
    return best_label, best_score


def shorten_idea_title(text: str) -> str:
    cleaned = re.sub(
        r"^(i think we should|we should|my proposal is to|my proposal is|i propose|what if we|let's|lets|i recommend|how about|actually|building on [^,]+,)\s*",
        "",
        text.strip(),
        flags=re.IGNORECASE,
    )
    cleaned = cleaned.split(".")[0].split("?")[0].strip()
    words = cleaned.split()
    title = " ".join(words[:7])
    if len(words) > 7:
        title += "…"
    return title[:1].upper() + title[1:] if title else "Proposed Approach"


def _add_or_update_edge(
    state: MeetingState,
    source_id: str,
    target_id: str,
    kind: EdgeKind,
    weight: float,
    label: str,
    seq: int,
) -> None:
    if source_id == target_id:
        return
    for edge in state.influence_edges:
        if edge.source_speaker_id == source_id and edge.target_speaker_id == target_id and edge.kind == kind:
            edge.weight = round(edge.weight + weight, 2)
            if seq not in edge.evidence_seqs:
                edge.evidence_seqs.append(seq)
            return
    edge_id = f"E{len(state.influence_edges) + 1}"
    state.influence_edges.append(
        InfluenceEdge(
            id=edge_id,
            source_speaker_id=source_id,
            target_speaker_id=target_id,
            weight=round(weight, 2),
            kind=kind,
            label=label,
            evidence_seqs=[seq],
        )
    )


def _find_referenced_speaker(text: str, state: MeetingState, exclude_id: str) -> Speaker | None:
    tl = text.lower()
    for sp in state.speakers:
        if sp.id == exclude_id:
            continue
        first_name = sp.name.lower().split()[0]
        if len(first_name) >= 3 and re.search(rf"\b{re.escape(first_name)}\b", tl):
            return sp
    return None


def _find_related_idea(
    kws: list[str],
    state: MeetingState,
    topic_id: str,
    exclude_speaker_id: str | None = None,
) -> Idea | None:
    kw_set = set(kws)
    best: Idea | None = None
    best_score = 0.0
    for idea in reversed(state.ideas):
        if exclude_speaker_id and idea.originator_id == exclude_speaker_id:
            continue
        idea_kws = set(idea.keywords)
        overlap = len(kw_set & idea_kws)
        same_topic_bonus = 0.6 if idea.topic_id == topic_id else 0.0
        recency_bonus = 0.3 / (1 + max(0, (len(state.utterances) - idea.first_seq)) * 0.2)
        score = overlap + same_topic_bonus + recency_bonus
        if overlap >= 1 and score > best_score:
            best_score = score
            best = idea
    return best


def analyze_and_append_turn(
    state: MeetingState,
    speaker: Speaker,
    text: str,
    duration_s: float | None = None,
    topic_hint: str | None = None,
    source: str = "live_input",
) -> dict:
    """Process one new turn, mutate `state`, recompute analytics, return delta events."""
    events: list[tuple[str, dict]] = []
    seq = len(state.utterances) + 1
    words = text.split()
    word_count = len(words)
    est_duration = duration_s if duration_s is not None else max(2.2, round(word_count * 0.42, 1))
    last_ts = (
        state.utterances[-1].timestamp_s + state.utterances[-1].duration_s + 0.8
        if state.utterances
        else 0.0
    )
    tl = text.lower()
    kws = extract_keywords(text)

    if speaker.first_seq is None:
        speaker.first_seq = seq
    speaker.turn_count += 1
    speaker.word_count += word_count
    speaker.speaking_seconds = round(speaker.speaking_seconds + est_duration, 1)

    # 1. Topic tracking & shift detection
    current_topic = next((t for t in state.topics if t.id == state.active_topic_id), None)
    guessed_label, score = guess_topic_label(text, fallback=current_topic.label if current_topic else "Opening & Goals")
    explicit_pivot = _has_any(tl, PIVOT_CUES)
    is_topic_shift = False

    if topic_hint:
        topic_label = topic_hint
        if not current_topic or current_topic.label.lower() != topic_hint.lower():
            is_topic_shift = current_topic is not None
    elif not current_topic:
        topic_label = guessed_label if score > 0 else "Opening & Goals"
    elif (explicit_pivot and score >= 1 and guessed_label != current_topic.label) or (
        score >= 2 and guessed_label != current_topic.label
    ):
        topic_label = guessed_label
        is_topic_shift = True
    else:
        topic_label = current_topic.label

    utt_id = f"U{seq}"

    if not current_topic or is_topic_shift:
        new_topic_id = f"T{len(state.topics) + 1}"
        color = TOPIC_PALETTE[len(state.topics) % len(TOPIC_PALETTE)]
        topic_obj = TopicSegment(
            id=new_topic_id,
            order=len(state.topics) + 1,
            label=topic_label,
            summary=text[:110] + ("…" if len(text) > 110 else ""),
            color=color,
            start_seq=seq,
            end_seq=seq,
            start_timestamp_s=round(last_ts, 1),
            end_timestamp_s=round(last_ts + est_duration, 1),
            initiated_by_speaker_id=speaker.id,
            trigger_utterance_id=utt_id,
            keywords=kws[:8],
            turn_count=1,
            speaker_ids=[speaker.id],
        )
        state.topics.append(topic_obj)
        state.active_topic_id = new_topic_id
        current_topic = topic_obj
        if is_topic_shift:
            speaker.topic_shifts_led += 1
            events.append(("topic.shifted", topic_obj.model_dump()))
            # Record topic redirect influence on the previous active speaker
            if state.utterances:
                prev_spk_id = state.utterances[-1].speaker_id
                _add_or_update_edge(
                    state,
                    speaker.id,
                    prev_spk_id,
                    "redirects_topic",
                    1.0,
                    f"Shifted topic to {topic_label}",
                    seq,
                )
    else:
        current_topic.end_seq = seq
        current_topic.end_timestamp_s = round(last_ts + est_duration, 1)
        current_topic.turn_count += 1
        if speaker.id not in current_topic.speaker_ids:
            current_topic.speaker_ids.append(speaker.id)
        for kw in kws[:4]:
            if kw not in current_topic.keywords and len(current_topic.keywords) < 12:
                current_topic.keywords.append(kw)

    sentiment = detect_sentiment(text)
    tags: list[str] = []
    if is_topic_shift:
        tags.append("Topic Shift")
    elif current_topic.start_seq == seq:
        tags.append("First Mention")

    utt = Utterance(
        id=utt_id,
        seq=seq,
        timestamp_s=round(last_ts, 1),
        duration_s=est_duration,
        speaker_id=speaker.id,
        text=text.strip(),
        topic_id=current_topic.id,
        sentiment=sentiment,
        tags=tags,
        is_topic_shift=is_topic_shift,
        is_first_mention_of_topic=(current_topic.start_seq == seq),
        source=source,
    )

    referenced_speaker = _find_referenced_speaker(text, state, exclude_id=speaker.id)
    related_idea = _find_related_idea(kws, state, current_topic.id, exclude_speaker_id=speaker.id)
    is_proposal = _has_any(tl, PROPOSAL_CUES)
    is_agree = _has_any(tl, AGREE_CUES)
    is_adopt = _has_any(tl, ADOPT_CUES)
    is_conflict = _has_any(tl, CONFLICT_CUES)

    # 2. Support / Building on / Adoption
    target_speaker_id: str | None = None
    if is_agree or is_adopt:
        if referenced_speaker:
            target_speaker_id = referenced_speaker.id
        elif related_idea:
            target_speaker_id = related_idea.originator_id
        elif state.utterances:
            prev = next((s for s in state.speakers if s.id == state.utterances[-1].speaker_id), None)
            if prev and prev.id != speaker.id:
                target_speaker_id = prev.id

        if target_speaker_id:
            target_spk = next((s for s in state.speakers if s.id == target_speaker_id), None)
            edge_kind: EdgeKind = "adopts" if is_adopt else ("builds_on" if is_proposal else "supports")
            weight = 2.0 if is_adopt else (1.5 if is_proposal else 1.1)
            label = "Adopted idea" if is_adopt else ("Built on idea" if is_proposal else "Supported point")
            _add_or_update_edge(state, target_speaker_id, speaker.id, edge_kind, weight, label, seq)
            utt.influenced_by_speaker_id = target_speaker_id
            if target_spk:
                target_spk.support_received += 1
                if is_proposal:
                    target_spk.built_upon_count += 1
            utt.tags.append("Adoption" if is_adopt else ("Builds On" if is_proposal else "Agreement"))

            if related_idea:
                if speaker.id not in related_idea.supporter_ids:
                    related_idea.supporter_ids.append(speaker.id)
                if is_proposal and speaker.id not in related_idea.refined_by_ids:
                    related_idea.refined_by_ids.append(speaker.id)
                related_idea.influence_weight = round(related_idea.influence_weight + weight, 2)
                if is_adopt:
                    related_idea.status = "compromise" if "compromise" in tl else "adopted"
                    related_idea.outcome_note = f"Finalized by {speaker.name} (Turn #{seq})"
                elif related_idea.status == "proposed":
                    related_idea.status = "building"
                if related_idea.id not in utt.idea_ids:
                    utt.idea_ids.append(related_idea.id)
                events.append(("idea.updated", related_idea.model_dump()))

    # 3. New Idea extraction
    created_idea: Idea | None = None
    if is_proposal:
        idea_id = f"I{len(state.ideas) + 1}"
        parent_id = related_idea.id if (related_idea and (is_agree or referenced_speaker or "instead" in tl)) else None
        created_idea = Idea(
            id=idea_id,
            title=shorten_idea_title(text),
            summary=text.strip(),
            originator_id=speaker.id,
            first_seq=seq,
            first_timestamp_s=round(last_ts, 1),
            topic_id=current_topic.id,
            status="adopted" if is_adopt else "proposed",
            parent_idea_id=parent_id,
            supporter_ids=[speaker.id],
            influence_weight=1.5 if parent_id else 1.0,
            keywords=kws[:8],
        )
        state.ideas.append(created_idea)
        speaker.ideas_proposed += 1
        utt.idea_ids.append(idea_id)
        if "New Idea" not in utt.tags:
            utt.tags.append("New Idea")
        events.append(("idea.updated", created_idea.model_dump()))

    # 4. Conflict detection
    if is_conflict and state.utterances:
        opponent_id: str | None = None
        opponent_utt: Utterance | None = None
        if referenced_speaker:
            opponent_id = referenced_speaker.id
            for u in reversed(state.utterances):
                if u.speaker_id == opponent_id:
                    opponent_utt = u
                    break
        elif related_idea:
            opponent_id = related_idea.originator_id
            for u in reversed(state.utterances):
                if u.speaker_id == opponent_id and related_idea.id in u.idea_ids:
                    opponent_utt = u
                    break
        if not opponent_utt:
            for u in reversed(state.utterances):
                if u.speaker_id != speaker.id and u.topic_id == current_topic.id:
                    opponent_utt = u
                    opponent_id = u.speaker_id
                    break

        if opponent_id and opponent_utt and opponent_id != speaker.id:
            severity: ConflictSeverity = "high" if any(
                w in tl for w in ("disagree", "won't work", "cannot", "blocker", "risk", "wrong", "no,")
            ) else "medium"
            opp_spk = next((s for s in state.speakers if s.id == opponent_id), None)
            conflict_id = f"C{len(state.conflicts) + 1}"
            conflict = Conflict(
                id=conflict_id,
                topic_id=current_topic.id,
                title=f"{current_topic.label}: {opp_spk.name if opp_spk else opponent_id} vs {speaker.name}",
                summary=text.strip()[:160],
                speaker_a_id=opponent_id,
                speaker_b_id=speaker.id,
                utterance_a_id=opponent_utt.id,
                utterance_b_id=utt.id,
                idea_a_id=related_idea.id if related_idea else None,
                idea_b_id=created_idea.id if created_idea else None,
                seq=seq,
                severity=severity,
                status="open",
            )
            state.conflicts.append(conflict)
            utt.conflict_ids.append(conflict_id)
            opponent_utt.conflict_ids.append(conflict_id)
            if "Conflict" not in utt.tags:
                utt.tags.append("Conflict")
            if related_idea and speaker.id not in related_idea.opponent_ids:
                related_idea.opponent_ids.append(speaker.id)
                events.append(("idea.updated", related_idea.model_dump()))
            if opp_spk:
                opp_spk.conflicts_involved += 1
            speaker.conflicts_involved += 1
            _add_or_update_edge(
                state,
                speaker.id,
                opponent_id,
                "challenges",
                1.2,
                f"Challenged on {current_topic.label}",
                seq,
            )
            events.append(("conflict.detected", conflict.model_dump()))

    state.utterances.append(utt)
    events.insert(0, ("utterance.added", utt.model_dump()))

    recompute_analytics(state)
    events.append(("analytics.updated", state.analytics.model_dump()))
    return {"utterance": utt, "events": events}


def recompute_analytics(state: MeetingState) -> MeetingAnalytics:
    """Recompute all speaker influence scores, ranks, graph series, and insights."""
    if not state.speakers:
        state.analytics = MeetingAnalytics()
        return state.analytics

    spk_map = {s.id: s for s in state.speakers}

    # Reset derived counters so recomputation is 100% idempotent
    for s in state.speakers:
        s.turn_count = 0
        s.word_count = 0
        s.speaking_seconds = 0.0
        s.first_seq = None
        s.ideas_proposed = 0
        s.ideas_adopted = 0
        s.conflicts_involved = 0
        s.topic_shifts_led = 0
        s.support_received = 0
        s.built_upon_count = 0

    for u in state.utterances:
        s = spk_map.get(u.speaker_id)
        if not s:
            continue
        if s.first_seq is None:
            s.first_seq = u.seq
        s.turn_count += 1
        s.word_count += len(u.text.split())
        s.speaking_seconds = round(s.speaking_seconds + u.duration_s, 1)

    for idea in state.ideas:
        s = spk_map.get(idea.originator_id)
        if not s:
            continue
        s.ideas_proposed += 1
        if idea.status in ("adopted", "compromise"):
            s.ideas_adopted += 1
        s.built_upon_count += len([r for r in idea.refined_by_ids if r != idea.originator_id])
        s.support_received += len([r for r in idea.supporter_ids if r != idea.originator_id])

    for c in state.conflicts:
        if c.speaker_a_id in spk_map:
            spk_map[c.speaker_a_id].conflicts_involved += 1
        if c.speaker_b_id in spk_map:
            spk_map[c.speaker_b_id].conflicts_involved += 1

    for t in state.topics:
        if t.order > 1 and t.initiated_by_speaker_id in spk_map:
            spk_map[t.initiated_by_speaker_id].topic_shifts_led += 1

    # Outgoing influence weight (A -> B means A influenced B for supports/builds_on/adopts/redirects)
    outgoing_weight: dict[str, float] = defaultdict(float)
    for e in state.influence_edges:
        if e.kind in ("supports", "builds_on", "adopts", "redirects_topic"):
            outgoing_weight[e.source_speaker_id] += e.weight
        elif e.kind == "challenges":
            outgoing_weight[e.source_speaker_id] += e.weight * 0.45

    raw_scores: dict[str, float] = {}
    for s in state.speakers:
        score = (
            s.ideas_adopted * 24.0
            + s.built_upon_count * 12.0
            + s.support_received * 7.5
            + s.ideas_proposed * 5.0
            + s.topic_shifts_led * 9.0
            + outgoing_weight[s.id] * 4.5
            + min(s.turn_count, 10) * 1.5
        )
        raw_scores[s.id] = score

    max_score = max(raw_scores.values()) if raw_scores else 1.0
    if max_score <= 0:
        max_score = 1.0

    for s in state.speakers:
        s.influence_score = round((raw_scores[s.id] / max_score) * 100.0, 1)

    ranked = sorted(state.speakers, key=lambda x: (-x.influence_score, -x.ideas_adopted, x.first_seq or 999))
    for idx, s in enumerate(ranked, start=1):
        s.influence_rank = idx

    total_words = sum(s.word_count for s in state.speakers) or 1
    total_duration = round(sum(s.speaking_seconds for s in state.speakers), 1) or 1.0

    speaking_vs_influence = [
        {
            "speakerId": s.id,
            "name": s.name.split()[0],
            "fullName": s.name,
            "color": s.color,
            "speakingShare": round((s.speaking_seconds / total_duration) * 100.0, 1),
            "wordShare": round((s.word_count / total_words) * 100.0, 1),
            "influenceScore": s.influence_score,
            "turns": s.turn_count,
            "ideasProposed": s.ideas_proposed,
            "ideasAdopted": s.ideas_adopted,
            "supportReceived": s.support_received,
            "builtUpon": s.built_upon_count,
            "topicShifts": s.topic_shifts_led,
        }
        for s in sorted(state.speakers, key=lambda x: -x.influence_score)
    ]

    # Topic participation matrix
    topic_participation: list[dict] = []
    for t in state.topics:
        row: dict = {"topic": t.label, "topicId": t.id, "color": t.color, "turns": t.turn_count}
        counts = Counter(u.speaker_id for u in state.utterances if u.topic_id == t.id)
        for s in state.speakers:
            row[s.name.split()[0]] = counts.get(s.id, 0)
        topic_participation.append(row)

    # Topic transitions
    topic_transitions: list[dict] = []
    for i in range(1, len(state.topics)):
        prev_t = state.topics[i - 1]
        cur_t = state.topics[i]
        driver = spk_map.get(cur_t.initiated_by_speaker_id)
        topic_transitions.append(
            {
                "from": prev_t.label,
                "to": cur_t.label,
                "fromColor": prev_t.color,
                "toColor": cur_t.color,
                "bySpeakerId": cur_t.initiated_by_speaker_id,
                "bySpeakerName": driver.name if driver else "Unknown",
                "bySpeakerColor": driver.color if driver else "#64748B",
                "seq": cur_t.start_seq,
                "timestamp": cur_t.start_timestamp_s,
            }
        )

    # Conflict pairs
    pair_counts: Counter[tuple[str, str]] = Counter()
    for c in state.conflicts:
        a, b = sorted((c.speaker_a_id, c.speaker_b_id))
        pair_counts[(a, b)] += 1
    conflict_pairs = [
        {
            "speakerA": spk_map[a].name.split()[0] if a in spk_map else a,
            "speakerB": spk_map[b].name.split()[0] if b in spk_map else b,
            "colorA": spk_map[a].color if a in spk_map else "#64748B",
            "colorB": spk_map[b].color if b in spk_map else "#64748B",
            "count": count,
        }
        for (a, b), count in pair_counts.most_common()
    ]

    # Headline winners & insights
    top_inf = ranked[0] if ranked else None
    idea_champ = max(state.speakers, key=lambda s: (s.ideas_adopted, s.built_upon_count, s.ideas_proposed))
    topic_driver = max(state.speakers, key=lambda s: (s.topic_shifts_led, s.turn_count))
    most_talk = max(state.speakers, key=lambda s: s.speaking_seconds)

    insights: list[InsightHighlight] = []
    if top_inf:
        insights.append(
            InsightHighlight(
                kind="top_influencer",
                title=f"{top_inf.name} influenced the meeting most",
                detail=f"{top_inf.ideas_adopted} idea(s) adopted, built upon {top_inf.built_upon_count}x, supported {top_inf.support_received}x.",
                speaker_id=top_inf.id,
                metric=f"{top_inf.influence_score:.0f}/100",
            )
        )
    # Find quiet influencer: high influence relative to speaking share
    quiet_candidates = [
        (s.influence_score / max(1.0, (s.speaking_seconds / total_duration) * 100.0), s)
        for s in state.speakers
        if s.influence_score >= 45 and (s.speaking_seconds / total_duration) * 100.0 < 14.0
    ]
    if quiet_candidates:
        ratio, q = max(quiet_candidates, key=lambda x: x[0])
        share = round((q.speaking_seconds / total_duration) * 100.0, 1)
        insights.append(
            InsightHighlight(
                kind="quiet_influencer",
                title=f"{q.name} is a high-impact quiet voice",
                detail=f"Spoke only {share}% of the meeting yet achieved an influence score of {q.influence_score:.0f}/100.",
                speaker_id=q.id,
                metric=f"{share}% talk → {q.influence_score:.0f} inf",
            )
        )
    if idea_champ.ideas_adopted > 0:
        insights.append(
            InsightHighlight(
                kind="idea_champion",
                title=f"{idea_champ.name}'s ideas worked out best",
                detail=f"{idea_champ.ideas_adopted} of {idea_champ.ideas_proposed} proposed idea(s) reached adopted or compromise status.",
                speaker_id=idea_champ.id,
                metric=f"{idea_champ.ideas_adopted} adopted",
            )
        )
    if topic_driver.topic_shifts_led > 0:
        insights.append(
            InsightHighlight(
                kind="topic_driver",
                title=f"{topic_driver.name} steered topic transitions",
                detail=f"Led {topic_driver.topic_shifts_led} major topic shift(s) across {len(state.topics)} agenda segments.",
                speaker_id=topic_driver.id,
                metric=f"{topic_driver.topic_shifts_led} shifts",
            )
        )
    if conflict_pairs:
        cp = conflict_pairs[0]
        insights.append(
            InsightHighlight(
                kind="conflict_hotspot",
                title=f"Primary friction: {cp['speakerA']} vs {cp['speakerB']}",
                detail=f"{cp['count']} direct disagreement(s) recorded between them across meeting topics.",
                metric=f"{cp['count']} clashes",
            )
        )

    # Data-driven short meeting summary
    topic_arc = [t.label for t in state.topics]
    key_decisions = [
        f"{i.title} ({spk_map[i.originator_id].name.split()[0] if i.originator_id in spk_map else i.originator_id})"
        for i in state.ideas
        if i.status in ("adopted", "compromise")
    ][:6]
    open_issues = [
        f"{c.title}: {c.summary[:100]}"
        for c in state.conflicts
        if c.status == "open"
    ][:5]

    action_cues = (
        "i'll ", "i will ", "we'll ", "we will ", "will send", "will ship",
        "will share", "will prepare", "will follow up", "will set up", "will update",
        "action item", "take care of", "by friday", "by monday", "tomorrow",
    )
    action_items: list[str] = []
    for u in state.utterances:
        tl_u = u.text.lower()
        if any(cue in tl_u for cue in action_cues):
            who = spk_map[u.speaker_id].name.split()[0] if u.speaker_id in spk_map else u.speaker_id
            snippet = u.text.strip()
            if len(snippet) > 120:
                snippet = snippet[:117] + "…"
            item = f"{who}: {snippet}"
            if item not in action_items:
                action_items.append(item)
    action_items = action_items[:6]

    top_inf_summary = ""
    if top_inf:
        share = round((top_inf.speaking_seconds / total_duration) * 100.0, 1)
        top_inf_summary = (
            f"{top_inf.name} ({top_inf.role}) led with {top_inf.influence_score:.0f}/100 influence "
            f"({top_inf.ideas_adopted} adopted idea(s), built upon {top_inf.built_upon_count}x, "
            f"{share}% of speaking time)."
        )

    total_mins = round(sum(s.speaking_seconds for s in state.speakers) / 60.0, 1)
    arc_text = " → ".join(topic_arc[:6]) if topic_arc else "General discussion"
    short_summary = (
        f"{len(state.speakers)} participants spoke across {len(state.utterances)} turns "
        f"(~{total_mins} min), moving through {len(state.topics)} topic(s): {arc_text}. "
        f"The group surfaced {len(state.ideas)} idea(s) "
        f"({sum(1 for i in state.ideas if i.status in ('adopted', 'compromise'))} adopted/compromised) "
        f"and {len(state.conflicts)} conflict(s) "
        f"({sum(1 for c in state.conflicts if c.status == 'open')} open). "
        + (f"Most influential voice: {top_inf.name} ({top_inf.influence_score:.0f}/100)." if top_inf else "")
    ).strip()

    # Smart descriptive title derived from top topics or dominant keywords
    generic_labels = {"opening & goals", "general discussion"}
    meaningful_topics = [t.label for t in state.topics if t.label.lower() not in generic_labels]
    if meaningful_topics:
        top_names = meaningful_topics[:2]
        suggested_title = " & ".join(top_names) + " Discussion"
    else:
        all_kws = Counter()
        for u in state.utterances:
            for kw in extract_keywords(u.text):
                if len(kw) >= 4:
                    all_kws[kw] += 1
        top_words = [w.title() for w, _ in all_kws.most_common(3)]
        suggested_title = (" ".join(top_words) + " Meeting") if top_words else "Team Discussion"

    # Synthesize clear conclusion from outcomes, open conflicts & top influencer
    if key_decisions and top_inf:
        conclusion = (
            f"The meeting converged on {len(key_decisions)} key decision(s), led most strongly by "
            f"{top_inf.name} ({top_inf.influence_score:.0f}/100 influence). "
            + (
                f"{len(open_issues)} open conflict(s) still require follow-up before final sign-off."
                if open_issues
                else "All raised disagreements reached resolution or compromise."
            )
        )
    elif state.utterances:
        conclusion = (
            f"Discussion spanned {len(state.topics)} topic(s) across {len(state.speakers)} speaker(s). "
            + (f"{top_inf.name} had the strongest influence ({top_inf.influence_score:.0f}/100). " if top_inf else "")
            + (f"{len(open_issues)} open conflict(s) remain unresolved." if open_issues else "No major unresolved conflicts detected.")
        )
    else:
        conclusion = "Record or upload audio to generate a meeting conclusion."

    # Explicit speaker-to-speaker relationship statements
    speaker_relations: list[str] = []
    for e in sorted(state.influence_edges, key=lambda x: -x.weight)[:10]:
        src = spk_map.get(e.source_speaker_id)
        dst = spk_map.get(e.target_speaker_id)
        if not src or not dst:
            continue
        verb_map = {
            "adopts": "adopted idea of",
            "builds_on": "built on idea of",
            "supports": "supported point from",
            "challenges": "challenged",
            "redirects_topic": "shifted topic after",
        }
        # Edge direction: source influenced target (except challenges where source challenged target)
        if e.kind == "challenges":
            speaker_relations.append(
                f"{src.name} challenged {dst.name} ({e.label}, Turn #{', #'.join(map(str, e.evidence_seqs[:2]))})"
            )
        else:
            speaker_relations.append(
                f"{src.name} influenced {dst.name} — {e.label} (Turn #{', #'.join(map(str, e.evidence_seqs[:2]))})"
            )

    # Exact quote references tied to key ideas, conflicts & topic shifts
    references: list[dict] = []
    utt_map = {u.id: u for u in state.utterances}
    for idea in state.ideas[:6]:
        spk = spk_map.get(idea.originator_id)
        references.append({
            "kind": "idea",
            "seq": idea.first_seq,
            "speaker": spk.name if spk else idea.originator_id,
            "color": spk.color if spk else "#e7bd64",
            "label": f"Idea ({idea.status})",
            "quote": idea.summary[:160],
        })
    for c in state.conflicts[:4]:
        u_ref = utt_map.get(c.utterance_b_id)
        spk = spk_map.get(c.speaker_b_id)
        references.append({
            "kind": "conflict",
            "seq": c.seq,
            "speaker": spk.name if spk else c.speaker_b_id,
            "color": spk.color if spk else "#F43F5E",
            "label": f"Conflict ({c.status})",
            "quote": (u_ref.text if u_ref else c.summary)[:160],
        })
    references.sort(key=lambda r: r["seq"])

    summary_report = MeetingSummaryReport(
        short_summary=short_summary,
        suggested_title=suggested_title,
        conclusion=conclusion,
        speaker_relations=speaker_relations,
        references=references,
        key_decisions=key_decisions,
        open_issues=open_issues,
        action_items=action_items,
        topic_arc=topic_arc,
        top_influencer_summary=top_inf_summary,
    )

    state.analytics = MeetingAnalytics(
        most_influential_speaker_id=top_inf.id if top_inf else None,
        idea_champion_speaker_id=idea_champ.id if idea_champ.ideas_adopted > 0 else (top_inf.id if top_inf else None),
        topic_driver_speaker_id=topic_driver.id if topic_driver.topic_shifts_led > 0 else None,
        most_talkative_speaker_id=most_talk.id if most_talk else None,
        total_speakers=len(state.speakers),
        total_turns=len(state.utterances),
        total_words=sum(s.word_count for s in state.speakers),
        total_duration_s=round(sum(s.speaking_seconds for s in state.speakers), 1),
        total_ideas=len(state.ideas),
        adopted_ideas=sum(1 for i in state.ideas if i.status in ("adopted", "compromise")),
        open_conflicts=sum(1 for c in state.conflicts if c.status == "open"),
        resolved_conflicts=sum(1 for c in state.conflicts if c.status in ("resolved", "compromise")),
        topic_shifts=max(0, len(state.topics) - 1),
        speaking_vs_influence=speaking_vs_influence,
        topic_participation=topic_participation,
        topic_transitions=topic_transitions,
        conflict_pairs=conflict_pairs,
        insights=insights,
        summary=summary_report,
    )
    return state.analytics
