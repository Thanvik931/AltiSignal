"""
Auth serializers and views for accounts.
FR-10: JWT auth with contributor and admin roles.
"""
from rest_framework import serializers
from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password

Contributor = get_user_model()


class RegisterSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, min_length=8)
    password2 = serializers.CharField(write_only=True, label="Confirm password")

    class Meta:
        model = Contributor
        fields = ["username", "email", "password", "password2", "organisation", "phone_number"]

    def validate_email(self, value):
        email = (value or "").strip().lower()
        if email and Contributor.objects.filter(email__iexact=email).exists():
            raise serializers.ValidationError("An account with this email already exists.")
        return email

    def validate(self, attrs):
        if attrs["password"] != attrs.pop("password2"):
            raise serializers.ValidationError({"password": "Passwords do not match."})
        validate_password(attrs["password"])
        return attrs

    def create(self, validated_data):
        return Contributor.objects.create_user(**validated_data)


class ContributorProfileSerializer(serializers.ModelSerializer):
    class Meta:
        model = Contributor
        fields = [
            "id", "username", "email", "phone_number", "role", "reputation_weight",
            "bio", "organisation", "total_measurements", "is_flagged", "created_at",
        ]
        read_only_fields = ["id", "role", "reputation_weight", "total_measurements", "is_flagged", "created_at"]
