from fastapi import APIRouter, UploadFile, File, Form, Depends, HTTPException
from fastapi.responses import StreamingResponse
from typing import List, Optional
from .supabase_client import supabase
from .dependencies import get_current_user
import uuid
import io

router = APIRouter(prefix="/api/documents", tags=["documents"])

@router.get("/download/{document_id}")
async def download_document(
    document_id: str,
    current_user: dict = Depends(get_current_user)
):
    try:
        doc_res = supabase.table("documents").select("*").eq("id", document_id).single().execute()
        if not doc_res.data:
            raise HTTPException(status_code=404, detail="Document not found")
        
        doc = doc_res.data
        file_res = supabase.storage.from_("documents").download(doc["filepath"])
        
        return StreamingResponse(
            io.BytesIO(file_res),
            media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            headers={"Content-Disposition": f"attachment; filename={doc['filename']}"}
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.post("/upload")
async def upload_document(
    file: UploadFile = File(...),
    category: str = Form(None),
    metadata: str = Form("{}"),
    current_user: dict = Depends(get_current_user)
):
    try:
        file_content = await file.read()
        file_ext = file.filename.split(".")[-1]
        file_name = f"{uuid.uuid4()}.{file_ext}"
        
        # Upload to Supabase Storage
        storage_path = f"templates/{file_name}"
        res = supabase.storage.from_("documents").upload(
            path=storage_path,
            file=file_content,
            file_options={"content-type": file.content_type}
        )
        
        # Save metadata to database
        doc_data = {
            "user_id": current_user["id"],
            "filename": file.filename,
            "filepath": storage_path,
            "category": category,
            "metadata": metadata,
            "version": 1
        }
        
        # Ensure user_id is valid UUID before inserting
        if not doc_data["user_id"]:
            raise HTTPException(status_code=400, detail="Invalid user ID")

        db_res = supabase.table("documents").insert(doc_data).execute()
        
        return db_res.data[0]
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.get("/")
async def list_documents(
    category: Optional[str] = None,
    current_user: dict = Depends(get_current_user)
):
    try:
        query = supabase.table("documents").select("*")
        if category:
            query = query.eq("category", category)
        
        res = query.order("created_at", desc=True).execute()
        return res.data
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.delete("/{document_id}")
async def delete_document(
    document_id: str,
    current_user: dict = Depends(get_current_user)
):
    try:
        # Get document info first
        doc_res = supabase.table("documents").select("*").eq("id", document_id).single().execute()
        if not doc_res.data:
            raise HTTPException(status_code=404, detail="Document not found")
        
        doc = doc_res.data
        
        # Delete from storage
        supabase.storage.from_("documents").remove([doc["filepath"]])
        
        # Delete from database
        supabase.table("documents").delete().eq("id", document_id).execute()
        
        return {"message": "Document deleted successfully"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
