from contextlib import asynccontextmanager
import threading

from app.models.events import EventInbox
from app.db.session import engine
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.api.v1.router import api_router
from app.core.config import get_settings
from app.core.exceptions import register_exception_handlers
from app.services.event_subscriber import start_permit_event_subscriber, start_permit_hire_consumer

settings = get_settings()


@asynccontextmanager
async def lifespan(_: FastAPI):
    EventInbox.__table__.create(bind=engine, checkfirst=True)  # inbox must exist in production too
    stop_evt = threading.Event()
    start_permit_event_subscriber(stop_evt)
    start_permit_hire_consumer(stop_evt)
    try:
        yield
    finally:
        stop_evt.set()


app = FastAPI(title=settings.app_name, version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

register_exception_handlers(app)

upload_dir = settings.upload_path
(upload_dir / "photos").mkdir(parents=True, exist_ok=True)
(upload_dir / "docs").mkdir(parents=True, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=str(upload_dir)), name="uploads")

app.include_router(api_router, prefix="/api/v1")


@app.get("/health")
def health_check():
    return {"status": "ok", "service": settings.app_name}
