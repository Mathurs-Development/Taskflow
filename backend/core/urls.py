from django.urls import path
from rest_framework.routers import DefaultRouter

from .views import (
    ProjectActivityListView,
    ProjectMemberDetailView,
    ProjectMemberListCreateView,
    ProjectTaskListCreateView,
    ProjectViewSet,
    TaskDetailView,
)

router = DefaultRouter()
router.register("projects", ProjectViewSet, basename="project")

urlpatterns = router.urls + [
    path(
        "projects/<int:project_id>/members/",
        ProjectMemberListCreateView.as_view(),
        name="project-members",
    ),
    path(
        "projects/<int:project_id>/members/<int:user_id>/",
        ProjectMemberDetailView.as_view(),
        name="project-member-detail",
    ),
    path(
        "projects/<int:project_id>/tasks/",
        ProjectTaskListCreateView.as_view(),
        name="project-tasks",
    ),
    path(
        "projects/<int:project_id>/tasks/<int:task_id>/",
        TaskDetailView.as_view(),
        name="project-task-detail",
    ),
    path(
        "projects/<int:project_id>/activity/",
        ProjectActivityListView.as_view(),
        name="project-activity",
    ),
]
