from django.contrib.auth import get_user_model
from django.db.models import Q
from rest_framework import serializers

from .models import ActivityLog, Membership, Project, Task

User = get_user_model()


class PublicUserSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ("id", "username")
        read_only_fields = fields


class ProjectSerializer(serializers.ModelSerializer):
    owner = PublicUserSerializer(read_only=True)

    class Meta:
        model = Project
        fields = ("id", "name", "description", "owner", "created_at")
        read_only_fields = ("id", "owner", "created_at")


class MembershipReadSerializer(serializers.ModelSerializer):
    user = PublicUserSerializer(read_only=True)

    class Meta:
        model = Membership
        fields = ("id", "user", "role")
        read_only_fields = fields


class MembershipCreateSerializer(serializers.Serializer):
    username_or_email = serializers.CharField(max_length=254)
    role = serializers.ChoiceField(choices=Membership.Role.choices)

    def validate_username_or_email(self, value):
        query = Q(email__iexact=value) if "@" in value else Q(username__iexact=value)
        user = User.objects.filter(query).first()
        if user is None:
            raise serializers.ValidationError("No user matches this username or email.")
        project = self.context["project"]
        if Membership.objects.filter(project=project, user=user).exists():
            raise serializers.ValidationError("This user is already a project member.")
        return user

    def create(self, validated_data):
        user = validated_data.pop("username_or_email")
        return Membership.objects.create(
            project=self.context["project"],
            user=user,
            **validated_data,
        )

    def to_representation(self, instance):
        return MembershipReadSerializer(instance, context=self.context).data


class MembershipRoleSerializer(serializers.ModelSerializer):
    class Meta:
        model = Membership
        fields = ("role",)


class TaskReadSerializer(serializers.ModelSerializer):
    assignee = PublicUserSerializer(read_only=True)

    class Meta:
        model = Task
        fields = (
            "id",
            "project",
            "title",
            "description",
            "status",
            "priority",
            "assignee",
            "due_date",
            "created_at",
            "updated_at",
        )
        read_only_fields = fields


class TaskWriteSerializer(serializers.ModelSerializer):
    assignee = serializers.PrimaryKeyRelatedField(
        queryset=User.objects.all(),
        required=False,
        allow_null=True,
    )

    class Meta:
        model = Task
        fields = (
            "id",
            "title",
            "description",
            "status",
            "priority",
            "assignee",
            "due_date",
        )
        read_only_fields = ("id",)

    def validate_assignee(self, value):
        if value is not None and not Membership.objects.filter(
            project=self.context["project"],
            user=value,
        ).exists():
            raise serializers.ValidationError(
                "The assignee must be a member of this project."
            )
        return value

    def to_representation(self, instance):
        return TaskReadSerializer(instance, context=self.context).data


class ActivityLogSerializer(serializers.ModelSerializer):
    user = PublicUserSerializer(read_only=True)

    class Meta:
        model = ActivityLog
        fields = ("id", "user", "action", "created_at")
        read_only_fields = fields
