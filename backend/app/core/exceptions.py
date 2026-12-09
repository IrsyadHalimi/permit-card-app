import logging

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy.exc import IntegrityError

logger = logging.getLogger("minepass.errors")


def _format_field(loc: tuple) -> str:
    parts = [str(p) for p in loc if p not in ("body", "query", "path")]
    if not parts:
        return "Request"
    return ".".join(parts).replace("_", " ").capitalize()


def register_exception_handlers(app: FastAPI) -> None:
    @app.exception_handler(RequestValidationError)
    async def validation_exception_handler(_: Request, exc: RequestValidationError):
        messages = []
        for err in exc.errors():
            field = _format_field(err.get("loc", ()))
            msg = err.get("msg", "Invalid value")
            messages.append(f"{field}: {msg}")
        summary = "; ".join(messages) if messages else "Invalid input data."
        return JSONResponse(
            status_code=422,
            content={"detail": summary, "errors": exc.errors()},
        )

    @app.exception_handler(IntegrityError)
    async def integrity_exception_handler(_: Request, exc: IntegrityError):
        logger.warning("Database integrity error: %s", exc.orig)
        return JSONResponse(
            status_code=409,
            content={"detail": "A record with the same unique identifier already exists or references invalid data."},
        )

    @app.exception_handler(Exception)
    async def unhandled_exception_handler(_: Request, exc: Exception):
        logger.exception("Unhandled server exception: %s", exc)
        return JSONResponse(
            status_code=500,
            content={"detail": "An unexpected server error occurred. Please try again later."},
        )
