from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

User = get_user_model()


class AuthenticationAPITests(APITestCase):
    register_url = "/api/auth/register/"
    login_url = "/api/auth/login/"
    refresh_url = "/api/auth/token/refresh/"
    logout_url = "/api/auth/logout/"
    me_url = "/api/auth/me/"

    def register_payload(self, **overrides):
        data = {
            "username": "testuser",
            "email": "test@example.com",
            "password": "Strong-Password!8492",
            "password2": "Strong-Password!8492",
        }
        data.update(overrides)
        return data

    def create_user(self, **overrides):
        data = self.register_payload(**overrides)
        return User.objects.create_user(
            username=data["username"],
            email=data["email"],
            password=data["password"],
        )

    def test_register_returns_user_and_token_pair(self):
        response = self.client.post(self.register_url, self.register_payload(), format="json")

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["user"]["username"], "testuser")
        self.assertEqual(response.data["user"]["email"], "test@example.com")
        self.assertNotIn("password", response.data["user"])
        self.assertIn("access", response.data)
        self.assertIn("refresh", response.data)
        self.assertTrue(User.objects.get(username="testuser").check_password("Strong-Password!8492"))

    def test_register_rejects_case_insensitive_duplicate_email(self):
        self.create_user()
        response = self.client.post(
            self.register_url,
            self.register_payload(username="another", email="TEST@EXAMPLE.COM"),
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("email", response.data)

    def test_register_rejects_mismatched_passwords(self):
        response = self.client.post(
            self.register_url,
            self.register_payload(password2="Different-Password!8492"),
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("password2", response.data)

    def test_register_rejects_weak_password(self):
        response = self.client.post(
            self.register_url,
            self.register_payload(password="123", password2="123"),
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("password", response.data)

    def test_login_returns_user_and_tokens(self):
        self.create_user()
        response = self.client.post(
            self.login_url,
            {"username": "testuser", "password": "Strong-Password!8492"},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["user"]["id"], User.objects.get().id)
        self.assertEqual(response.data["user"]["username"], "testuser")
        self.assertEqual(response.data["user"]["email"], "test@example.com")
        self.assertIn("access", response.data)
        self.assertIn("refresh", response.data)

    def test_login_rejects_wrong_password(self):
        self.create_user()
        response = self.client.post(
            self.login_url,
            {"username": "testuser", "password": "incorrect"},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_me_returns_user_with_valid_access_token(self):
        user = self.create_user()
        access = str(RefreshToken.for_user(user).access_token)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")

        response = self.client.get(self.me_url)

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data, {"id": user.id, "username": user.username, "email": user.email})
        self.assertNotIn("password", response.data)

    def test_me_requires_authentication(self):
        response = self.client.get(self.me_url)

        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_refresh_returns_rotated_token_pair(self):
        user = self.create_user()
        refresh = str(RefreshToken.for_user(user))

        response = self.client.post(self.refresh_url, {"refresh": refresh}, format="json")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn("access", response.data)
        self.assertIn("refresh", response.data)
        self.assertNotEqual(response.data["refresh"], refresh)

    def test_logout_blacklists_refresh_token(self):
        user = self.create_user()
        refresh = str(RefreshToken.for_user(user))
        access = str(RefreshToken.for_user(user).access_token)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")

        logout_response = self.client.post(self.logout_url, {"refresh": refresh}, format="json")
        refresh_response = self.client.post(self.refresh_url, {"refresh": refresh}, format="json")

        self.assertEqual(
            logout_response.status_code,
            status.HTTP_205_RESET_CONTENT,
            logout_response.data,
        )
        self.assertEqual(refresh_response.status_code, status.HTTP_401_UNAUTHORIZED)
