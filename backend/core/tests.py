from datetime import date, timedelta

from django.contrib.auth import get_user_model
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from .models import ActivityLog, Membership, Project, Task

User = get_user_model()


class ProjectTaskAPITests(APITestCase):
    def setUp(self):
        self.admin = User.objects.create_user(
            username="adminuser",
            email="admin@example.com",
            password="Strong-Password!8492",
        )
        self.viewer = User.objects.create_user(
            username="vieweruser",
            email="viewer@example.com",
            password="Strong-Password!8492",
        )
        self.member = User.objects.create_user(
            username="memberuser",
            email="member@example.com",
            password="Strong-Password!8492",
        )
        self.outsider = User.objects.create_user(
            username="outsideruser",
            email="outsider@example.com",
            password="Strong-Password!8492",
        )
        self.project = Project.objects.create(
            name="Launch",
            description="Release work",
            owner=self.admin,
        )
        Membership.objects.create(
            project=self.project,
            user=self.admin,
            role=Membership.Role.ADMIN,
        )
        Membership.objects.create(
            project=self.project,
            user=self.viewer,
            role=Membership.Role.VIEWER,
        )
        Membership.objects.create(
            project=self.project,
            user=self.member,
            role=Membership.Role.MEMBER,
        )
        self.project_url = reverse("project-detail", args=(self.project.pk,))
        self.tasks_url = reverse("project-tasks", args=(self.project.pk,))
        self.activity_url = reverse("project-activity", args=(self.project.pk,))
        self.members_url = reverse("project-members", args=(self.project.pk,))

    def authenticate(self, user):
        self.client.force_authenticate(user=user)

    def create_task(self, **overrides):
        data = {
            "title": "Prepare launch",
            "description": "Check release checklist",
            "status": Task.Status.TODO,
            "priority": Task.Priority.MEDIUM,
        }
        data.update(overrides)
        return self.client.post(self.tasks_url, data, format="json")

    def test_project_creation_adds_creator_as_admin(self):
        self.authenticate(self.admin)
        response = self.client.post(
            reverse("project-list"),
            {"name": "New project", "description": "Created via API"},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        project = Project.objects.get(pk=response.data["id"])
        membership = Membership.objects.get(project=project, user=self.admin)
        self.assertEqual(membership.role, Membership.Role.ADMIN)
        created_log = ActivityLog.objects.filter(
            project=project,
            action="created project 'New project'",
        )
        self.assertTrue(created_log.exists())

    def test_non_member_gets_404_for_project_tasks_and_activity(self):
        self.authenticate(self.outsider)

        project_response = self.client.get(self.project_url)
        tasks_response = self.client.get(self.tasks_url)
        activity_response = self.client.get(self.activity_url)

        self.assertEqual(project_response.status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(tasks_response.status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(activity_response.status_code, status.HTTP_404_NOT_FOUND)

    def test_viewer_can_read_but_cannot_write_tasks(self):
        task = Task.objects.create(project=self.project, title="Viewer task")
        detail_url = reverse("project-task-detail", args=(self.project.pk, task.pk))
        self.authenticate(self.viewer)

        list_response = self.client.get(self.tasks_url)
        self.assertEqual(list_response.status_code, status.HTTP_200_OK)
        self.assertEqual(self.client.get(detail_url).status_code, status.HTTP_200_OK)
        self.assertEqual(self.create_task().status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(
            self.client.patch(
                detail_url,
                {"title": "Changed"},
                format="json",
            ).status_code,
            status.HTTP_403_FORBIDDEN,
        )
        delete_response = self.client.delete(detail_url)
        self.assertEqual(delete_response.status_code, status.HTTP_403_FORBIDDEN)

    def test_member_can_write_tasks_but_not_manage_members_or_delete_project(self):
        self.authenticate(self.member)

        create_response = self.create_task()
        self.assertEqual(create_response.status_code, status.HTTP_201_CREATED)
        task_url = reverse(
            "project-task-detail",
            args=(self.project.pk, create_response.data["id"]),
        )
        update_response = self.client.patch(
            task_url,
            {"title": "Updated title"},
            format="json",
        )
        self.assertEqual(update_response.status_code, status.HTTP_200_OK)
        self.assertEqual(update_response.data["title"], "Updated title")
        self.assertEqual(
            self.client.post(
                self.members_url,
                {
                    "username_or_email": self.outsider.username,
                    "role": Membership.Role.MEMBER,
                },
                format="json",
            ).status_code,
            status.HTTP_403_FORBIDDEN,
        )
        project_delete = self.client.delete(self.project_url)
        self.assertEqual(project_delete.status_code, status.HTTP_403_FORBIDDEN)

    def test_admin_can_manage_members_and_cannot_remove_or_demote_last_admin(self):
        self.authenticate(self.admin)
        added = self.client.post(
            self.members_url,
            {"username_or_email": self.outsider.email, "role": Membership.Role.MEMBER},
            format="json",
        )
        self.assertEqual(added.status_code, status.HTTP_201_CREATED)
        member_url = reverse(
            "project-member-detail",
            args=(self.project.pk, self.outsider.pk),
        )
        changed = self.client.patch(
            member_url,
            {"role": Membership.Role.VIEWER},
            format="json",
        )
        self.assertEqual(changed.status_code, status.HTTP_200_OK)
        self.assertEqual(changed.data["role"], Membership.Role.VIEWER)
        removed = self.client.delete(member_url)
        self.assertEqual(removed.status_code, status.HTTP_204_NO_CONTENT)

        last_admin_url = reverse(
            "project-member-detail",
            args=(self.project.pk, self.admin.pk),
        )
        demoted = self.client.patch(
            last_admin_url,
            {"role": Membership.Role.MEMBER},
            format="json",
        )
        removed_last = self.client.delete(last_admin_url)
        self.assertEqual(demoted.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(removed_last.status_code, status.HTTP_400_BAD_REQUEST)
        admin_membership = Membership.objects.filter(
            project=self.project,
            user=self.admin,
            role="admin",
        )
        self.assertTrue(admin_membership.exists())

    def test_admin_member_removal_and_role_changes_keep_one_admin(self):
        self.authenticate(self.admin)
        add_admin = self.client.post(
            self.members_url,
            {
                "username_or_email": self.outsider.username,
                "role": Membership.Role.ADMIN,
            },
            format="json",
        )
        self.assertEqual(add_admin.status_code, status.HTTP_201_CREATED)
        outsider_url = reverse(
            "project-member-detail",
            args=(self.project.pk, self.outsider.pk),
        )

        self.assertEqual(
            self.client.patch(
                outsider_url,
                {"role": Membership.Role.VIEWER},
                format="json",
            ).status_code,
            status.HTTP_200_OK,
        )
        delete_response = self.client.delete(outsider_url)
        self.assertEqual(delete_response.status_code, status.HTTP_204_NO_CONTENT)

    def test_assignee_must_be_a_project_member(self):
        self.authenticate(self.admin)

        response = self.create_task(assignee=self.outsider.pk)

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("assignee", response.data)

    def test_task_filters_search_and_ordering(self):
        self.authenticate(self.admin)
        today = date.today()
        early = Task.objects.create(
            project=self.project,
            title="Draft launch plan",
            description="Marketing preparation",
            status=Task.Status.TODO,
            priority=Task.Priority.LOW,
            due_date=today - timedelta(days=1),
        )
        late = Task.objects.create(
            project=self.project,
            title="Publish launch notes",
            description="Final content review",
            status=Task.Status.DONE,
            priority=Task.Priority.HIGH,
            assignee=self.member,
            due_date=today + timedelta(days=2),
        )

        filtered = self.client.get(
            self.tasks_url,
            {"status": "done", "priority": "high", "assignee": self.member.pk},
        )
        self.assertEqual(filtered.status_code, status.HTTP_200_OK)
        self.assertEqual([item["id"] for item in filtered.data["results"]], [late.pk])

        due_range = self.client.get(
            self.tasks_url,
            {
                "due_after": today.isoformat(),
                "due_before": (today + timedelta(days=3)).isoformat(),
            },
        )
        self.assertEqual([item["id"] for item in due_range.data["results"]], [late.pk])

        searched = self.client.get(self.tasks_url, {"search": "Marketing"})
        self.assertEqual([item["id"] for item in searched.data["results"]], [early.pk])

        ordered = self.client.get(self.tasks_url, {"ordering": "priority"})
        self.assertEqual(
            [item["id"] for item in ordered.data["results"]],
            [late.pk, early.pk],
        )

    def test_activity_logs_project_members_and_task_actions(self):
        self.authenticate(self.admin)
        added = self.client.post(
            self.members_url,
            {
                "username_or_email": self.outsider.username,
                "role": Membership.Role.MEMBER,
            },
            format="json",
        )
        member_url = reverse(
            "project-member-detail",
            args=(self.project.pk, self.outsider.pk),
        )
        self.client.patch(member_url, {"role": Membership.Role.VIEWER}, format="json")
        create_response = self.create_task()
        task_url = reverse(
            "project-task-detail",
            args=(self.project.pk, create_response.data["id"]),
        )
        self.client.patch(task_url, {"status": Task.Status.IN_PROGRESS}, format="json")
        self.client.patch(task_url, {"description": "More detail"}, format="json")
        self.client.delete(task_url)
        self.client.delete(member_url)

        actions = list(
            ActivityLog.objects.filter(project=self.project).values_list(
                "action",
                flat=True,
            )
        )
        self.assertIn("added member 'outsideruser' as member", actions)
        self.assertIn(
            "changed member 'outsideruser' role from member to viewer",
            actions,
        )
        self.assertIn("removed member 'outsideruser'", actions)
        self.assertIn("created task 'Prepare launch'", actions)
        self.assertIn("moved task 'Prepare launch' from todo to in_progress", actions)
        self.assertIn("updated task 'Prepare launch'", actions)
        self.assertIn("deleted task 'Prepare launch'", actions)
        self.assertEqual(added.status_code, status.HTTP_201_CREATED)

        activity_response = self.client.get(self.activity_url)
        self.assertEqual(activity_response.status_code, status.HTTP_200_OK)
        self.assertEqual(
            activity_response.data["results"][0]["action"],
            "removed member 'outsideruser'",
        )

    def test_task_list_has_bounded_query_count(self):
        Task.objects.create(project=self.project, title="One")
        Task.objects.create(project=self.project, title="Two", assignee=self.member)
        self.authenticate(self.admin)

        with self.assertNumQueries(3):
            response = self.client.get(self.tasks_url)

        self.assertEqual(response.status_code, status.HTTP_200_OK)
