from __future__ import annotations

import asyncio
import json
import re
from datetime import datetime, timezone
from pathlib import Path
from uuid import uuid4

from fastapi import HTTPException, UploadFile
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.models import TutorAttachment, TutorMessage, TutorSession
from app.models.tutor import DEFAULT_SESSION_TITLE
from app.prompts.tutor_prompt import (
    build_explain_request, build_explain_system_prompt, build_tutor_system_prompt,
)
from app.repositories import fsrs_repo, tutor_repo
from app.schemas.tutor import (
    TutorAttachmentOut, TutorExplainIn, TutorMessageOut, TutorSendMessageIn, TutorSendMessageOut,
    TutorSessionCreateIn, TutorSessionDetailOut, TutorSessionListOut, TutorSessionOut,
    TutorSessionPatchIn, TutorSessionSummaryOut,
)
from app.services.ai_router import AIRouterError
from app.services.tutor_analytics import compact_stats_context, get_analytics
from app.services.tutor_llm import (
    fit_history, generate_tutor_explanation, generate_tutor_reply, history_entries,
    llm_http_error, parse_llm_reminder,
)

MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024
TEXT_EXTENSIONS = {".txt", ".md", ".csv", ".json", ".py", ".js", ".ts", ".html", ".css"}
_ATTACHMENT_KEYS = ("id", "filename", "kind", "mime", "url")


def _utc(value: datetime) -> datetime:
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value.astimezone(timezone.utc)


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _attachment_out(row: TutorAttachment) -> TutorAttachmentOut:
    return TutorAttachmentOut(id=row.id, filename=row.filename, kind=row.kind, mime=row.mime, url=row.url)


def _attachments_from_json(raw: str | None) -> list[TutorAttachmentOut]:
    try:
        items = json.loads(raw or "[]")
    except (TypeError, ValueError):
        return []
    if not isinstance(items, list):
        return []
    result: list[TutorAttachmentOut] = []
    for item in items:
        if isinstance(item, dict):
            try:
                result.append(
                    TutorAttachmentOut(**{key: item.get(key) for key in _ATTACHMENT_KEYS})
                )
            except ValueError:
                continue
    return result


def _message_out(row: TutorMessage) -> TutorMessageOut:
    return TutorMessageOut(
        id=row.id, role=row.role, content=row.content, explanation=row.explanation,
        attachments=_attachments_from_json(row.attachments_json), active_ms=row.active_ms,
        created_at=_utc(row.created_at),
    )


def _session_out(row: TutorSession, message_count: int) -> TutorSessionOut:
    return TutorSessionOut(id=row.id, title=row.title, created_at=_utc(row.created_at),
                           updated_at=_utc(row.updated_at), message_count=message_count)


def _preview(text: str | None) -> str:
    compact = " ".join((text or "").split())
    return compact if len(compact) <= 160 else compact[:159].rstrip() + "…"


def _make_title(text: str) -> str | None:
    compact = " ".join(text.split())
    if not compact:
        return None
    return compact if len(compact) <= 60 else compact[:59].rstrip() + "…"


def _clean_filename(name: str | None) -> str:
    base = (name or "").replace("\\", "/").split("/")[-1]
    base = "".join(ch for ch in base if ch.isprintable() and ch not in '<>:"|?*').strip()
    return base or "file"


def _safe_extension(name: str) -> str:
    suffix = Path(name).suffix.lower()
    return suffix if re.fullmatch(r"\.[a-z0-9]{1,10}", suffix) else ""


def _text_excerpt(data: bytes, mime: str, extension: str) -> str | None:
    if mime != "text/plain" and extension not in TEXT_EXTENSIONS:
        return None
    text = data.decode("utf-8-sig", errors="replace")[:4000]
    return text or None


async def list_sessions(db: AsyncSession, user_id: int = 1) -> TutorSessionListOut:
    rows = await tutor_repo.list_sessions(db, user_id)
    return TutorSessionListOut(sessions=[
        TutorSessionSummaryOut(
            id=row.id, title=row.title, preview=_preview(preview),
            updated_at=_utc(row.updated_at), message_count=count,
        )
        for row, count, preview in rows
    ])


