from __future__ import annotations

import email
import imaplib
import os
from datetime import datetime, timezone
from email.header import decode_header
from typing import Any, Dict, List, Literal, Optional, Tuple

import httpx
from dotenv import load_dotenv
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from .dependencies import get_current_user

load_dotenv()

router = APIRouter(prefix="/api/email", tags=["email"])


AttachmentBucket = Literal["cad", "boq", "compliance", "other"]
ProviderName = Literal["auto", "mock", "graph", "imap"]


class SyncRequest(BaseModel):
    provider: ProviderName = "auto"
    limit: int = Field(default=5, ge=1, le=25)
    mailbox: Optional[str] = None


class EmailAttachment(BaseModel):
    filename: str
    extension: str
    bucket: AttachmentBucket
    destination: str
    size_label: str


class ComplianceItem(BaseModel):
    requirement: str
    status: Literal["Compliant", "Review", "Missing"]
    confidence: int = Field(ge=0, le=100)


class ParsedRequest(BaseModel):
    id: str
    subject: str
    sender: str
    received_at: str
    relative_time: str
    priority: Literal["normal", "high", "urgent"]
    request_type: str
    source_provider: Literal["mock", "graph", "imap"]
    project_name: str
    client_name: str
    scope_summary: str
    missing_items: List[str]
    suggested_team: str
    confidence_score: int = Field(ge=0, le=100)
    attachments: List[EmailAttachment]
    compliance_matrix: List[ComplianceItem]


class ProviderStatus(BaseModel):
    name: Literal["mock", "graph", "imap"]
    configured: bool
    available: bool
    reason: Optional[str] = None


class SyncResponse(BaseModel):
    provider: Literal["mock", "graph", "imap"]
    fallback_used: bool
    synced_at: str
    requests: List[ParsedRequest]
    provider_status: List[ProviderStatus]


EXTENSION_RULES: Dict[str, Tuple[AttachmentBucket, str]] = {
    ".dwg": ("cad", "Design Team"),
    ".dxf": ("cad", "Design Team"),
    ".rvt": ("cad", "Design Team"),
    ".xlsx": ("boq", "Cost Control Team"),
    ".xls": ("boq", "Cost Control Team"),
    ".csv": ("boq", "Cost Control Team"),
    ".pdf": ("compliance", "Technical Office"),
    ".docx": ("compliance", "Technical Office"),
    ".doc": ("compliance", "Technical Office"),
}


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _relative_time(dt: datetime) -> str:
    delta = datetime.now(timezone.utc) - dt
    seconds = int(delta.total_seconds())
    if seconds < 60:
        return "Just now"
    minutes = seconds // 60
    if minutes < 60:
        return f"{minutes} min{'s' if minutes != 1 else ''} ago"
    hours = minutes // 60
    if hours < 24:
        return f"{hours} hour{'s' if hours != 1 else ''} ago"
    days = hours // 24
    return f"{days} day{'s' if days != 1 else ''} ago"


def _decode_mime_value(value: Optional[str]) -> str:
    if not value:
        return ""
    parts = decode_header(value)
    decoded: List[str] = []
    for part, encoding in parts:
        if isinstance(part, bytes):
            decoded.append(part.decode(encoding or "utf-8", errors="ignore"))
        else:
            decoded.append(part)
    return "".join(decoded)


def _classify_attachment(filename: str, size_bytes: Optional[int] = None) -> EmailAttachment:
    _, extension = os.path.splitext(filename.lower())
    bucket, destination = EXTENSION_RULES.get(extension, ("other", "Operations Queue"))
    size_label = "Unknown size"
    if size_bytes is not None:
        if size_bytes < 1024:
            size_label = f"{size_bytes} B"
        elif size_bytes < 1024 * 1024:
            size_label = f"{round(size_bytes / 1024)} KB"
        else:
            size_label = f"{round(size_bytes / (1024 * 1024), 1)} MB"
    return EmailAttachment(
        filename=filename,
        extension=extension or "n/a",
        bucket=bucket,
        destination=destination,
        size_label=size_label,
    )


def _extract_text_preview(message: Any) -> str:
    if not message:
        return ""

    if isinstance(message, str):
        return message.strip()

    if not message.is_multipart():
        payload = message.get_payload(decode=True) or b""
        charset = message.get_content_charset() or "utf-8"
        return payload.decode(charset, errors="ignore").strip()

    for part in message.walk():
        content_type = part.get_content_type()
        disposition = str(part.get("Content-Disposition", ""))
        if content_type == "text/plain" and "attachment" not in disposition.lower():
            payload = part.get_payload(decode=True) or b""
            charset = part.get_content_charset() or "utf-8"
            return payload.decode(charset, errors="ignore").strip()

    return ""


