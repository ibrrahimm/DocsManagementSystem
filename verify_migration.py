import os
import sys
import asyncio
import uuid
import time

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

supabase: Client = create_client(url, key)

async def verify():
    print("Verifying migration status...")
    
    # Test 1: Check if password_hash is nullable
    print("\nTest 1: Checking if 'password_hash' column is nullable...")
    test_id = str(uuid.uuid4())
    test_email = f"test_schema_{test_id[:8]}@example.com"
    
    migration_part1_success = False
    
    try:
        # Try to insert without password_hash
        data = {
            "id": test_id,
            "email": test_email,
            "name": "Schema Test",
            "role": "user"
            # No password_hash provided
        }
        res = supabase.table("users").insert(data).execute()
        print("  ✅ [PASS] Inserted user without password_hash. Column is nullable.")
        migration_part1_success = True
        
        # Cleanup
        supabase.table("users").delete().eq("id", test_id).execute()
        
    except Exception as e:
        err_str = str(e)
        if "violates not-null constraint" in err_str and "password_hash" in err_str:
             print("  ❌ [FAIL] password_hash is still NOT NULL.")
             print("     The migration 'ALTER TABLE public.users ALTER COLUMN password_hash DROP NOT NULL;' has NOT been applied.")
        else:
             print(f"  ⚠️ [WARN] Unexpected error in Test 1: {err_str}")

    if not migration_part1_success:
        print("\nSince Part 1 failed, the Trigger (Part 2) is likely missing too.")
        return

    # Test 2: Check Trigger
    print("\nTest 2: Checking Auth -> Public Users Sync Trigger...")
    
    # Create user in Auth
    user_email = f"trigger_test_{uuid.uuid4().hex[:8]}@example.com"
    user_pass = "TestPass123!"
    auth_user_id = None
    
    try:
        # Create auth user using Admin API
        print(f"  Creating test user in Supabase Auth: {user_email}")
        user_response = supabase.auth.admin.create_user({
            "email": user_email,
            "password": user_pass,
            "user_metadata": {"name": "Trigger Test User"},
            "email_confirm": True
        })
        
        if hasattr(user_response, 'user') and user_response.user:
            auth_user_id = user_response.user.id
        else:
            # Fallback for different library versions
            auth_user_id = user_response.id if hasattr(user_response, 'id') else None
            
        if not auth_user_id:
             print("  ❌ [FAIL] Could not create user in Auth. Cannot test trigger.")
             return

        print(f"  Auth User created with ID: {auth_user_id}")
        print("  Waiting 2 seconds for trigger to fire...")
        await asyncio.sleep(2)
        
        # Check public.users
        print("  Checking public.users table...")
        res = supabase.table("users").select("*").eq("id", auth_user_id).execute()
        
        if res.data and len(res.data) > 0:
            print("  ✅ [PASS] User found in public.users!")
            print("     The trigger 'on_auth_user_created' is WORKING correctly.")
        else:
            print("  ❌ [FAIL] User NOT found in public.users.")
            print("     The trigger is NOT working or failed to execute.")
            
    except Exception as e:
        print(f"  ❌ [FAIL] Error during trigger test: {e}")
        
    finally:
        # Cleanup
        if auth_user_id:
            print(f"\nCleaning up test user {auth_user_id}...")
            try:
                # Delete from Auth
                supabase.auth.admin.delete_user(auth_user_id)
                # Delete from Public (if trigger didn't work, this might be empty, but good to ensure)
                supabase.table("users").delete().eq("id", auth_user_id).execute()
                print("  Cleanup complete.")
            except Exception as e:
                print(f"  Error during cleanup: {e}")

if __name__ == "__main__":
    asyncio.run(verify())
