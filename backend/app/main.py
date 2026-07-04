# main.py
"""FastAPI entry point for AuraDebug backend.
It sets up the application, includes routers, and configures CORS.
"""

import uvicorn
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .router import auth, projects, debug
from .config import settings

app = FastAPI(title="AuraDebug AI Backend", version="0.1.0")

# Allow frontend (running on localhost) to access the API
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # In production, set specific origins
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include routers
app.include_router(auth.router, prefix="/auth", tags=["auth"])
app.include_router(projects.router, prefix="/projects", tags=["projects"])
app.include_router(debug.router, prefix="/debug", tags=["debug"])

if __name__ == "__main__":
    uvicorn.run("backend.app.main:app", host="0.0.0.0", port=8000, reload=True)