def _infer_priority(subject: str, body: str) -> Literal["normal", "high", "urgent"]:
    haystack = f"{subject} {body}".lower()
    if "urgent" in haystack or "asap" in haystack:
        return "urgent"
    if "deadline" in haystack or "today" in haystack or "priority" in haystack:
        return "high"
    return "normal"


def _infer_request_type(subject: str, body: str) -> str:
    haystack = f"{subject} {body}".lower()
    if "fire alarm" in haystack:
        return "Fire Alarm"
    if "hvac" in haystack:
        return "HVAC"
    if "cctv" in haystack:
        return "Security / CCTV"
    if "boq" in haystack:
        return "BOQ Review"
    return "Technical Study"


def _infer_project_name(subject: str) -> str:
    clean = subject.replace("URGENT:", "").replace("Re:", "").replace("FW:", "").strip()
    return clean or "Untitled Project"


def _infer_client_name(sender: str) -> str:
    domain = sender.split("@")[-1] if "@" in sender else sender
    company = domain.split(".")[0].replace("-", " ").replace("_", " ")
    return company.title() or "Unknown Client"


def _build_compliance_matrix(attachments: List[EmailAttachment], request_type: str) -> List[ComplianceItem]:
    has_specs = any(item.bucket == "compliance" for item in attachments)
    has_boq = any(item.bucket == "boq" for item in attachments)
    has_cad = any(item.bucket == "cad" for item in attachments)

    base = [
        ComplianceItem(
            requirement="Technical specifications attached",
            status="Compliant" if has_specs else "Missing",
            confidence=97 if has_specs else 42,
        ),
        ComplianceItem(
            requirement="Commercial BOQ available",
            status="Compliant" if has_boq else "Review",
            confidence=95 if has_boq else 61,
        ),
        ComplianceItem(
            requirement=f"{request_type} design references present",
            status="Compliant" if has_cad else "Review",
            confidence=93 if has_cad else 58,
        ),
    ]
    return base


def _parse_request(
    *,
    source_provider: Literal["mock", "graph", "imap"],
    request_id: str,
    subject: str,
    sender: str,
    received_at: datetime,
    body_preview: str,
    attachments: List[EmailAttachment],
) -> ParsedRequest:
    request_type = _infer_request_type(subject, body_preview)
    compliance_matrix = _build_compliance_matrix(attachments, request_type)
    missing_items = [
        item.requirement
        for item in compliance_matrix
        if item.status != "Compliant"
    ]
    confidence_score = max(65, min(99, 100 - len(missing_items) * 12 + len(attachments) * 4))

    return ParsedRequest(
        id=request_id,
        subject=subject,
        sender=sender,
        received_at=received_at.isoformat(),
        relative_time=_relative_time(received_at),
        priority=_infer_priority(subject, body_preview),
        request_type=request_type,
        source_provider=source_provider,
        project_name=_infer_project_name(subject),
        client_name=_infer_client_name(sender),
        scope_summary=(body_preview[:220] + "...") if len(body_preview) > 220 else body_preview,
        missing_items=missing_items,
        suggested_team="Low Current Engineering" if request_type == "Fire Alarm" else "Technical Office",
        confidence_score=confidence_score,
        attachments=attachments,
        compliance_matrix=compliance_matrix,
    )


