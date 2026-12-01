from django.urls import path
from .views import (
    RouteRiskView,
    MissionBriefView,
    RagCopilotView,
    DroneSessionCreateView,
    DroneControlView,
    DroneLiveView,
)

urlpatterns = [
    path("route-risk/", RouteRiskView.as_view(), name="route-risk"),
    path("mission-brief/", MissionBriefView.as_view(), name="mission-brief"),
    path("rag-ask/", RagCopilotView.as_view(), name="rag-ask"),
    path("drone/session/", DroneSessionCreateView.as_view(), name="drone-session-create"),
    path("drone/<str:session_id>/control/", DroneControlView.as_view(), name="drone-control"),
    path("drone/<str:session_id>/live/", DroneLiveView.as_view(), name="drone-live"),
]
