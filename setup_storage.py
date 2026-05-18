import asyncio
from api.supabase_client import supabase

def setup_buckets():
    buckets_to_create = ["documents", "proposals"]
    
    print("Checking storage buckets...")
    
    try:
        existing_buckets = supabase.storage.list_buckets()
        existing_bucket_names = [b.name for b in existing_buckets]
        
        for bucket in buckets_to_create:
            if bucket not in existing_bucket_names:
                print(f"Creating bucket: {bucket}")
                supabase.storage.create_bucket(bucket, options={"public": False})
                print(f"Successfully created bucket: {bucket}")
            else:
                print(f"Bucket already exists: {bucket}")
                
    except Exception as e:
        print(f"Error setting up buckets: {str(e)}")

if __name__ == "__main__":
    setup_buckets()
