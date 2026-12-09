from fastapi import APIRouter

from app.api.v1.endpoints import analytics, auth, cards, masters, rbac

api_router = APIRouter()

api_router.include_router(auth.router, prefix="/auth", tags=["Auth"])
api_router.include_router(rbac.router, tags=["Users & Dynamic RBAC"])
api_router.include_router(masters.router, prefix="/masters", tags=["Master Data & Units"])
api_router.include_router(cards.router, tags=["Permit Cards, SIMPER, KIMPER & Templates"])
api_router.include_router(analytics.router, tags=["Analytics & Search"])
