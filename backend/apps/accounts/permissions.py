"""
Permission helpers for read-only demo accounts.
"""
from rest_framework.permissions import BasePermission, SAFE_METHODS


READ_ONLY_COMPUTE_PATHS = (
    "/api/v1/predictions/route-risk/",
    "/api/v1/predictions/mission-brief/",
    "/api/v1/predictions/rag-ask/",
    "/api/v1/auth/cookie/logout/",
    "/api/v1/auth/cookie/refresh/",
)


class DenyDemoMutations(BasePermission):
    """
    Block state-changing operations for `is_demo` accounts while allowing
    read-only GETs and stateless prediction/copilot queries.
    """
    message = "Read-only demo accounts cannot modify data."

    def has_permission(self, request, view):
        user = getattr(request, "user", None)
        if not user or not getattr(user, "is_authenticated", False):
            return True
        if not getattr(user, "is_demo", False):
            return True
        if request.method in SAFE_METHODS:
            return True
        return request.path in READ_ONLY_COMPUTE_PATHS
