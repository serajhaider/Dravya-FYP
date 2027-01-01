from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.core.database import get_db, get_dofe_db
from app.core.security import get_current_user
from app.models.user import User
from app.schemas.all import AiConversationCreateRequest, AiMessageCreateRequest
from app.services.ai_conversation_service import AiConversationService
from app.services.dofe_open_lot_service import DofeOpenLotService

router = APIRouter(prefix="/ai", tags=["Ask Dravya AI"])


@router.get("/dofe-archive")
def search_expired_dofe_archive(
    lot_no: Optional[str] = None,
    country: Optional[str] = None,
    company: Optional[str] = None,
    skill: Optional[str] = None,
    currency: Optional[str] = None,
    agency: Optional[str] = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(12, ge=1, le=50),
    current_user: User = Depends(get_current_user),
    dofe_db: Session = Depends(get_dofe_db),
):
    result = DofeOpenLotService.search_lots(
        db=dofe_db,
        lot_no=lot_no,
        country=country,
        company=company,
        skill=skill,
        currency=currency,
        agency=agency,
        page=page,
        page_size=page_size,
        quick_filter="expired",
    )
    if not result.get("db_available"):
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Expired DOFE archive is temporarily unavailable.",
        )
    return result


def answer_origin(message):
    meta = message.usage_metadata_json or {}
    return "provider" if meta.get("provider") else meta.get("origin")


@router.get("/status")
def ai_status():
    return AiConversationService.get_status()


@router.post("/public-help")
def public_help(payload: AiMessageCreateRequest, request: Request, dofe_db: Session = Depends(get_dofe_db)):
    client_ip = request.client.host if request.client else "unknown"
    return AiConversationService.ask_public_help(
        prompt=payload.content,
        language=payload.language,
        client_ip=client_ip,
        dofe_db=dofe_db,
    )


@router.get("/conversations")
def list_conversations(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    convs = AiConversationService.list_conversations(db, current_user)
    return [
        {
            "id": c.id,
            "case_id": c.case_id,
            "title": c.title,
            "mode": c.mode,
            "language": c.language,
            "updated_at": c.updated_at.isoformat(),
        }
        for c in convs
    ]


@router.post("/conversations", status_code=status.HTTP_201_CREATED)
def create_conversation(
    payload: AiConversationCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conv = AiConversationService.create_conversation(
        db=db,
        user=current_user,
        title=payload.title,
        mode=payload.mode,
        case_id=payload.case_id,
        language=payload.language,
    )
    return {
        "id": conv.id,
        "case_id": conv.case_id,
        "title": conv.title,
        "mode": conv.mode,
        "language": conv.language,
    }


@router.get("/conversations/{conversation_id}")
def get_conversation(
    conversation_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conv = AiConversationService.get_owned_conversation(db, conversation_id, current_user)
    return {
        "id": conv.id,
        "case_id": conv.case_id,
        "title": conv.title,
        "mode": conv.mode,
        "language": conv.language,
        "messages": [
            {
                "id": m.id,
                "role": m.role,
                "content": m.content,
                "citations": m.citations_json or [],
                "origin": answer_origin(m), "status": m.status,
                "created_at": m.created_at.isoformat(),
            }
            for m in conv.messages
        ],
    }


@router.post("/conversations/{conversation_id}/messages")
def send_message(
    conversation_id: int,
    payload: AiMessageCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    dofe_db: Session = Depends(get_dofe_db),
):
    conv = AiConversationService.get_owned_conversation(db, conversation_id, current_user)
    result = AiConversationService.send_message(
        db=db,
        user=current_user,
        conversation=conv,
        prompt=payload.content,
        language=payload.language,
        dofe_db=dofe_db,
    )
    return {
        "user_message": {
            "id": result["user_message"].id,
            "role": result["user_message"].role,
            "content": result["user_message"].content,
            "created_at": result["user_message"].created_at.isoformat(),
        },
        "assistant_message": {
            "id": result["assistant_message"].id,
            "role": result["assistant_message"].role,
            "content": result["assistant_message"].content,
            "citations": result["assistant_message"].citations_json or [],
            "origin": answer_origin(result["assistant_message"]), "status": result["assistant_message"].status,
            "created_at": result["assistant_message"].created_at.isoformat(),
        },
    }


@router.post("/conversations/{conversation_id}/messages/stream")
def stream_message(
    conversation_id: int,
    payload: AiMessageCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    dofe_db: Session = Depends(get_dofe_db),
):
    conv = AiConversationService.get_owned_conversation(db, conversation_id, current_user)
    return StreamingResponse(
        AiConversationService.stream_message(
            db=db,
            user=current_user,
            conversation=conv,
            prompt=payload.content,
            language=payload.language,
            dofe_db=dofe_db,
        ),
        media_type="text/event-stream",
    )


@router.post("/conversations/{conversation_id}/retry")
def retry_last_message(
    conversation_id: int,
    language: Optional[str] = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    dofe_db: Session = Depends(get_dofe_db),
):
    conv = AiConversationService.get_owned_conversation(db, conversation_id, current_user)
    res = AiConversationService.retry_last_message(
        db=db,
        user=current_user,
        conversation=conv,
        language=language,
        dofe_db=dofe_db,
    )
    msg = res["assistant_message"]
    return {
        "assistant_message": {
            "id": msg.id,
            "role": msg.role,
            "content": msg.content,
            "citations": msg.citations_json or [],
            "origin": answer_origin(msg), "status": msg.status,
            "created_at": msg.created_at.isoformat(),
        }
    }


@router.delete("/conversations/{conversation_id}")
def delete_conversation(
    conversation_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conv = AiConversationService.get_owned_conversation(db, conversation_id, current_user)
    db.delete(conv)
    db.commit()
    return {"message": "Conversation deleted."}