async def create_session(
    db: AsyncSession, payload: TutorSessionCreateIn, user_id: int = 1
) -> TutorSessionOut:
    await fsrs_repo.get_user_or_default(db, user_id)
    title = (payload.title or "").strip() or DEFAULT_SESSION_TITLE
    row = await tutor_repo.create_session(db, user_id, title)
    await db.commit()
    return _session_out(row, 0)


async def get_session_detail(
    db: AsyncSession, session_id: int, user_id: int = 1
) -> TutorSessionDetailOut:
    row = await tutor_repo.get_session(db, user_id, session_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Chat session not found")
    messages = await tutor_repo.list_messages(db, user_id, session_id)
    return TutorSessionDetailOut(
        session=_session_out(row, len(messages)),
        messages=[_message_out(message) for message in messages],
    )


async def rename_session(
    db: AsyncSession, session_id: int, payload: TutorSessionPatchIn, user_id: int = 1
) -> TutorSessionOut:
    row = await tutor_repo.get_session(db, user_id, session_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Chat session not found")
    row.title = payload.title.strip()
    row.updated_at = _now()
    count = await tutor_repo.count_messages(db, session_id, user_id)
    await db.commit()
    return _session_out(row, count)


async def delete_session(db: AsyncSession, session_id: int, user_id: int = 1) -> dict[str, bool]:
    row = await tutor_repo.get_session(db, user_id, session_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Chat session not found")
    await db.delete(row)
    await db.commit()
    return {"ok": True}


async def upload_attachment(
    db: AsyncSession, file: UploadFile, user_id: int = 1
) -> TutorAttachmentOut:
    raw_name = _clean_filename(file.filename)
    extension = _safe_extension(raw_name)
    filename = raw_name[:255]
    mime = (file.content_type or "application/octet-stream").split(";")[0].strip().lower()
    mime = mime[:128] or "application/octet-stream"
    data = await file.read(MAX_ATTACHMENT_BYTES + 1)
    if not data:
        raise HTTPException(status_code=400, detail="Файл пустой")
    if len(data) > MAX_ATTACHMENT_BYTES:
        raise HTTPException(status_code=400, detail="Файл слишком большой: максимум 10 МБ")
    await fsrs_repo.get_user_or_default(db, user_id)
    kind = "image" if mime.startswith("image/") else "file"
    excerpt = _text_excerpt(data, mime, extension) if kind == "file" else None
    stored_name = f"{uuid4().hex}{extension}"
    target = Path(settings.media_dir) / "tutor"
    try:
        await asyncio.to_thread(target.mkdir, parents=True, exist_ok=True)
        await asyncio.to_thread((target / stored_name).write_bytes, data)
    except OSError as exc:
        raise HTTPException(status_code=500, detail="Не удалось сохранить файл") from exc
    row = await tutor_repo.create_attachment(
        db, user_id=user_id, filename=filename, kind=kind, mime=mime, size_bytes=len(data),
        url=f"/media/tutor/{stored_name}", text_excerpt=excerpt,
    )
    await db.commit()
    return _attachment_out(row)


async def send_message(
    db: AsyncSession, session_id: int, payload: TutorSendMessageIn, user_id: int = 1
) -> TutorSendMessageOut:
    text = payload.text.strip()
    attachment_ids = list(dict.fromkeys(payload.attachment_ids))
    if not text and not attachment_ids:
        raise HTTPException(status_code=400, detail="Добавь текст или вложение")
    session = await tutor_repo.get_session(db, user_id, session_id)
    if session is None:
        raise HTTPException(status_code=404, detail="Chat session not found")
    user = await fsrs_repo.get_user_or_default(db, user_id)
    found = await tutor_repo.get_unbound_attachments(db, user_id, attachment_ids)
    by_id = {attachment.id: attachment for attachment in found}
    if len(by_id) != len(attachment_ids):
        raise HTTPException(status_code=400, detail="Вложение не найдено или уже прикреплено")
    attachments = [by_id[attachment_id] for attachment_id in attachment_ids]

    now = _now()
    user_message = await tutor_repo.create_message(
        db, session_id=session.id, user_id=user_id, role="user", content=text,
        created_at=now, active_ms=payload.active_ms,
    )
    if attachments:
        user_message.attachments_json = json.dumps(
            [_attachment_out(attachment).model_dump(mode="json") for attachment in attachments],
            ensure_ascii=False,
        )
        for attachment in attachments:
            attachment.message_id = user_message.id
    session.updated_at = now
    if session.title.strip() == "" or session.title == DEFAULT_SESSION_TITLE:
        auto_title = _make_title(text)
        if auto_title:
            session.title = auto_title
    await db.commit()

    analytics = await get_analytics(db, user_id, days=8)
    messages = await tutor_repo.list_messages(db, user_id, session.id)
    all_attachments = await tutor_repo.list_session_attachments(db, user_id, session.id)
    history = fit_history(history_entries(messages, all_attachments))
    system_prompt = build_tutor_system_prompt(
        user.cefr_level, compact_stats_context(analytics), role=payload.role, voice=payload.mode == "voice"
    )
    try:
        reply, meta = await generate_tutor_reply(system_prompt, history, **({"temperature": 0.85, "max_tokens": 170} if payload.mode == "voice" else {}))
    except AIRouterError as exc:
        raise llm_http_error(exc) from exc

    reply_at = _now()
    assistant_message = await tutor_repo.create_message(
        db, session_id=session.id, user_id=user_id, role="assistant", content=reply.reply,
        created_at=reply_at, tokens_in=getattr(meta, "input_tokens", 0),
        tokens_out=getattr(meta, "output_tokens", 0),
    )
    session.updated_at = reply_at
    reminder = parse_llm_reminder(reply)
    if reminder is not None:
        await tutor_repo.create_reminder(db, user_id, **reminder)
    await db.commit()
    return TutorSendMessageOut(
        user_message=_message_out(user_message),
        assistant_message=_message_out(assistant_message),
        assistant_mood=reply.mood, assistant_gesture=reply.gesture, assistant_anger=reply.anger, assistant_sfx=reply.sfx,
    )


async def explain_message(
    db: AsyncSession, message_id: int, payload: TutorExplainIn, user_id: int = 1
) -> TutorMessageOut:
    message = await tutor_repo.get_message(db, user_id, message_id)
    if message is None:
        raise HTTPException(status_code=404, detail="Message not found")
    if message.role != "assistant":
        raise HTTPException(status_code=400, detail="Объяснять можно только ответы учителя")
    focus = (payload.focus or "").strip()
    if payload.scope == "focus" and not focus:
        raise HTTPException(status_code=400, detail="Укажи focus для режима focus")
    if payload.scope == "full" and message.explanation:
        return _message_out(message)

    messages = await tutor_repo.list_messages(db, user_id, message.session_id)
    index = next((i for i, item in enumerate(messages) if item.id == message.id), None)
    if index is None:
        raise HTTPException(status_code=404, detail="Message not found")
    attachments = await tutor_repo.list_session_attachments(db, user_id, message.session_id)
    history = fit_history(history_entries(messages[: index + 1], attachments))
    user = await fsrs_repo.get_user_or_default(db, user_id)
    system_prompt = build_explain_system_prompt(user.cefr_level)
    history.append({
        "role": "user",
        "content": build_explain_request(payload.scope, focus if payload.scope == "focus" else None),
    })
    try:
        reply, _meta = await generate_tutor_explanation(system_prompt, history)
    except AIRouterError as exc:
        raise llm_http_error(exc) from exc

    if payload.scope == "full" or not message.explanation:
        message.explanation = reply.explanation
        await db.commit()
        return _message_out(message)
    # A focused follow-up must not replace a cached full explanation in the DB.
    return _message_out(message).model_copy(update={"explanation": reply.explanation})