def _mock_requests(limit: int) -> List[ParsedRequest]:
    seed = [
        {
            "id": "mock-1",
            "subject": "URGENT: RFP for Data Center Fire Alarm System",
            "sender": "john.smith@datacentersolutions.com",
            "received_at": datetime.now(timezone.utc),
            "body": (
                "Please review the attached specification and BOQ for the new data center fire alarm "
                "system. Proposal submission is required within 48 hours."
            ),
            "attachments": [
                _classify_attachment("BOQ_Main_DC.xlsx", 421_440),
                _classify_attachment("Specs_Section_28.pdf", 1_245_320),
                _classify_attachment("Level_03_Fire_Alarm.dwg", 2_902_000),
            ],
        },
        {
            "id": "mock-2",
            "subject": "Technical Study - HVAC Expansion Phase 2",
            "sender": "sarah.jones@primecontractor.co",
            "received_at": datetime.now(timezone.utc),
            "body": (
                "Sharing HVAC expansion requirements for phase 2. Kindly confirm compliance points and "
                "highlight any missing commercial schedules."
            ),
            "attachments": [
                _classify_attachment("HVAC_DesignBrief.pdf", 860_000),
                _classify_attachment("Phase2_Drawings.dxf", 3_500_000),
            ],
        },
        {
            "id": "mock-3",
            "subject": "Revised BOQ - Terminal 3 Infrastructure",
            "sender": "procurement@airportauthority.gov",
            "received_at": datetime.now(timezone.utc),
            "body": (
                "Please validate the revised infrastructure BOQ and return comments for procurement "
                "alignment before final submission."
            ),
            "attachments": [
                _classify_attachment("Terminal3_RevB.xlsx", 310_000),
                _classify_attachment("Terminal3_Specs.pdf", 1_100_000),
            ],
        },
    ]
    return [
        _parse_request(
            source_provider="mock",
            request_id=item["id"],
            subject=item["subject"],
            sender=item["sender"],
            received_at=item["received_at"],
            body_preview=item["body"],
            attachments=item["attachments"],
        )
        for item in seed[:limit]
    ]


def _graph_config(mailbox_override: Optional[str] = None) -> Dict[str, Optional[str]]:
    return {
        "tenant_id": os.getenv("MS_GRAPH_TENANT_ID"),
        "client_id": os.getenv("MS_GRAPH_CLIENT_ID"),
        "client_secret": os.getenv("MS_GRAPH_CLIENT_SECRET"),
        "mailbox": mailbox_override or os.getenv("MS_GRAPH_MAILBOX"),
    }


def _imap_config(mailbox_override: Optional[str] = None) -> Dict[str, Optional[str]]:
    return {
        "host": os.getenv("IMAP_HOST"),
        "port": os.getenv("IMAP_PORT", "993"),
        "username": mailbox_override or os.getenv("IMAP_USERNAME"),
        "password": os.getenv("IMAP_PASSWORD"),
        "mailbox": os.getenv("IMAP_MAILBOX", "INBOX"),
    }


def _provider_status(mailbox_override: Optional[str] = None) -> List[ProviderStatus]:
    graph = _graph_config(mailbox_override)
    imap = _imap_config(mailbox_override)

    graph_configured = all(graph.values())
    imap_configured = all([imap["host"], imap["port"], imap["username"], imap["password"], imap["mailbox"]])

    return [
        ProviderStatus(name="mock", configured=True, available=True),
        ProviderStatus(
            name="graph",
            configured=graph_configured,
            available=graph_configured,
            reason=None if graph_configured else "Missing Microsoft Graph environment variables",
        ),
        ProviderStatus(
            name="imap",
            configured=imap_configured,
            available=imap_configured,
            reason=None if imap_configured else "Missing IMAP environment variables",
        ),
    ]


async def _graph_access_token(config: Dict[str, Optional[str]]) -> str:
    token_url = f"https://login.microsoftonline.com/{config['tenant_id']}/oauth2/v2.0/token"
    payload = {
        "client_id": config["client_id"],
        "client_secret": config["client_secret"],
        "scope": "https://graph.microsoft.com/.default",
        "grant_type": "client_credentials",
    }
    async with httpx.AsyncClient(timeout=20.0) as client:
        response = await client.post(token_url, data=payload)
        response.raise_for_status()
        token_data = response.json()
    return token_data["access_token"]


async def _sync_graph(limit: int, mailbox_override: Optional[str]) -> List[ParsedRequest]:
    config = _graph_config(mailbox_override)
    if not all(config.values()):
        raise ValueError("Microsoft Graph is not configured")

    token = await _graph_access_token(config)
    headers = {"Authorization": f"Bearer {token}"}
    messages_url = (
        f"https://graph.microsoft.com/v1.0/users/{config['mailbox']}/mailFolders/inbox/messages"
        f"?$top={limit}&$orderby=receivedDateTime desc"
        f"&$select=id,subject,from,receivedDateTime,bodyPreview"
    )

    async with httpx.AsyncClient(timeout=30.0) as client:
        messages_response = await client.get(messages_url, headers=headers)
        messages_response.raise_for_status()
        messages = messages_response.json().get("value", [])

        parsed: List[ParsedRequest] = []
        for item in messages:
            attachments_url = f"https://graph.microsoft.com/v1.0/users/{config['mailbox']}/messages/{item['id']}/attachments"
            attachments_response = await client.get(
                attachments_url,
                headers=headers,
                params={"$select": "name,size"},
            )
            attachments_response.raise_for_status()
            attachment_rows = attachments_response.json().get("value", [])
            attachments = [
                _classify_attachment(
                    attachment.get("name", "attachment.bin"),
                    attachment.get("size"),
                )
                for attachment in attachment_rows
                if attachment.get("name")
            ]

            parsed.append(
                _parse_request(
                    source_provider="graph",
                    request_id=item["id"],
                    subject=item.get("subject") or "Untitled message",
                    sender=((item.get("from") or {}).get("emailAddress") or {}).get("address", "unknown@graph.local"),
                    received_at=datetime.fromisoformat(
                        item["receivedDateTime"].replace("Z", "+00:00")
                    ),
                    body_preview=item.get("bodyPreview", ""),
                    attachments=attachments,
                )
            )
    return parsed


