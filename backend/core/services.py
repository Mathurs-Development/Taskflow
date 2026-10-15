from .models import ActivityLog


def log_activity(project, user, action):
    return ActivityLog.objects.create(project=project, user=user, action=action)
