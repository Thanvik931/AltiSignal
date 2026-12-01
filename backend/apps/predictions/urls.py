from django.urls import path
from .views import RouteRiskView, MissionBriefView

urlpatterns = [
    path("route-risk/", RouteRiskView.as_view(), name="route-risk"),
    path("mission-brief/", MissionBriefView.as_view(), name="mission-brief"),
]
