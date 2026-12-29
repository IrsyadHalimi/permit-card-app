from mining_events import InboxMixin

from app.models.base import Base


class EventInbox(InboxMixin, Base):
    """Idempotency record for events consumed by permit-card-app (minepass)."""

    __tablename__ = "event_inbox"
