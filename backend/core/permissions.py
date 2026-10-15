from rest_framework.permissions import BasePermission

from .models import Membership, Project


ROLE_ACCESS = {
    "read": {Membership.Role.ADMIN, Membership.Role.MEMBER, Membership.Role.VIEWER},
    "task_write": {Membership.Role.ADMIN, Membership.Role.MEMBER},
    "admin": {Membership.Role.ADMIN},
}

PROJECT_ACTION_ACCESS = {
    "list": "read",
    "retrieve": "read",
    "create": "create",
    "update": "admin",
    "partial_update": "admin",
    "destroy": "admin",
}


class ProjectRolePermission(BasePermission):
    """Apply project membership roles after views scope out non-members."""

    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated)

    def has_object_permission(self, request, view, obj):
        project = obj if isinstance(obj, Project) else getattr(view, "project", None)
        if project is None:
            project = obj.project
        role_action = getattr(view, "role_action", None)
        if role_action is None:
            role_action = PROJECT_ACTION_ACCESS.get(getattr(view, "action", None))
        if role_action == "create":
            return True

        role = getattr(project, "requester_role", None)
        if role is None:
            cached_memberships = getattr(
                project,
                "_prefetched_objects_cache",
                {},
            ).get("memberships")
            if cached_memberships is not None:
                role = next(
                    (
                        membership.role
                        for membership in cached_memberships
                        if membership.user_id == request.user.pk
                    ),
                    None,
                )
            else:
                role = Membership.objects.filter(
                    project=project,
                    user=request.user,
                ).values_list("role", flat=True).first()
        return role in ROLE_ACCESS.get(role_action, set())
