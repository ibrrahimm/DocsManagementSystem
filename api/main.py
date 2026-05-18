from fastapi import FastAPI, Depends
from fastapi.middleware.cors import CORSMiddleware
from .dependencies import get_current_user
from . import documents
from . import merge
from . import boq
from . import email

app = FastAPI(title="DocsManagementSystem API")

# Configure CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Adjust in production
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include routers
app.include_router(documents.router)
app.include_router(merge.router)
app.include_router(boq.router)
app.include_router(email.router)

@app.get("/")
async def root():
    return {"message": "Welcome to DocsManagementSystem API"}

@app.get("/api/health")
async def health_check():
    return {"status": "healthy"}

@app.get("/api/me")
async def read_users_me(current_user: dict = Depends(get_current_user)):
    return current_user

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
