from asgiref.sync import async_to_sync
from channels.db import database_sync_to_async
from channels.testing import WebsocketCommunicator
from django.contrib.auth import get_user_model
from django.test import TransactionTestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from config.asgi import application
from .models import Membership, Project

User = get_user_model()


class ProjectRealtimeTests(TransactionTestCase):
    def setUp(self):
        self.admin = User.objects.create_user(
            username="socketadmin",
            email="socketadmin@example.com",
            password="Strong-Password!8492",
        )
        self.member = User.objects.create_user(
            username="socketmember",
            email="socketmember@example.com",
            password="Strong-Password!8492",
        )
        self.outsider = User.objects.create_user(
            username="socketoutsider",
            email="socketoutsider@example.com",
            password="Strong-Password!8492",
        )
        self.project = Project.objects.create(name="Socket project", owner=self.admin)
        self.other_project = Project.objects.create(
            name="Other project",
            owner=self.admin,
        )
        Membership.objects.create(
            project=self.project,
            user=self.admin,
            role=Membership.Role.ADMIN,
        )
        Membership.objects.create(
            project=self.project,
            user=self.member,
            role=Membership.Role.MEMBER,
        )
        Membership.objects.create(
            project=self.other_project,
            user=self.admin,
            role=Membership.Role.ADMIN,
        )
        self.member_token = str(AccessToken.for_user(self.member))
        self.admin_token = str(AccessToken.for_user(self.admin))
        self.outsider_token = str(AccessToken.for_user(self.outsider))
        self.client = APIClient()
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.admin_token}")

    def communicator(self, project_id, token=None):
        query = f"?token={token}" if token else ""
        return WebsocketCommunicator(
            application,
            f"/ws/projects/{project_id}/{query}",
            headers=[(b"origin", b"http://localhost")],
        )

    async def receive_event(self, communicator, event_type):
        while True:
            event = await communicator.receive_json_from(timeout=3)
            if event["type"] == event_type:
                return event

    def test_valid_project_member_connects(self):
        async_to_sync(self._test_valid_project_member_connects)()

    async def _test_valid_project_member_connects(self):
        communicator = self.communicator(self.project.pk, self.member_token)
        connected, _ = await communicator.connect()
        self.assertTrue(connected)
        await communicator.disconnect()

    def test_missing_or_bad_token_is_rejected(self):
        async_to_sync(self._test_missing_or_bad_token_is_rejected)()

    async def _test_missing_or_bad_token_is_rejected(self):
        missing = self.communicator(self.project.pk)
        connected, close_code = await missing.connect()
        self.assertFalse(connected)
        self.assertEqual(close_code, 4401)

        invalid = self.communicator(self.project.pk, "not-a-jwt")
        connected, close_code = await invalid.connect()
        self.assertFalse(connected)
        self.assertEqual(close_code, 4401)

    def test_non_member_and_missing_project_are_rejected_identically(self):
        async_to_sync(self._test_non_member_and_missing_project_are_rejected)()

    async def _test_non_member_and_missing_project_are_rejected(self):
        non_member = self.communicator(self.project.pk, self.outsider_token)
        connected, close_code = await non_member.connect()
        self.assertFalse(connected)
        self.assertEqual(close_code, 4404)

        missing = self.communicator(999999, self.member_token)
        connected, close_code = await missing.connect()
        self.assertFalse(connected)
        self.assertEqual(close_code, 4404)

    def test_task_create_update_and_delete_are_broadcast(self):
        async_to_sync(self._test_task_create_update_and_delete_are_broadcast)()

    async def _test_task_create_update_and_delete_are_broadcast(self):
        communicator = self.communicator(self.project.pk, self.member_token)
        connected, _ = await communicator.connect()
        self.assertTrue(connected)
        try:
            create_response = await database_sync_to_async(self.client.post)(
                f"/api/projects/{self.project.pk}/tasks/",
                {"title": "Realtime task", "status": "todo", "priority": "medium"},
                format="json",
            )
            self.assertEqual(create_response.status_code, 201)
            created = await self.receive_event(communicator, "task.created")
            self.assertEqual(created["project_id"], self.project.pk)
            self.assertEqual(created["payload"], create_response.data)
            self.assertEqual(
                created["actor"],
                {"id": self.admin.pk, "username": self.admin.username},
            )

            task_id = create_response.data["id"]
            update_response = await database_sync_to_async(self.client.patch)(
                f"/api/projects/{self.project.pk}/tasks/{task_id}/",
                {"status": "in_progress"},
                format="json",
            )
            self.assertEqual(update_response.status_code, 200)
            updated = await self.receive_event(communicator, "task.updated")
            self.assertEqual(updated["payload"], update_response.data)

            delete_response = await database_sync_to_async(self.client.delete)(
                f"/api/projects/{self.project.pk}/tasks/{task_id}/"
            )
            self.assertEqual(delete_response.status_code, 204)
            deleted = await self.receive_event(communicator, "task.deleted")
            self.assertEqual(deleted["payload"], {"id": task_id})
        finally:
            await communicator.disconnect()

    def test_socket_does_not_receive_events_from_another_project(self):
        async_to_sync(self._test_socket_is_project_scoped)()

    async def _test_socket_is_project_scoped(self):
        communicator = self.communicator(self.project.pk, self.member_token)
        connected, _ = await communicator.connect()
        self.assertTrue(connected)
        try:
            response = await database_sync_to_async(self.client.post)(
                f"/api/projects/{self.other_project.pk}/tasks/",
                {"title": "Other project's task"},
                format="json",
            )
            self.assertEqual(response.status_code, 201)
            self.assertTrue(await communicator.receive_nothing(timeout=0.2))
        finally:
            await communicator.disconnect()

    def test_member_and_activity_events_are_broadcast(self):
        async_to_sync(self._test_member_and_activity_events_are_broadcast)()

    async def _test_member_and_activity_events_are_broadcast(self):
        communicator = self.communicator(self.project.pk, self.member_token)
        connected, _ = await communicator.connect()
        self.assertTrue(connected)
        try:
            member_url = f"/api/projects/{self.project.pk}/members/"
            added_response = await database_sync_to_async(self.client.post)(
                member_url,
                {"username_or_email": self.outsider.username, "role": "viewer"},
                format="json",
            )
            self.assertEqual(added_response.status_code, 201)
            activity = await self.receive_event(communicator, "activity.created")
            self.assertEqual(
                activity["payload"]["action"],
                "added member 'socketoutsider' as viewer",
            )
            added = await self.receive_event(communicator, "member.added")
            self.assertEqual(
                added["payload"],
                {
                    "user_id": self.outsider.pk,
                    "username": self.outsider.username,
                    "role": "viewer",
                },
            )

            detail_url = f"{member_url}{self.outsider.pk}/"
            changed_response = await database_sync_to_async(self.client.patch)(
                detail_url,
                {"role": "member"},
                format="json",
            )
            self.assertEqual(changed_response.status_code, 200)
            changed_activity = await self.receive_event(
                communicator,
                "activity.created",
            )
            self.assertEqual(
                changed_activity["payload"]["action"],
                "changed member 'socketoutsider' role from viewer to member",
            )
            changed = await self.receive_event(communicator, "member.role_changed")
            self.assertEqual(changed["payload"]["role"], "member")

            removed_response = await database_sync_to_async(self.client.delete)(
                detail_url
            )
            self.assertEqual(removed_response.status_code, 204)
            removed_activity = await self.receive_event(
                communicator,
                "activity.created",
            )
            self.assertEqual(
                removed_activity["payload"]["action"],
                "removed member 'socketoutsider'",
            )
            removed = await self.receive_event(communicator, "member.removed")
            self.assertEqual(removed["payload"]["user_id"], self.outsider.pk)
        finally:
            await communicator.disconnect()

    def test_removed_member_socket_is_closed(self):
        async_to_sync(self._test_removed_member_socket_is_closed)()

    async def _test_removed_member_socket_is_closed(self):
        communicator = self.communicator(self.project.pk, self.member_token)
        connected, _ = await communicator.connect()
        self.assertTrue(connected)
        response = await database_sync_to_async(self.client.delete)(
            f"/api/projects/{self.project.pk}/members/{self.member.pk}/"
        )
        self.assertEqual(response.status_code, 204)

        close_output = None
        for _ in range(4):
            output = await communicator.receive_output(timeout=3)
            if output["type"] == "websocket.close":
                close_output = output
                break
        self.assertIsNotNone(close_output)
        self.assertEqual(close_output["code"], 4404)
