import logging

from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer

logger = logging.getLogger(__name__)


def broadcast(project_id, event_type, payload, actor):
    try:
        channel_layer = get_channel_layer()
        if channel_layer is None:
            raise RuntimeError("No Channels layer is configured.")

        if event_type == "force_disconnect":
            group = f"project_user_{project_id}_{payload['user_id']}"
            message = {"type": "force_disconnect"}
        else:
            group = f"project_{project_id}"
            actor_data = None
            if actor is not None:
                actor_data = {
                    "id": actor.pk,
                    "username": actor.get_username(),
                }
            message = {
                "type": "project.event",
                "event": {
                    "type": event_type,
                    "project_id": project_id,
                    "payload": payload,
                    "actor": actor_data,
                },
            }
        async_to_sync(channel_layer.group_send)(group, message)
    except Exception:
        logger.exception(
            "Failed to broadcast project event %s for project %s",
            event_type,
            project_id,
        )
