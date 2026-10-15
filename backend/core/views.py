from django.db import transaction
from django.db.models import OuterRef, Subquery
from django.shortcuts import get_object_or_404
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework import generics, status, viewsets
from rest_framework.exceptions import ValidationError
from rest_framework.filters import OrderingFilter, SearchFilter
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .filters import TaskFilter
from .models import ActivityLog, Membership, Project, Task
from .permissions import ProjectRolePermission
from .serializers import (
    ActivityLogSerializer,
    MembershipCreateSerializer,
    MembershipReadSerializer,
    MembershipRoleSerializer,
    ProjectSerializer,
    TaskWriteSerializer,
)
from .services import log_activity


class ProjectContextMixin:
    role_action = "read"

    def get_project(self):
        if not hasattr(self, "project"):
            requester_role = Membership.objects.filter(
                project_id=OuterRef("pk"),
                user=self.request.user,
            ).values("role")[:1]
            project_query = Project.objects.filter(
                memberships__user=self.request.user,
            ).annotate(requester_role=Subquery(requester_role))
            self.project = get_object_or_404(
                project_query,
                pk=self.kwargs["project_id"],
            )
            self.check_object_permissions(self.request, self.project)
        return self.project

    def get_serializer_context(self):
        context = super().get_serializer_context()
        context["project"] = self.get_project()
        return context


class ProjectViewSet(viewsets.ModelViewSet):
    serializer_class = ProjectSerializer
    permission_classes = (IsAuthenticated, ProjectRolePermission)

    def get_queryset(self):
        requester_role = Membership.objects.filter(
            project_id=OuterRef("pk"),
            user=self.request.user,
        ).values("role")[:1]
        return Project.objects.filter(
            memberships__user=self.request.user,
        ).select_related("owner").annotate(
            requester_role=Subquery(requester_role)
        ).distinct()

    def perform_create(self, serializer):
        with transaction.atomic():
            project = serializer.save(owner=self.request.user)
            Membership.objects.create(
                project=project,
                user=self.request.user,
                role=Membership.Role.ADMIN,
            )
            log_activity(
                project,
                self.request.user,
                f"created project '{project.name}'",
            )


class ProjectMemberListCreateView(ProjectContextMixin, generics.ListCreateAPIView):
    permission_classes = (IsAuthenticated, ProjectRolePermission)

    @property
    def role_action(self):
        return "admin" if self.request.method == "POST" else "read"

    def get_queryset(self):
        return Membership.objects.filter(
            project=self.get_project(),
        ).select_related("user", "project")

    def get_serializer_class(self):
        if self.request.method == "POST":
            return MembershipCreateSerializer
        return MembershipReadSerializer

    @transaction.atomic
    def perform_create(self, serializer):
        membership = serializer.save()
        log_activity(
            self.project,
            self.request.user,
            f"added member '{membership.user.username}' as {membership.role}",
        )


class ProjectMemberDetailView(ProjectContextMixin, APIView):
    permission_classes = (IsAuthenticated, ProjectRolePermission)
    role_action = "admin"

    def patch(self, request, project_id, user_id):
        project = self.get_project()
        with transaction.atomic():
            Project.objects.select_for_update().only("pk").get(pk=project.pk)
            membership = get_object_or_404(
                Membership.objects.select_for_update().select_related("user"),
                project=project,
                user_id=user_id,
            )
            serializer = MembershipRoleSerializer(
                membership,
                data=request.data,
                partial=True,
            )
            serializer.is_valid(raise_exception=True)
            new_role = serializer.validated_data.get("role", membership.role)
            if (
                membership.role == Membership.Role.ADMIN
                and new_role != Membership.Role.ADMIN
            ):
                admin_count = Membership.objects.filter(
                    project=project,
                    role=Membership.Role.ADMIN,
                ).count()
                if admin_count <= 1:
                    raise ValidationError(
                        {"role": "A project must keep at least one admin."}
                    )
            old_role = membership.role
            membership = serializer.save()
            if old_role != membership.role:
                log_activity(
                    project,
                    request.user,
                    "changed member "
                    f"'{membership.user.username}' role from {old_role} "
                    f"to {membership.role}",
                )
        return Response(MembershipReadSerializer(membership).data)

    def delete(self, request, project_id, user_id):
        project = self.get_project()
        with transaction.atomic():
            Project.objects.select_for_update().only("pk").get(pk=project.pk)
            membership = get_object_or_404(
                Membership.objects.select_for_update().select_related("user"),
                project=project,
                user_id=user_id,
            )
            if membership.role == Membership.Role.ADMIN:
                admin_count = Membership.objects.filter(
                    project=project,
                    role=Membership.Role.ADMIN,
                ).count()
                if admin_count <= 1:
                    raise ValidationError(
                        {"detail": "A project must keep at least one admin."}
                    )
            username = membership.user.username
            membership.delete()
            log_activity(project, request.user, f"removed member '{username}'")
        return Response(status=status.HTTP_204_NO_CONTENT)


class ProjectTaskListCreateView(ProjectContextMixin, generics.ListCreateAPIView):
    permission_classes = (IsAuthenticated, ProjectRolePermission)
    serializer_class = TaskWriteSerializer
    filter_backends = (DjangoFilterBackend, SearchFilter, OrderingFilter)
    filterset_class = TaskFilter
    search_fields = ("title", "description")
    ordering_fields = ("created_at", "updated_at", "due_date", "priority")
    ordering = ("-created_at",)

    @property
    def role_action(self):
        return "read" if self.request.method == "GET" else "task_write"

    def get_queryset(self):
        return Task.objects.filter(
            project=self.get_project(),
        ).select_related("assignee", "project")

    @transaction.atomic
    def perform_create(self, serializer):
        task = serializer.save(project=self.get_project())
        log_activity(task.project, self.request.user, f"created task '{task.title}'")


class TaskDetailView(ProjectContextMixin, generics.RetrieveUpdateDestroyAPIView):
    permission_classes = (IsAuthenticated, ProjectRolePermission)
    serializer_class = TaskWriteSerializer
    lookup_url_kwarg = "task_id"

    @property
    def role_action(self):
        return "read" if self.request.method == "GET" else "task_write"

    def get_queryset(self):
        return Task.objects.filter(
            project=self.get_project(),
        ).select_related("assignee", "project")

    @transaction.atomic
    def perform_update(self, serializer):
        previous_status = serializer.instance.status
        task = serializer.save()
        if previous_status != task.status:
            action = (
                f"moved task '{task.title}' from {previous_status} "
                f"to {task.status}"
            )
        else:
            action = f"updated task '{task.title}'"
        log_activity(task.project, self.request.user, action)

    @transaction.atomic
    def perform_destroy(self, instance):
        title = instance.title
        project = instance.project
        log_activity(project, self.request.user, f"deleted task '{title}'")
        instance.delete()


class ProjectActivityListView(ProjectContextMixin, generics.ListAPIView):
    permission_classes = (IsAuthenticated, ProjectRolePermission)
    role_action = "read"
    serializer_class = ActivityLogSerializer

    def get_queryset(self):
        return ActivityLog.objects.filter(
            project=self.get_project(),
        ).select_related("user")
