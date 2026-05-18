import os
import sys
import asyncio
import uuid
import json

# Add project root to sys.path
sys.path.append(os.path.dirname(os.path.abspath(__file__)))

from supabase import create_client, Client
from dotenv import load_dotenv

load_dotenv()

url: str = os.environ.get("SUPABASE_URL")
key: str = os.environ.get("SUPABASE_SERVICE_ROLE_KEY")

if not url or not key:
    print("Error: Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY environment variables.")
    sys.exit(1)

print(f"DEBUG: Using Supabase URL: {url}")

supabase: Client = create_client(url, key)

async def debug_proposals():
    print("Starting Proposals Debugging...")
    
    # 1. Get a valid user ID
    print("\n1. Fetching a valid user ID...")
    users_res = supabase.table("users").select("id").limit(1).execute()
    if not users_res.data:
        print("❌ [FAIL] No users found in public.users. Cannot proceed.")
        return
    
    user_id = users_res.data[0]["id"]
    print(f"✅ [PASS] Found User ID: {user_id}")
    
    # 2. Test Storage Upload (Proposals Bucket)
    print("\n2. Testing Storage Upload (proposals bucket)...")
    try:
        test_filename = f"debug_test_{uuid.uuid4()}.txt"
        res = supabase.storage.from_("proposals").upload(
            path=test_filename,
            file=b"Test content",
            file_options={"content-type": "text/plain"}
        )
        print("✅ [PASS] Upload successful.")
        
        # Cleanup
        supabase.storage.from_("proposals").remove([test_filename])
    except Exception as e:
        print(f"❌ [FAIL] Storage upload failed: {e}")
        return

    # 3. Test Database Insert (Proposals Table)
    print("\n3. Testing Database Insert (proposals table)...")
    try:
        proposal_data = {
            "user_id": user_id,
            "title": "Debug Proposal",
            "status": "draft",
            "configuration": {"debug": True},
            "filepath": "debug/path.docx"
        }
        res = supabase.table("proposals").insert(proposal_data).execute()
        print("✅ [PASS] Database insert successful.")
        
        # Cleanup
        if res.data:
            supabase.table("proposals").delete().eq("id", res.data[0]["id"]).execute()
            
    except Exception as e:
        print(f"❌ [FAIL] Database insert failed: {e}")
        # Print details if possible
        if hasattr(e, 'message'):
             print(f"   Message: {e.message}")
        if hasattr(e, 'details'):
             print(f"   Details: {e.details}")
        return

    # 4. Check 'documents' table access (Simulate fetch used in merge)
    print("\n4. Checking 'documents' table access...")
    try:
        docs_res = supabase.table("documents").select("*").limit(1).execute()
        if docs_res.data:
            doc = docs_res.data[0]
            print(f"✅ [PASS] Fetched a document: {doc['filename']}")
            
            # Try to download it
            print(f"   Attempting to download {doc['filepath']}...")
            try:
                supabase.storage.from_("documents").download(doc["filepath"])
                print("   ✅ [PASS] Download successful.")
            except Exception as e:
                print(f"   ❌ [FAIL] Could not download file: {e}")
        else:
            print("⚠️ [WARN] No documents found to test download.")
            
    except Exception as e:
        print(f"❌ [FAIL] Documents table check failed: {e}")

    print("\nDebug Complete.")

if __name__ == "__main__":
    asyncio.run(debug_proposals())
