from fastapi import Header, HTTPException, Depends
from jose import jwt, JWTError
import os
from dotenv import load_dotenv
from .supabase_client import supabase

load_dotenv()

# We need the JWT secret from Supabase to verify tokens manually if needed, 
# but usually, we can just use the Supabase client or verify against their public keys.
# For now, we'll assume the frontend sends a valid Supabase JWT.

async def get_current_user(authorization: str = Header(None)):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Invalid authorization header")
    
    token = authorization.split(" ")[1]
    
    # In a production app, you should verify the token using Supabase's JWT secret
    # or by calling supabase.auth.get_user(token)
    
    try:
        # Verify token with Supabase
        user = supabase.auth.get_user(token)
        if not user or not user.user:
             raise HTTPException(status_code=401, detail="Invalid token")
             
        return {"id": user.user.id, "email": user.user.email}
    except Exception as e:
        raise HTTPException(status_code=401, detail=f"Invalid token: {str(e)}")
