from django.db import transaction

from .realtime import broadcast
from .serializers import ActivityLogSerializer
from .models import ActivityLog


def log_activity(project, user, action):
    activity = ActivityLog.objects.create(project=project, user=user, action=action)
    payload = ActivityLogSerializer(activity).data
    transaction.on_commit(
        lambda: broadcast(project.pk, "activity.created", payload, user)
    )
    return activity
