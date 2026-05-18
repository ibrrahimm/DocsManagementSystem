from fastapi import APIRouter, Depends, HTTPException
from typing import List, Dict, Any
from .supabase_client import supabase
from .dependencies import get_current_user
import uuid

router = APIRouter(prefix="/api/boq", tags=["boq"])

@router.post("/generate")
async def generate_boq(
    proposal_id: str,
    items: List[Dict[str, Any]],
    current_user: dict = Depends(get_current_user)
):
    try:
        # Calculate totals
        total_amount = 0
        boq_items = []
        
        for i, item in enumerate(items):
            unit_price = item.get("unit_price", 0)
            quantity = item.get("quantity", 1)
            total = unit_price * quantity
            total_amount += total
            
            boq_items.append({
                "item_no": i + 1,
                "description": item.get("description", "Product"),
                "unit": item.get("unit", "Nos"),
                "quantity": quantity,
                "unit_price": unit_price,
                "total": total
            })
        
        table_data = {
            "items": boq_items,
            "grand_total": total_amount,
            "currency": "USD"
        }
        
        # Save BOQ to database
        boq_data = {
            "proposal_id": proposal_id,
            "table_data": table_data,
            "format": "word",
            "filepath": f"boqs/boq_{uuid.uuid4()}.json" # For now, just save JSON metadata
        }
        
        db_res = supabase.table("boqs").insert(boq_data).execute()
        
        return db_res.data[0]
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.get("/{proposal_id}")
async def get_boq(
    proposal_id: str,
    current_user: dict = Depends(get_current_user)
):
    try:
        res = supabase.table("boqs").select("*").eq("proposal_id", proposal_id).single().execute()
        return res.data
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
