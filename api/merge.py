from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from typing import List, Dict, Any
from .supabase_client import supabase
from .dependencies import get_current_user
from docx import Document
from io import BytesIO
import uuid
import os

router = APIRouter(prefix="/api/documents", tags=["documents"])

@router.get("/proposal/download/{proposal_id}")
async def download_proposal(
    proposal_id: str,
    current_user: dict = Depends(get_current_user)
):
    try:
        prop_res = supabase.table("proposals").select("*").eq("id", proposal_id).single().execute()
        if not prop_res.data:
            raise HTTPException(status_code=404, detail="Proposal not found")
        
        prop = prop_res.data
        file_res = supabase.storage.from_("proposals").download(prop["filepath"])
        
        return StreamingResponse(
            BytesIO(file_res),
            media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            headers={"Content-Disposition": f"attachment; filename={prop['title']}.docx"}
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.post("/merge")
async def merge_documents(
    document_ids: List[str],
    quantities: Dict[str, int],
    options: Dict[str, Any] = {},
    current_user: dict = Depends(get_current_user)
):
    try:
        # 1. Fetch all documents from Supabase
        docs_res = supabase.table("documents").select("*").in_("id", document_ids).execute()
        if not docs_res.data:
            raise HTTPException(status_code=404, detail="Documents not found")
        
        # Sort documents by the order of document_ids provided
        doc_map = {doc["id"]: doc for doc in docs_res.data}
        sorted_docs = [doc_map[did] for did in document_ids if did in doc_map]

        # 2. Initialize master document
        master_doc = Document()
        
        # 3. Merge documents
        for i, doc_info in enumerate(sorted_docs):
            # Download file from storage
            file_res = supabase.storage.from_("documents").download(doc_info["filepath"])
            
            # Load as docx
            sub_doc = Document(BytesIO(file_res))
            
            # Add page break if requested (except for the first one)
            if i > 0 and options.get("page_breaks", True):
                master_doc.add_page_break()
            
            # Append sub_doc content to master_doc
            # This is a simplified merge logic. python-docx-template or more complex logic 
            # might be needed for perfect formatting preservation.
            for element in sub_doc.element.body:
                master_doc.element.body.append(element)

        # 4. Save merged document
        output = BytesIO()
        master_doc.save(output)
        output.seek(0)
        
        file_name = f"proposals/proposal_{uuid.uuid4()}.docx"
        
        # 5. Upload to storage
        supabase.storage.from_("proposals").upload(
            path=file_name,
            file=output.getvalue(),
            file_options={"content-type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document"}
        )
        
        # 6. Save proposal record
        proposal_data = {
            "user_id": current_user["id"],
            "title": options.get("title", f"Proposal_{uuid.uuid4().hex[:8]}"),
            "status": "completed",
            "configuration": {
                "document_ids": document_ids,
                "quantities": quantities,
                "options": options
            },
            "filepath": file_name
        }
        
        db_res = supabase.table("proposals").insert(proposal_data).execute()
        
        return db_res.data[0]
        
    except Exception as e:
        print(f"Error merging documents: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))
