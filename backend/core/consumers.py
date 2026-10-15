from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncJsonWebsocketConsumer

from .models import Project


class ProjectConsumer(AsyncJsonWebsocketConsumer):
    async def connect(self):
        self.project_id = self.scope["url_route"]["kwargs"]["project_id"]
        self.project_group = f"project_{self.project_id}"
        user = self.scope["user"]

        if not user.is_authenticated:
            await self.close(code=4401)
            return

        if not await self.user_is_project_member(self.project_id, user.pk):
            await self.close(code=4404)
            return

        self.user_project_group = f"project_user_{self.project_id}_{user.pk}"
        await self.channel_layer.group_add(self.project_group, self.channel_name)
        await self.channel_layer.group_add(self.user_project_group, self.channel_name)
        await self.accept()

    async def disconnect(self, close_code):
        if hasattr(self, "project_group"):
            await self.channel_layer.group_discard(
                self.project_group,
                self.channel_name,
            )
        if hasattr(self, "user_project_group"):
            await self.channel_layer.group_discard(
                self.user_project_group,
                self.channel_name,
            )

    async def receive_json(self, content, **kwargs):
        # Project sockets are read-only; client messages are intentionally ignored.
        return None

    async def project_event(self, event):
        await self.send_json(event["event"])

    async def force_disconnect(self, event):
        await self.close(code=4404)

    @database_sync_to_async
    def user_is_project_member(self, project_id, user_id):
        return Project.objects.filter(
            pk=project_id,
            memberships__user_id=user_id,
        ).exists()
