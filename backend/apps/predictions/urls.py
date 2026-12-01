from django.urls import path
from .views import RouteRiskView, MissionBriefView, RagCopilotView

urlpatterns = [
    path("route-risk/", RouteRiskView.as_view(), name="route-risk"),
    path("mission-brief/", MissionBriefView.as_view(), name="mission-brief"),
    path("rag-ask/", RagCopilotView.as_view(), name="rag-ask"),
]