async def _sync_imap(limit: int, mailbox_override: Optional[str]) -> List[ParsedRequest]:
    config = _imap_config(mailbox_override)
    if not all([config["host"], config["port"], config["username"], config["password"], config["mailbox"]]):
        raise ValueError("IMAP is not configured")

    mail = imaplib.IMAP4_SSL(config["host"], int(config["port"]))
    mail.login(config["username"], config["password"])
    mail.select(config["mailbox"])
    status, data = mail.search(None, "ALL")
    if status != "OK":
        mail.logout()
        raise ValueError("Unable to query IMAP mailbox")

    message_ids = data[0].split()[-limit:]
    message_ids.reverse()
    parsed_requests: List[ParsedRequest] = []

    for message_id in message_ids:
        fetch_status, payload = mail.fetch(message_id, "(RFC822)")
        if fetch_status != "OK" or not payload or not payload[0]:
            continue

        raw_email = payload[0][1]
        message = email.message_from_bytes(raw_email)
        subject = _decode_mime_value(message.get("Subject")) or "Untitled message"
        sender = _decode_mime_value(message.get("From")) or "unknown@imap.local"
        date_header = message.get("Date")
        parsed_date = email.utils.parsedate_to_datetime(date_header) if date_header else datetime.now(timezone.utc)
        if parsed_date.tzinfo is None:
            parsed_date = parsed_date.replace(tzinfo=timezone.utc)

        attachments: List[EmailAttachment] = []
        for part in message.walk():
            filename = part.get_filename()
            if not filename:
                continue
            decoded_filename = _decode_mime_value(filename)
            size = len(part.get_payload(decode=True) or b"")
            attachments.append(_classify_attachment(decoded_filename, size))

        parsed_requests.append(
            _parse_request(
                source_provider="imap",
                request_id=message_id.decode(),
                subject=subject,
                sender=sender,
                received_at=parsed_date.astimezone(timezone.utc),
                body_preview=_extract_text_preview(message),
                attachments=attachments,
            )
        )

    mail.close()
    mail.logout()
    return parsed_requests


async def _resolve_requests(provider: ProviderName, limit: int, mailbox: Optional[str]) -> Tuple[str, bool, List[ParsedRequest]]:
    if provider == "mock":
        return "mock", False, _mock_requests(limit)

    if provider in {"graph", "auto"}:
        try:
            requests = await _sync_graph(limit, mailbox)
            return "graph", provider == "auto", requests
        except Exception:
            if provider == "graph":
                raise

    if provider in {"imap", "auto"}:
        try:
            requests = await _sync_imap(limit, mailbox)
            return "imap", provider == "auto", requests
        except Exception:
            if provider == "imap":
                raise

    return "mock", True, _mock_requests(limit)


@router.get("/providers", response_model=List[ProviderStatus])
async def get_email_provider_status(current_user: dict = Depends(get_current_user)):
    return _provider_status()


@router.post("/sync", response_model=SyncResponse)
async def sync_inbound_requests(
    payload: SyncRequest,
    current_user: dict = Depends(get_current_user),
):
    try:
        provider, fallback_used, requests = await _resolve_requests(
            payload.provider,
            payload.limit,
            payload.mailbox,
        )
        return SyncResponse(
            provider=provider,  # type: ignore[arg-type]
            fallback_used=fallback_used,
            synced_at=_utc_now_iso(),
            requests=requests,
            provider_status=_provider_status(payload.mailbox),
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Email sync failed: {exc}") from exc
