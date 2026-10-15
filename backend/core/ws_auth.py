from urllib.parse import parse_qs

from channels.db import database_sync_to_async
from django.contrib.auth import get_user_model
from django.contrib.auth.models import AnonymousUser
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.settings import api_settings
from rest_framework_simplejwt.tokens import AccessToken


@database_sync_to_async
def get_user_for_access_token(raw_token):
    try:
        token = AccessToken(raw_token)
        user_id = token[api_settings.USER_ID_CLAIM]
        return get_user_model().objects.get(pk=user_id, is_active=True)
    except (TokenError, KeyError, TypeError, ValueError, get_user_model().DoesNotExist):
        return AnonymousUser()


class JwtAuthMiddleware:
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        query_string = scope.get("query_string", b"").decode("utf-8", "replace")
        raw_token = parse_qs(query_string).get("token", [None])[0]
        if raw_token:
            user = await get_user_for_access_token(raw_token)
        else:
            user = AnonymousUser()
        authenticated_scope = dict(scope)
        authenticated_scope["user"] = user
        return await self.app(authenticated_scope, receive, send)
