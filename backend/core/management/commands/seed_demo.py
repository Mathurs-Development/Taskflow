import os
import secrets
from datetime import date, timedelta

from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from django.contrib.auth import get_user_model
from core.models import Membership, Project, Task


class Command(BaseCommand):
    help = 'Create a small TaskFlow demo project and three demo users.'

    def add_arguments(self, parser):
        parser.add_argument(
            '--force',
            action='store_true',
            help='Allow demo data to be created when DEBUG is False.',
        )

    @transaction.atomic
    def handle(self, *args, **options):
        from django.conf import settings

        if not settings.DEBUG and not options['force']:
            raise CommandError(
                'Refusing to seed demo data while DEBUG is False. Pass --force to continue.'
            )

        password = os.getenv('DEMO_PASSWORD') or secrets.token_urlsafe(14)
        User = get_user_model()
        identities = [
            ('demo_admin', 'admin'),
            ('demo_member', 'member'),
            ('demo_viewer', 'viewer'),
        ]
        users = {}
        for username, role in identities:
            user, _ = User.objects.get_or_create(
                username=username,
                defaults={'email': username + '@example.test'},
            )
            user.email = username + '@example.test'
            user.set_password(password)
            user.save(update_fields=['email', 'password'])
            users[role] = user

        project, _ = Project.objects.get_or_create(
            name='TaskFlow Demo',
            owner=users['admin'],
            defaults={'description': 'A sample collaborative project.'},
        )
        project.description = 'A sample collaborative project.'
        project.save(update_fields=['description'])

        for role, user in users.items():
            Membership.objects.update_or_create(
                user=user,
                project=project,
                defaults={'role': role},
            )

        examples = [
            ('Plan project kickoff', 'todo', 'high', 'admin', 1),
            ('Collect initial requirements', 'todo', 'medium', 'member', 3),
            ('Set up the shared workspace', 'todo', 'low', 'member', 5),
            ('Review design references', 'todo', 'medium', 'viewer', 7),
            ('Build authentication flow', 'in_progress', 'high', 'admin', 0),
            ('Create project API', 'in_progress', 'high', 'member', 2),
            ('Add activity feed', 'in_progress', 'medium', 'member', 4),
            ('Check responsive layout', 'in_progress', 'low', 'viewer', 6),
            ('Document local setup', 'done', 'medium', 'admin', -2),
            ('Configure continuous integration', 'done', 'high', 'member', -1),
            ('Review permissions', 'done', 'high', 'admin', -3),
            ('Prepare demo scenarios', 'done', 'low', 'viewer', -4),
        ]
        for title, status, priority, role, days in examples:
            Task.objects.update_or_create(
                project=project,
                title=title,
                defaults={
                    'description': 'Demo task for the TaskFlow project board.',
                    'status': status,
                    'priority': priority,
                    'assignee': users[role],
                    'due_date': date.today() + timedelta(days=days),
                },
            )

        self.stdout.write(self.style.SUCCESS('Demo project ready: TaskFlow Demo'))
        self.stdout.write('Users: demo_admin, demo_member, demo_viewer')
        self.stdout.write('Shared demo password: ' + password)
        self.stdout.write('Use the printed password once and replace it for any public demo.')
