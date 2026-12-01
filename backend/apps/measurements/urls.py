from django.urls import path
from .views import (
    MeasurementBatchView,
    MeasurementListView,
    MeasurementFlagView,
    MeasurementStreamView,
)

urlpatterns = [
    path("", MeasurementBatchView.as_view(), name="measurements-batch"),
    path("list/", MeasurementListView.as_view(), name="measurements-list"),
    path("stream/", MeasurementStreamView.as_view(), name="measurements-stream"),
    path("<int:pk>/flag/", MeasurementFlagView.as_view(), name="measurements-flag"),
]
