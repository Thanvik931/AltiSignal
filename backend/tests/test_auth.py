"""Authentication and contributor profile endpoint tests."""
import pytest


TOKEN_URL = "/api/v1/auth/token/"
PROFILE_URL = "/api/v1/contributors/me/"


@pytest.mark.django_db
def test_obtain_token_success(api_client, test_user):
    response = api_client.post(
        TOKEN_URL,
        {"username": test_user.username, "password": "TestPass123!"},
        format="json",
    )
    assert response.status_code == 200
    assert "access" in response.data
    assert "refresh" in response.data
    assert response.data["access"]
    assert response.data["refresh"]


@pytest.mark.django_db
def test_obtain_token_invalid_credentials(api_client, test_user):
    response = api_client.post(
        TOKEN_URL,
        {"username": test_user.username, "password": "WrongPassword999!"},
        format="json",
    )
    assert response.status_code == 401


@pytest.mark.django_db
def test_profile_authenticated(auth_client, test_user):
    response = auth_client.get(PROFILE_URL)
    assert response.status_code == 200
    assert response.data["username"] == test_user.username
    assert "reputation_weight" in response.data
    assert response.data["reputation_weight"] == pytest.approx(1.0)


@pytest.mark.django_db
def test_profile_unauthenticated(api_client):
    response = api_client.get(PROFILE_URL)
    assert response.status_code == 401
