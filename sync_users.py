import os
import asyncio
import sys

# Add project root to sys.path
sys.path.append(os.path.dirname(os.path.abspath(__file__)))

from supabase import create_client, Client
from dotenv import load_dotenv

load_dotenv()

url: str = os.environ.get("SUPABASE_URL")
key: str = os.environ.get("SUPABASE_SERVICE_ROLE_KEY")

if not url or not key:
    print("Error: Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY environment variables.")
    print("Please ensure your .env file is set up correctly.")
    sys.exit(1)

supabase: Client = create_client(url, key)

async def sync_users():
    print("Starting user synchronization...")
    print(f"Connecting to Supabase at {url}")
    
    try:
        # 1. Fetch all users from Supabase Auth
        print("Fetching users from Auth...")
        # The supabase-py client provides auth.admin methods
        auth_users_response = supabase.auth.admin.list_users()
        
        # DEBUG: Print type and dir of response
        print(f"DEBUG: Response type: {type(auth_users_response)}")
        # print(f"DEBUG: Response dir: {dir(auth_users_response)}")
        
        # Handle different response structures
        if hasattr(auth_users_response, 'users'):
            auth_users = auth_users_response.users
        elif isinstance(auth_users_response, list):
            auth_users = auth_users_response
        else:
            # Fallback or error
            print(f"Unknown response structure: {auth_users_response}")
            return

        print(f"Found {len(auth_users)} users in Auth system.")
        
        # 2. Sync each user to public.users table
        for user in auth_users:
            user_id = user.id
            email = user.email
            # Extract name from metadata or default to part of email
            # Handle user_metadata access safely
            user_metadata = getattr(user, 'user_metadata', {})
            name = user_metadata.get('name') or user_metadata.get('full_name') or email.split('@')[0]
            
            print(f"Processing user: {email} ({user_id})")
            
            # Check if user exists in public.users
            res = supabase.table("users").select("id").eq("id", user_id).execute()
            
            if not res.data:
                print(f"  - User not found in public.users. Creating record...")
                
                user_data = {
                    "id": user_id,
                    "email": email,
                    "name": name,
                    "role": "user"
                }
                
                try:
                    # Try inserting. If password_hash is required (old schema), we provide a dummy.
                    try:
                        supabase.table("users").insert(user_data).execute()
                        print(f"  - Successfully created user in public.users.")
                    except Exception as insert_error:
                        if "password_hash" in str(insert_error) or "violates not-null constraint" in str(insert_error):
                            print("  - Constraint detected (password_hash). Retrying with dummy hash...")
                            user_data["password_hash"] = "managed_by_supabase_auth"
                            supabase.table("users").insert(user_data).execute()
                            print(f"  - Successfully created user with dummy hash.")
                        else:
                            raise insert_error
                            
                except Exception as e:
                    print(f"  - Failed to insert user: {e}")
            else:
                print(f"  - User already exists in public.users.")
                
        print("\nSynchronization complete!")
        
    except Exception as e:
        print(f"\nCritical Error during synchronization: {e}")
        import traceback
        traceback.print_exc()

if __name__ == "__main__":
    asyncio.run(sync_users())
